import numpy as np
from sqlalchemy.orm import Session
from .simulation import run_multivariate_monte_carlo

def optimize_lending(
    db: Session,
    loan_amount_cop: float,
    loan_term_days: int,
    brl_interest_rate: float,
    cop_interest_rate: float,
    risk_profile: str = "moderate",
    horizon: int = 30,
    seed: int = 42
):
    np.random.seed(seed)

    sim = run_multivariate_monte_carlo(db, horizon=horizon, simulations=5000, seed=seed)
    rates = sim["rates"]
    spots = sim["spots"]

    num_sims = rates.shape[0]

    # Pair indices: 0=USDBRL, 1=USDCOP, 2=BNBUSDT, 3=USDCUSDT, 4=CL=F, 5=EURCUSD
    brl_sim = rates[:, :, 0]
    cop_sim = rates[:, :, 1]

    spot_brl = spots[0]
    spot_cop = spots[1]

    # Cross rate COP per BRL at time 0
    cross_spot = spot_cop / spot_brl

    # Principal in BRL equivalent to loan_amount_cop
    principal_brl = loan_amount_cop / cross_spot

    # Daily interest rates (simple linear interest)
    daily_brl = brl_interest_rate / 365.0
    daily_cop = cop_interest_rate / 365.0

    savings_direct = np.zeros((num_sims, horizon + 1))
    savings_brl_loan = np.zeros((num_sims, horizon + 1))

    for t in range(horizon + 1):
        # Cross rate COP per BRL at simulated day t
        cross_t = cop_sim[:, t] / brl_sim[:, t]

        # Option A: Borrow in COP
        cost_cop = loan_amount_cop * (1.0 + daily_cop * t)
        interest_cop = cost_cop - loan_amount_cop

        # Option B: Borrow in BRL, convert to COP
        repay_brl = principal_brl * (1.0 + daily_brl * t)
        cost_brl_in_cop = repay_brl * cross_t
        interest_brl_in_cop = cost_brl_in_cop - loan_amount_cop

        # Savings = cost of COP loan - cost of BRL loan
        # Positive = BRL loan is cheaper (save money by borrowing in BRL)
        # Negative = COP loan is cheaper
        savings_direct[:, t] = interest_cop - interest_brl_in_cop

        # For the direct comparison metric:
        # How much you save by choosing the cheaper option
        savings_brl_loan[:, t] = interest_brl_in_cop

    # Decision metrics per day
    save_means = np.mean(savings_direct, axis=0)
    save_p5 = np.percentile(savings_direct, 5, axis=0)
    save_p95 = np.percentile(savings_direct, 95, axis=0)
    prob_brl_better = np.mean(savings_direct > 0, axis=0)

    # For cost comparison display
    cost_cop_means = loan_amount_cop * (1.0 + daily_cop * np.arange(horizon + 1))
    cost_brl_means = np.mean(savings_brl_loan + loan_amount_cop, axis=0)

    # Optimal day based on risk profile
    if risk_profile == "conservative":
        metric = save_p5
        optimal_day = int(np.argmax(metric))
    elif risk_profile == "aggressive":
        metric = save_p95
        optimal_day = int(np.argmax(metric))
    else:
        metric = save_means
        optimal_day = int(np.argmax(metric))

    expected_saving = float(max(0, metric[optimal_day]))
    best_currency = "BRL" if save_means[optimal_day] >= 0 else "COP"

    if optimal_day == 0 or expected_saving <= 1.0:
        recommendation = "Ejecutar ahora"
        optimal_day = 0
        expected_saving = 0.0
        rec_detail = f"Solicitar préstamo en {best_currency} hoy."
    else:
        recommendation = f"Esperar {optimal_day} días"
        rec_detail = f"Esperar {optimal_day} días y solicitar en {best_currency}."

    # CVaR for the recommended option
    if best_currency == "BRL":
        best_costs = savings_brl_loan + loan_amount_cop
    else:
        cop_cost_per_day = loan_amount_cop * (1.0 + daily_cop * np.arange(horizon + 1))
        best_costs = np.tile(cop_cost_per_day, (num_sims, 1))

    optimal_costs = best_costs[:, optimal_day]
    losses = (optimal_costs - loan_amount_cop) / loan_amount_cop
    var_95 = np.percentile(losses, 95)
    cvar_95 = float(np.mean(losses[losses >= var_95]) * 100.0)

    # Daily summary for charting
    daily_summary = []
    for t in range(horizon + 1):
        daily_summary.append({
            "day": t,
            "saving_mean": float(save_means[t]),
            "saving_p5": float(save_p5[t]),
            "saving_p95": float(save_p95[t]),
            "prob_brl_better": float(prob_brl_better[t]),
            "cost_cop": float(cost_cop_means[t]),
            "cost_brl": float(cost_brl_means[t])
        })

    # Sample 50 paths for visualization
    sample_size = min(50, num_sims)
    sampled_indices = np.random.choice(num_sims, sample_size, replace=False)
    sampled_savings = savings_direct[sampled_indices, :].tolist()

    # Histogram of savings at optimal day
    opt_savings = savings_direct[:, optimal_day]
    hist, bin_edges = np.histogram(opt_savings, bins=25)
    histogram = [
        {"bin_start": float(bin_edges[i]), "bin_end": float(bin_edges[i + 1]), "count": int(hist[i])}
        for i in range(len(hist))
    ]

    return {
        "loan_amount_cop": loan_amount_cop,
        "loan_term_days": loan_term_days,
        "brl_interest_rate": brl_interest_rate,
        "cop_interest_rate": cop_interest_rate,
        "spot_brl": float(spot_brl),
        "spot_cop": float(spot_cop),
        "cross_rate_cop_per_brl": float(cross_spot),
        "principal_brl": float(principal_brl),
        "risk_profile": risk_profile,
        "optimal_day": optimal_day,
        "best_currency": best_currency,
        "expected_saving_cop": float(expected_saving),
        "expected_saving_pct": float(expected_saving / loan_amount_cop * 100.0),
        "recommendation": recommendation,
        "rec_detail": rec_detail,
        "cvar_95": cvar_95,
        "prob_brl_better_today": float(prob_brl_better[0]),
        "daily_summary": daily_summary,
        "sampled_savings": sampled_savings,
        "histogram": histogram
    }
