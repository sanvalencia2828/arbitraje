import pandas as pd
import numpy as np
from dataclasses import dataclass, field, asdict
from typing import List, Optional
from enum import Enum


# ──────────────────────────────────────────────
# 1. DATA PIPELINE — Feature Schema
# ──────────────────────────────────────────────

class LiquidityTier(Enum):
    VERY_LOW  = 1
    LOW       = 2
    MEDIUM    = 3
    HIGH      = 4
    VERY_HIGH = 5


class CollateralCategory(Enum):
    FINISHED_GOOD   = "produto_acabado"       # e.g. mattresses, clothing
    RAW_MATERIAL    = "materia_prima"
    MACHINERY       = "maquinario"
    REAL_ESTATE     = "imovel"
    RECEIVABLE      = "direito_creditório"


@dataclass
class CreditContract:
    contract_id: str
    producer_name: str
    city: str                          # municipality in Paraná
    collateral_category: CollateralCategory

    original_asset_value: float        # market price of the good (BRL)
    depreciation_index: float          # monthly depreciation rate (0.01 = 1%)
    logistic_cost: float               # transport + repossession cost (BRL)
    market_liquidity: LiquidityTier    # 1 (hard to sell) … 5 (easy)

    ead: float                         # Exposure at Default (BRL)
    pd: float                          # Probability of Default (0-1)
    contract_rate: float               # annual interest rate (0.20 = 20%)

    invoice_verified: bool = False     # electronic invoice integration

    def __post_init__(self):
        self._check_invariants()

    def _check_invariants(self):
        assert self.pd >= 0 and self.pd <= 1, "PD must be in [0, 1]"
        assert self.contract_rate >= 0, "Rate cannot be negative"
        assert self.original_asset_value > 0, "Asset value must be positive"


# ──────────────────────────────────────────────
# 2. RISK CALCULATION — LGD with Haircut (H)
# ──────────────────────────────────────────────

def haircut_from_liquidity(liquidity: LiquidityTier) -> float:
    mapping = {
        LiquidityTier.VERY_LOW:  0.60,
        LiquidityTier.LOW:       0.45,
        LiquidityTier.MEDIUM:    0.30,
        LiquidityTier.HIGH:      0.18,
        LiquidityTier.VERY_HIGH: 0.08,
    }
    return mapping[liquidity]


def haircut_from_category(category: CollateralCategory) -> float:
    mapping = {
        CollateralCategory.FINISHED_GOOD:  0.25,
        CollateralCategory.RAW_MATERIAL:   0.40,
        CollateralCategory.MACHINERY:      0.35,
        CollateralCategory.REAL_ESTATE:    0.10,
        CollateralCategory.RECEIVABLE:     0.20,
    }
    return mapping[category]


def lgd_calculator(
    contract: CreditContract,
    months_since_origination: int = 0,
    custom_haircut: Optional[float] = None,
) -> dict:
    dep_factor = (1 - contract.depreciation_index) ** months_since_origination
    current_asset_value = contract.original_asset_value * dep_factor

    h_base = (
        custom_haircut
        if custom_haircut is not None
        else max(haircut_from_liquidity(contract.market_liquidity),
                 haircut_from_category(contract.collateral_category))
    )

    estimated_sale_value = current_asset_value * (1 - h_base)
    net_recovery = max(estimated_sale_value - contract.logistic_cost, 0.0)
    recovery_rate = net_recovery / contract.ead if contract.ead > 0 else 0.0
    recovery_rate = min(recovery_rate, 1.0)

    lgd = 1.0 - recovery_rate

    return {
        "contract_id": contract.contract_id,
        "current_asset_value": round(current_asset_value, 2),
        "haircut_applied": round(h_base, 4),
        "estimated_sale_value": round(estimated_sale_value, 2),
        "net_recovery": round(net_recovery, 2),
        "recovery_rate": round(recovery_rate, 4),
        "lgd": round(lgd, 4),
    }


# ──────────────────────────────────────────────
# 3. MACRO VIEW — Portfolio Expected Loss
# ──────────────────────────────────────────────

def macro_expected_loss(contracts: List[CreditContract],
                        months_since_origination: Optional[List[int]] = None) -> pd.DataFrame:
    rows = []
    for i, c in enumerate(contracts):
        m = months_since_origination[i] if months_since_origination else 0
        lgd_info = lgd_calculator(c, months_since_origination=m)
        el_individual = c.pd * c.ead * lgd_info["lgd"]
        rows.append({
            "contract_id":       c.contract_id,
            "city":              c.city,
            "collateral":        c.collateral_category.value,
            "pd":                c.pd,
            "ead":               c.ead,
            "lgd":               lgd_info["lgd"],
            "expected_loss_brl": round(el_individual, 2),
            "rate":              c.contract_rate,
        })

    df = pd.DataFrame(rows)
    df["weight_pct"] = df["ead"] / df["ead"].sum() * 100

    summary = {
        "total_ead_brl":   round(df["ead"].sum(), 2),
        "total_el_brl":    round(df["expected_loss_brl"].sum(), 2),
        "el_rate_pct":     round(df["expected_loss_brl"].sum() / df["ead"].sum() * 100, 4),
        "mean_lgd":        round(df["lgd"].mean(), 4),
        "portfolio_size":  len(df),
        "contracts":       df.to_dict("records"),
    }
    return summary


# ──────────────────────────────────────────────
# 4. DYNAMIC RELIEF ENGINE
# ──────────────────────────────────────────────

def apply_relief(contracts: List[CreditContract],
                 months_since_origination: Optional[List[int]] = None) -> pd.DataFrame:
    results = []
    for i, c in enumerate(contracts):
        m = months_since_origination[i] if months_since_origination else 0
        lgd_info = lgd_calculator(c, months_since_origination=m)
        old_rate = c.contract_rate
        new_rate = old_rate
        action = "nenhuma"

        if lgd_info["lgd"] < 0.30 and c.invoice_verified:
            new_rate = 0.12
            action = "reducao_20pct_para_12pct"

        results.append({
            "contract_id":       c.contract_id,
            "lgd":               lgd_info["lgd"],
            "invoice_verified":  c.invoice_verified,
            "rate_before":       old_rate,
            "rate_after":        new_rate,
            "action":            action,
        })

    return pd.DataFrame(results)


# ──────────────────────────────────────────────
# DEMO / EXAMPLE
# ──────────────────────────────────────────────

if __name__ == "__main__":
    portfolio = [
        CreditContract(
            contract_id="MC-001",
            producer_name="Maria Costura",
            city="Londrina",
            collateral_category=CollateralCategory.FINISHED_GOOD,
            original_asset_value=15000.0,
            depreciation_index=0.015,
            logistic_cost=850.0,
            market_liquidity=LiquidityTier.HIGH,
            ead=12000.0,
            pd=0.04,
            contract_rate=0.20,
            invoice_verified=True,
        ),
        CreditContract(
            contract_id="MC-002",
            producer_name="João Tecidos",
            city="Maringá",
            collateral_category=CollateralCategory.RAW_MATERIAL,
            original_asset_value=8000.0,
            depreciation_index=0.025,
            logistic_cost=1200.0,
            market_liquidity=LiquidityTier.LOW,
            ead=10000.0,
            pd=0.07,
            contract_rate=0.20,
            invoice_verified=False,
        ),
        CreditContract(
            contract_id="MC-003",
            producer_name="Ana Colchões",
            city="Curitiba",
            collateral_category=CollateralCategory.FINISHED_GOOD,
            original_asset_value=45000.0,
            depreciation_index=0.010,
            logistic_cost=650.0,
            market_liquidity=LiquidityTier.VERY_HIGH,
            ead=35000.0,
            pd=0.03,
            contract_rate=0.20,
            invoice_verified=True,
        ),
    ]

    print("=" * 60)
    print("   SISTEMA DE MICROCREDITO - PARANA")
    print("   LGD com Haircut & Motor de Alivio")
    print("=" * 60)

    print("\n>>  LGD Individual (12 meses apos originacao)")
    print("-" * 50)
    for c in portfolio:
        r = lgd_calculator(c, months_since_origination=12)
        print(f"  {r['contract_id']:>8}  LGD={r['lgd']:.2%}  "
              f"H={r['haircut_applied']:.1%}  "
              f"Sale={r['estimated_sale_value']:>8.0f}  "
              f"Rec={r['net_recovery']:>8.0f}")

    print("\n>>  PERDA ESPERADA MACRO (EL do Portfolio)")
    print("-" * 50)
    el = macro_expected_loss(portfolio, months_since_origination=[12, 12, 12])
    print(f"  EAD Total:    R$ {el['total_ead_brl']:>12,.2f}")
    print(f"  EL Total:     R$ {el['total_el_brl']:>12,.2f}")
    print(f"  EL / EAD:     {el['el_rate_pct']:.2f}%")
    print(f"  LGD Medio:    {el['mean_lgd']:.2%}")

    print("\n>>  MOTOR DE ALIVIO DINAMICO")
    print("-" * 50)
    df_relief = apply_relief(portfolio, months_since_origination=[12, 12, 12])
    for _, r in df_relief.iterrows():
        arrow = ""
        if r["action"] != "nenhuma":
            arrow = f"  -> {r['rate_before']:.0%} -> {r['rate_after']:.0%}  OK"
        print(f"  {r['contract_id']:>8}  LGD={r['lgd']:.2%}  "
              f"NF={int(r['invoice_verified'])}"
              f"{arrow}")
