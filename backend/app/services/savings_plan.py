import numpy as np
from sqlalchemy.orm import Session
from ..models import ExchangeRateHistory
from .interest_rates import get_interest_rates
from .simulation import optimize_conversion_path


# Haircut (H) applied when savings are used as guarantee:
# higher liquidity = lower haircut = better loan terms
GUARANTEE_HAIRCUT = {
    "savings_brl": 0.08,   # BRL savings are liquid, low haircut
    "savings_cop": 0.12,   # COP savings slightly less liquid
    "invoice": 0.25,        # electronic invoice / AR
    "real_estate": 0.10,
}


def get_guarantee_benefit(guarantee_type: str, lgd_base: float) -> dict:
    h = GUARANTEE_HAIRCUT.get(guarantee_type, 0.30)
    lgd_reduced = lgd_base * (1 - h)
    rate_reduction = min(h * 2, 0.40)
    return {
        "haircut": h,
        "lgd_base": round(lgd_base, 4),
        "lgd_reduced": round(lgd_reduced, 4),
        "rate_reduction_pct": round(rate_reduction * 100, 1),
    }


def optimize_savings_plan(
    db: Session,
    savings_brl: float = 0.0,
    savings_cop: float = 0.0,
    monthly_income_brl: float = 0.0,
    monthly_expenses_brl: float = 0.0,
    need_loan: bool = False,
    loan_amount_cop: float = 0.0,
    loan_term_days: int = 30,
    risk_profile: str = "moderate",
    use_savings_as_guarantee: bool = False,
):
    rates = get_interest_rates(db)
    brl_rate = rates.get("BRL", {}).get("rate", 14.40) / 100.0
    cop_rate = rates.get("COP", {}).get("rate", 11.25) / 100.0

    latest_brl = db.query(ExchangeRateHistory).filter(
        ExchangeRateHistory.pair == "USDBRL=X"
    ).order_by(ExchangeRateHistory.date.desc()).first()
    latest_cop = db.query(ExchangeRateHistory).filter(
        ExchangeRateHistory.pair == "USDCOP=X"
    ).order_by(ExchangeRateHistory.date.desc()).first()
    spot_brl = latest_brl.rate if latest_brl else 5.18
    spot_cop = latest_cop.rate if latest_cop else 3680.0
    cross_cop_per_brl = spot_cop / spot_brl

    monthly_surplus = monthly_income_brl - monthly_expenses_brl
    savings_total_brl = savings_brl + savings_cop / cross_cop_per_brl
    savings_total_cop = savings_total_brl * cross_cop_per_brl

    # ── 1. Conversion recommendation ──
    conversion_rec = None
    if savings_brl > 0 and savings_cop > 0:
        try:
            opt = optimize_conversion_path(
                db=db, amount=min(savings_brl, 50000),
                source="BRL", target="COP",
                horizon=30, risk_profile=risk_profile,
            )
            conversion_rec = {
                "best_route": opt["best_route"],
                "optimal_day": opt["routes"][opt["best_route"]]["optimal_day"],
                "expected_saving": opt["routes"][opt["best_route"]]["expected_saving"],
                "recommendation": opt["routes"][opt["best_route"]]["recommendation"],
            }
        except Exception:
            conversion_rec = {"best_route": "direct", "optimal_day": 0,
                              "expected_saving": 0, "recommendation": "Ejecutar ahora"}

    # ── 2. Where to hold savings ──
    if brl_rate > cop_rate:
        hold_currency = "BRL"
        hold_reason = f"BRL rinde {brl_rate*100:.1f}% vs COP {cop_rate*100:.1f}%"
        annual_return_brl = savings_brl * brl_rate
        annual_return_cop = savings_cop * cop_rate
    else:
        hold_currency = "COP"
        hold_reason = f"COP rinde {cop_rate*100:.1f}% vs BRL {brl_rate*100:.1f}%"
        annual_return_brl = savings_brl * brl_rate
        annual_return_cop = savings_cop * cop_rate

    # ── 3. Loan decision ──
    loan_rec = None
    if need_loan and loan_amount_cop > 0:
        principal_brl = loan_amount_cop / cross_cop_per_brl

        cost_cop_loan = loan_amount_cop * (1 + cop_rate / 365 * loan_term_days)
        cost_brl_loan = principal_brl * (1 + brl_rate / 365 * loan_term_days) * cross_cop_per_brl

        if cost_cop_loan <= cost_brl_loan:
            borrow_currency = "COP"
            borrow_reason = f"Préstamo en COP es más barato (tasa {cop_rate*100:.1f}% vs {brl_rate*100:.1f}%)"
            total_cost = cost_cop_loan
            saving_vs_alternative = cost_brl_loan - cost_cop_loan
        else:
            borrow_currency = "BRL"
            borrow_reason = f"Préstamo en BRL es más barato (tasa {brl_rate*100:.1f}% vs {cop_rate*100:.1f}%)"
            total_cost = cost_brl_loan
            saving_vs_alternative = cost_cop_loan - cost_brl_loan

        # ── 4. Guarantee benefit ──
        lgd_base_cop = 0.45  # unsecured loan LGD assumption
        guarantee_benefit = None
        if use_savings_as_guarantee:
            gb_brl = get_guarantee_benefit("savings_brl", lgd_base_cop) if savings_brl > 0 else None
            gb_cop = get_guarantee_benefit("savings_cop", lgd_base_cop) if savings_cop > 0 else None
            guarantee_benefit = {"savings_brl": gb_brl, "savings_cop": gb_cop}

            effective_h = min(
                (gb_brl or {}).get("haircut", 1),
                (gb_cop or {}).get("haircut", 1)
            )
            guaranteed_rate = brl_rate * (1 - effective_h) if borrow_currency == "BRL" else cop_rate * (1 - effective_h)
            guaranteed_cost = total_cost * (1 - effective_h * 0.3)

            loan_rec = {
                "borrow_currency": borrow_currency,
                "reason": borrow_reason,
                "total_cost_cop": round(float(total_cost), 2),
                "saving_vs_alternative_cop": round(float(saving_vs_alternative), 2),
                "effective_rate_pct": round(brl_rate * 100, 2) if borrow_currency == "BRL" else round(cop_rate * 100, 2),
                "use_guarantee": True,
                "guarantee_benefit": {
                    "lgd_reduction_pct": round((1 - (1 - effective_h)) * 100, 1),
                    "rate_reduction_pct": round(effective_h * 100, 1),
                    "guaranteed_rate_pct": round(float(guaranteed_rate * 100), 2),
                    "guaranteed_cost_cop": round(float(guaranteed_cost), 2),
                },
            }
        else:
            loan_rec = {
                "borrow_currency": borrow_currency,
                "reason": borrow_reason,
                "total_cost_cop": round(float(total_cost), 2),
                "saving_vs_alternative_cop": round(float(saving_vs_alternative), 2),
                "effective_rate_pct": round(brl_rate * 100, 2) if borrow_currency == "BRL" else round(cop_rate * 100, 2),
                "use_guarantee": False,
                "guarantee_benefit": None,
            }

    # ── 5. Net position recommendation ──
    if need_loan and loan_amount_cop > 0 and savings_total_cop > loan_amount_cop * 0.3:
        net_rec = "Usa tus ahorros como garantía para obtener mejor tasa y no descapitalizarte"
    elif need_loan and loan_amount_cop > 0 and savings_total_cop > 0:
        net_rec = "Usa una parte de tus ahorros como garantía y mantén el resto generando intereses"
    elif not need_loan and savings_total_brl > 0:
        net_rec = f"Mantén tus ahorros en {hold_currency} generando {brl_rate*100:.1f}% anual"
    else:
        net_rec = "Considera aumentar tu capacidad de ahorro mensual"

    return {
        "savings": {
            "savings_brl": round(savings_brl, 2),
            "savings_cop": round(savings_cop, 2),
            "savings_total_brl": round(savings_total_brl, 2),
            "savings_total_cop": round(savings_total_cop, 2),
            "monthly_surplus_brl": round(monthly_surplus, 2),
        },
        "interest_rates": {
            "brl_pct": round(brl_rate * 100, 2),
            "cop_pct": round(cop_rate * 100, 2),
            "sources": {
                "brl": rates.get("BRL", {}).get("source", "BCB"),
                "cop": rates.get("COP", {}).get("source", "Trading Economics"),
            },
        },
        "spot_rates": {
            "usd_brl": round(spot_brl, 4),
            "usd_cop": round(spot_cop, 2),
            "cross_cop_per_brl": round(cross_cop_per_brl, 2),
        },
        "hold_recommendation": {
            "currency": hold_currency,
            "reason": hold_reason,
            "annual_return_brl": round(annual_return_brl, 2),
            "annual_return_cop": round(annual_return_cop, 2),
        },
        "conversion_recommendation": conversion_rec,
        "loan_recommendation": loan_rec,
        "net_recommendation": net_rec,
    }
