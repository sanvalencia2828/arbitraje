import numpy as np
from sqlalchemy.orm import Session
from .triangular import TriangularArbitrage
from .simulation import optimize_conversion_path, run_multivariate_monte_carlo
from ..models import AlertConfig

def optimize_portfolio_weights(returns, cov_matrix, risk_aversion=2.0, max_exposure=0.5):
    """
    Solves the mean-variance optimization problem:
    Max w^T * R - (risk_aversion / 2) * w^T * Cov * w
    Subject to:
      sum(w) <= 1.0
      w[i] >= 0
      w[i] <= max_exposure
    
    Using a Projected Gradient Descent (PGD) algorithm in pure NumPy.
    """
    n = len(returns)
    if n == 0:
        return np.array([])
    
    # Initialize weights equally, respecting constraints
    w = np.ones(n) * (1.0 / n)
    w = np.minimum(w, max_exposure)
    w = w / np.sum(w) if np.sum(w) > 0 else w
    
    lr = 0.01
    epochs = 500
    
    for _ in range(epochs):
        # Gradient of the objective: grad = returns - risk_aversion * Cov * w
        grad = returns - risk_aversion * (cov_matrix @ w)
        
        # Take a step in direction of gradient (maximize)
        w_new = w + lr * grad
        
        # Project onto constraints:
        # 1. Non-negativity and max exposure: 0 <= w_i <= max_exposure
        w_new = np.clip(w_new, 0.0, max_exposure)
        
        # 2. Sum <= 1.0. If sum > 1.0, project onto the simplex / sum limit
        total_w = np.sum(w_new)
        if total_w > 1.0:
            # Simple projection by scaling or iterative subtraction
            # For our small n, scaling is a robust approximation
            w_new = w_new / total_w
            # Clip again just in case
            w_new = np.clip(w_new, 0.0, max_exposure)
            
        w = w_new
        
    return w

def get_capital_allocation(db: Session, total_capital: float = 10000.0, stop_loss_pct: float = 2.0, max_exposure: float = 0.4):
    """
    Scans for opportunities and allocates total_capital among them.
    Returns recommendation details for the dashboard.
    """
    # 1. Gather Triangular Arbitrage Opportunities
    tri_arb = TriangularArbitrage(db)
    # Search with a low threshold to find any positive profit opportunity
    tri_opps = tri_arb.find_opportunities(reference_amount_usd=1000.0, threshold_pct=0.01)
    
    # 2. Gather Fiat Conversion Opportunities
    # Optimize BRL -> COP and COP -> BRL
    conv_opps = []
    for src, tgt in [("BRL", "COP"), ("COP", "BRL")]:
        try:
            opt = optimize_conversion_path(db, amount=50000.0, source=src, target=tgt, horizon=30)
            best_route = opt["best_route"]
            best_info = opt["routes"][best_route]
            
            # Only recommend if the expected saving is positive and not optimal day = 0
            # (If optimal_day == 0, we should execute now, which is an active opportunity!)
            if best_info["expected_saving"] > 0.0:
                conv_opps.append({
                    "name": f"Conversión {src} → {tgt} ({best_info['name']})",
                    "type": "conversion",
                    "route_key": f"conv_{src.lower()}_{tgt.lower()}",
                    "expected_return": float(best_info["expected_saving"] / 50000.0 * 100.0), # in %
                    "optimal_day": best_info["optimal_day"],
                    "raw_info": best_info,
                    "target_fiat": tgt
                })
        except Exception as e:
            print(f"Error getting conversion path {src}->{tgt} for allocation: {e}")

    # Combine opportunities
    opportunities = []
    
    # Add active triangular opportunities
    for opp in tri_opps:
        # Profit percent is net profit
        opportunities.append({
            "name": opp["route_name"],
            "type": "triangular",
            "route_key": opp["route_key"],
            "expected_return": max(0.01, float(opp["net_profit_percent"])),
            "raw_info": opp
        })
        
    for opp in conv_opps:
        opportunities.append(opp)
        
    n = len(opportunities)
    if n == 0:
        return {
            "total_capital": total_capital,
            "allocated_capital": 0.0,
            "cash_reserved": total_capital,
            "recommendations": [],
            "risk_cvar_95": 0.0,
            "daily_stop_loss_usd": total_capital * (stop_loss_pct / 100.0)
        }
        
    # 3. Compute Risk and Correlation using the multivariate Monte Carlo simulator
    # We fetch returns distribution for each opportunity
    # To do this, we run a short 30-day simulation to get covariance and return vectors
    try:
        sim = run_multivariate_monte_carlo(db, horizon=30, simulations=1000)
        sim_rates = sim["rates"] # (1000, 31, 4)
        # 0: USDBRL, 1: USDCOP, 2: BNBUSDT, 3: USDCUSDT
    except Exception:
        # Fallback rates if simulation fails
        sim_rates = np.random.normal(0, 0.01, size=(1000, 31, 4))
        
    # We will build simulated returns for each opportunity to calculate real covariance
    simulated_returns = np.zeros((1000, n))
    
    # Fill simulated returns for each opportunity
    for i, opp in enumerate(opportunities):
        if opp["type"] == "triangular":
            # Triangular arbitrage is relatively low risk but exposed to execution slippage.
            # We model its return as: expected_return + noise.
            # If the route involves SOL (solana) or BNB (bsc), it has volatility related to those assets.
            route_key = opp["route_key"]
            expected_ret = opp["expected_return"] / 100.0 # decimal
            
            # Map volatility
            if "solana" in route_key:
                # SOL spot volatility proxy (using BNB daily vol times 1.5 as proxy)
                daily_vol = 0.02
            elif "bsc" in route_key:
                # BNB daily returns from simulation
                # index 2 is BNBUSDT
                bnb_prices = sim_rates[:, 1, 2]
                bnb_returns = (bnb_prices - sim_rates[:, 0, 2]) / sim_rates[:, 0, 2]
                daily_vol = float(np.std(bnb_returns))
            else:
                # Stablecoin only (very low vol)
                usdc_prices = sim_rates[:, 1, 3]
                usdc_returns = (usdc_prices - sim_rates[:, 0, 3]) / sim_rates[:, 0, 3]
                daily_vol = float(np.std(usdc_returns)) if np.std(usdc_returns) > 0 else 0.0005
                
            simulated_returns[:, i] = np.random.normal(expected_ret, daily_vol, size=1000)
            
        else: # conversion
            # Return of saving: (active_cop - passive_cop) / passive_cop
            # We can compute this directly from simulated rates at the optimal day
            optimal_day = opp["optimal_day"]
            raw_info = opp["raw_info"]
            tgt_fiat = opp["target_fiat"]
            
            # Direct fiat rate simulated
            # 0: USDBRL, 1: USDCOP
            brl_sim_day = sim_rates[:, optimal_day, 0]
            cop_sim_day = sim_rates[:, optimal_day, 1]
            brl_sim_0 = sim_rates[:, 0, 0]
            cop_sim_0 = sim_rates[:, 0, 1]
            
            # Calculate cross rate simulated changes
            if tgt_fiat == "COP":
                # converting BRL to COP
                passive_rate = cop_sim_0 / brl_sim_0
                active_rate = cop_sim_day / brl_sim_day
            else:
                # converting COP to BRL
                passive_rate = brl_sim_0 / cop_sim_0
                active_rate = brl_sim_day / cop_sim_day
                
            # Simulated savings return
            saving_pct = (active_rate - passive_rate) / passive_rate
            # Bound simulated outliers
            saving_pct = np.clip(saving_pct, -0.05, 0.1)
            
            # Shift mean to align with expected return
            simulated_returns[:, i] = saving_pct - np.mean(saving_pct) + (opp["expected_return"] / 100.0)
            
    # Calculate returns and covariance matrix
    expected_returns_dec = np.mean(simulated_returns, axis=0)
    cov_matrix = np.cov(simulated_returns, rowvar=False)
    if n == 1:
        cov_matrix = np.array([[cov_matrix]])
        
    # Solve portfolio optimization
    weights = optimize_portfolio_weights(expected_returns_dec, cov_matrix, risk_aversion=2.0, max_exposure=max_exposure)
    
    # Calculate portfolio statistics
    portfolio_return_dec = float(np.sum(weights * expected_returns_dec))
    portfolio_variance = float(weights.T @ cov_matrix @ weights) if n > 1 else float(weights[0]**2 * cov_matrix[0,0])
    portfolio_vol = float(np.sqrt(portfolio_variance))
    
    # Compute portfolio CVaR 95%
    # Portfolio losses = - portfolio returns
    portfolio_sim_returns = simulated_returns @ weights
    portfolio_losses = -portfolio_sim_returns
    var_95 = float(np.percentile(portfolio_losses, 95))
    portfolio_cvar_95 = float(np.mean(portfolio_losses[portfolio_losses >= var_95])) * 100.0 # in %
    
    # Format recommendations
    recs = []
    allocated_capital = 0.0
    
    for i in range(n):
        opp = opportunities[i]
        weight = float(weights[i])
        usd_amount = weight * total_capital
        allocated_capital += usd_amount
        
        # Calculate CVaR for this single asset
        asset_losses = -simulated_returns[:, i]
        a_var_95 = np.percentile(asset_losses, 95)
        asset_cvar_95 = float(np.mean(asset_losses[asset_losses >= a_var_95])) * 100.0
        
        # Descriptive reason
        if opp["type"] == "triangular":
            reason = f"Oportunidad de arbitraje libre de riesgo con rentabilidad del {opp['expected_return']:.2f}%."
            if "solana" in opp["route_key"] or "bsc" in opp["route_key"]:
                reason += " Exposición a volatilidad de gas/red moderada. Asignación optimizada para controlar slippage."
            else:
                reason += " Oportunidad de stablecoins pura, riesgo de mercado muy bajo."
        else:
            reason = f"Optimización cambiaria con ahorro esperado de {opp['expected_return']:.2f}% ejecutando en {opp['optimal_day']} días."
            reason += f" Protege contra fluctuaciones de tasa Fiat USD/{opp['target_fiat']} mediante diversificación."
            
        recs.append({
            "name": opp["name"],
            "type": opp["type"],
            "route_key": opp["route_key"],
            "expected_return": opp["expected_return"],
            "risk_cvar_95": asset_cvar_95,
            "allocated_weight": weight,
            "allocated_amount": usd_amount,
            "reason": reason
        })
        
    # Sort recommendations by allocated amount descending
    recs = sorted(recs, key=lambda x: x["allocated_amount"], reverse=True)
    
    # Filter out recommendations with 0 allocation
    recs = [r for r in recs if r["allocated_weight"] > 0.001]
    
    return {
        "total_capital": total_capital,
        "allocated_capital": allocated_capital,
        "cash_reserved": total_capital - allocated_capital,
        "expected_portfolio_return": portfolio_return_dec * 100.0, # in %
        "portfolio_volatility": portfolio_vol * 100.0, # in %
        "portfolio_cvar_95": portfolio_cvar_95, # in %
        "daily_stop_loss_usd": total_capital * (stop_loss_pct / 100.0),
        "recommendations": recs
    }
