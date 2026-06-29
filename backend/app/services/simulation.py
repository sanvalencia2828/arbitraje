import numpy as np
import pandas as pd
from sqlalchemy.orm import Session
from ..models import ExchangeRateHistory
from ..services.exchange_rate import sync_exchange_rates, normalize_pair_name, get_stats

def run_monte_carlo_simulation(
    spot: float,
    daily_drift: float,
    daily_vol: float,
    horizon: int,
    num_sims: int = 10000,
    operation: str = "send", # "send" or "receive"
    amount_usd: float = 1000.0,
    risk_profile: str = "moderate", # "conservative", "moderate", "aggressive"
    target_saving_pct: float = 0.5, # target percentage saving to trigger alerts
    seed: int = 42
):
    """
    Simulates exchange rate trajectories using Geometric Brownian Motion.
    Formulas:
    S_t = S_{t-1} * exp((mu - 0.5 * sigma^2) + sigma * Z)
    """
    np.random.seed(seed)
    
    # Time steps: 0 to horizon
    # Z ~ N(0, 1) matrix of shape (num_sims, horizon)
    z = np.random.normal(0, 1, size=(num_sims, horizon))
    
    # Initialize exchange rates array
    # Shape: (num_sims, horizon + 1)
    rates = np.zeros((num_sims, horizon + 1))
    rates[:, 0] = spot
    
    # Simulate step-by-step
    # S_t = S_{t-1} * exp((drift - 0.5 * vol^2) + vol * Z)
    drift_term = daily_drift - 0.5 * (daily_vol ** 2)
    for t in range(1, horizon + 1):
        rates[:, t] = rates[:, t - 1] * np.exp(drift_term + daily_vol * z[:, t - 1])
        
    # Calculate Cost in USD for each simulation and day
    # Spot Cost at day 0 is exactly amount_usd
    # Send (buying local currency): Cost_USD = amount_usd * (Spot / S_t)
    # Receive (selling local currency): Cost_USD = amount_usd * (S_t / Spot)
    costs = np.zeros((num_sims, horizon + 1))
    costs[:, 0] = amount_usd
    
    if operation == "send":
        for t in range(horizon + 1):
            costs[:, t] = amount_usd * (spot / rates[:, t])
    else: # "receive"
        for t in range(horizon + 1):
            costs[:, t] = amount_usd * (rates[:, t] / spot)
            
    # Calculate statistics per day
    # Days are 0 to horizon
    days = list(range(horizon + 1))
    means = np.mean(costs, axis=0)
    medians = np.median(costs, axis=0)
    p5 = np.percentile(costs, 5, axis=0)
    p95 = np.percentile(costs, 95, axis=0)
    stds = np.std(costs, axis=0)
    
    # Rate statistics for the chart
    rate_means = np.mean(rates, axis=0)
    rate_p5 = np.percentile(rates, 5, axis=0)
    rate_p95 = np.percentile(rates, 95, axis=0)
    
    # Target cost for optimization: e.g. 0.5% saving (cost is 99.5% of current cost)
    target_cost = amount_usd * (1 - target_saving_pct / 100.0)
    
    # Probability of cost being below the target cost
    prob_below_target = np.mean(costs <= target_cost, axis=0)
    
    # Determine the optimal day based on risk profile
    # We choose from day 0 to horizon.
    # Metric to minimize:
    # - conservative: 95th percentile (minimize worst-case cost)
    # - moderate: mean (minimize expected cost)
    # - aggressive: 5th percentile (minimize best-case cost / seek max opportunity)
    if risk_profile == "conservative":
        metric = p95
        confidence_level = 0.95
    elif risk_profile == "aggressive":
        metric = p5
        confidence_level = 0.05
    else: # moderate
        metric = means
        confidence_level = 0.50
        
    optimal_day = int(np.argmin(metric))
    
    # Ahorro esperado
    current_metric_val = metric[0]
    optimal_metric_val = metric[optimal_day]
    expected_saving = max(0.0, current_metric_val - optimal_metric_val)
    
    # If the saving is 0 or optimal day is 0, recommend immediate execution
    if optimal_day == 0 or expected_saving <= 0.01:
        recommendation = "Ejecutar ahora"
        optimal_day = 0
        expected_saving = 0.0
    else:
        recommendation = f"Esperar {optimal_day} días"
        
    # We sample 50 paths to show in the UI to keep payload size reasonable
    sample_size = min(50, num_sims)
    sampled_indices = np.random.choice(num_sims, sample_size, replace=False)
    sampled_rates = rates[sampled_indices, :].tolist()
    sampled_costs = costs[sampled_indices, :].tolist()
    
    # Generate histogram data for the optimal day's cost distribution
    optimal_day_costs = costs[:, optimal_day]
    
    # Calculate CVaR 95% (expected relative loss in the worst 5% of cases)
    losses = (optimal_day_costs - amount_usd) / amount_usd
    var_95 = np.percentile(losses, 95)
    cvar_95 = np.mean(losses[losses >= var_95]) * 100.0
    
    hist, bin_edges = np.histogram(optimal_day_costs, bins=30)
    hist_data = [
        {"bin_start": float(bin_edges[i]), "bin_end": float(bin_edges[i+1]), "count": int(hist[i])}
        for i in range(len(hist))
    ]
    
    # Summary of rates and costs per day for charting
    daily_summary = []
    for t in range(horizon + 1):
        daily_summary.append({
            "day": t,
            "rate_mean": float(rate_means[t]),
            "rate_p5": float(rate_p5[t]),
            "rate_p95": float(rate_p95[t]),
            "cost_mean": float(means[t]),
            "cost_median": float(medians[t]),
            "cost_p5": float(p5[t]),
            "cost_p95": float(p95[t]),
            "cost_std": float(stds[t]),
            "prob_below_target": float(prob_below_target[t])
        })
        
    return {
        "spot": spot,
        "daily_drift": float(daily_drift),
        "daily_volatility": float(daily_vol),
        "horizon": horizon,
        "num_sims": num_sims,
        "operation": operation,
        "amount_usd": amount_usd,
        "risk_profile": risk_profile,
        "optimal_day": optimal_day,
        "recommendation": recommendation,
        "confidence_level": confidence_level,
        "expected_saving": float(expected_saving),
        "cvar_95": float(cvar_95),
        "target_cost": float(target_cost),
        "sampled_rates": sampled_rates,
        "sampled_costs": sampled_costs,
        "daily_summary": daily_summary,
        "histogram": hist_data
    }

def run_multivariate_monte_carlo(
    db: Session,
    horizon: int,
    simulations: int = 10000,
    window_days: int = 90,
    seed: int = 42
):
    """
    Simulates correlated exchange rate paths for:
    0: USDBRL=X, 1: USDCOP=X, 2: BNBUSDT, 3: USDCUSDT, 4: CL=F, 5: EURCUSD
    using a multivariate Geometric Brownian Motion with Cholesky decomposition.
    """
    np.random.seed(seed)
    pairs = ["USDBRL=X", "USDCOP=X", "BNBUSDT", "USDCUSDT", "CL=F", "EURCUSD"]
    
    # Ensure rates are synced
    for pair in pairs:
        sync_exchange_rates(db, pair, days=window_days + 15)
        
    # Query historical data
    data = {}
    all_dates = set()
    for pair in pairs:
        rates = db.query(ExchangeRateHistory).filter(
            ExchangeRateHistory.pair == pair
        ).order_by(ExchangeRateHistory.date.desc()).limit(window_days).all()
        data[pair] = {r.date: r.rate for r in rates}
        all_dates.update(data[pair].keys())
        
    sorted_dates = sorted(list(all_dates))
    if len(sorted_dates) < 10:
        # Fallback to synthetic if not enough data
        for pair in pairs:
            db.query(ExchangeRateHistory).filter(ExchangeRateHistory.pair == pair).delete()
        db.commit()
        for pair in pairs:
            sync_exchange_rates(db, pair, days=window_days + 15)
        # Re-query
        data = {}
        all_dates = set()
        for pair in pairs:
            rates = db.query(ExchangeRateHistory).filter(ExchangeRateHistory.pair == pair).order_by(ExchangeRateHistory.date.desc()).limit(window_days).all()
            data[pair] = {r.date: r.rate for r in rates}
            all_dates.update(data[pair].keys())
        sorted_dates = sorted(list(all_dates))

    aligned_prices = []
    for d in sorted_dates:
        row = []
        for pair in pairs:
            row.append(data[pair].get(d))
        aligned_prices.append(row)
        
    df = pd.DataFrame(aligned_prices, columns=pairs)
    df = df.ffill().bfill()
    
    # Spot rates are the last row
    spots = df.values[-1]
    
    # Calculate daily log returns
    returns = np.diff(np.log(df.values), axis=0)
    
    # Calculate daily drift and covariance
    drifts = np.mean(returns, axis=0)
    cov = np.cov(returns, rowvar=False)
    
    # Perform Cholesky Decomposition
    try:
        # Add tiny perturbation to diagonal to ensure positive-definiteness
        perturbed_cov = cov + np.eye(cov.shape[0]) * 1e-9
        L = np.linalg.cholesky(perturbed_cov)
    except np.linalg.LinAlgError:
        # Fallback to independent vols if Cholesky fails
        vols = np.sqrt(np.diag(cov))
        L = np.diag(vols)
        
    # Generate correlated random walks
    # Z has shape (simulations, horizon, 6)
    z = np.random.normal(0, 1, size=(simulations, horizon, 6))
    
    # Apply correlation: correlated_z = z @ L.T
    correlated_z = np.zeros((simulations, horizon, 6))
    for t in range(horizon):
        correlated_z[:, t, :] = z[:, t, :] @ L.T
        
    # Initialize rates: Shape (simulations, horizon + 1, 6)
    simulated_rates = np.zeros((simulations, horizon + 1, 6))
    for i in range(6):
        simulated_rates[:, 0, i] = spots[i]
        
    # S_t = S_{t-1} * exp((drift - 0.5 * var) + noise)
    # daily variance is diagonal of cov
    variances = np.diag(cov)
    drift_terms = drifts - 0.5 * variances
    
    for t in range(1, horizon + 1):
        for i in range(6):
            simulated_rates[:, t, i] = simulated_rates[:, t - 1, i] * np.exp(drift_terms[i] + correlated_z[:, t - 1, i])
            
    return {
        "pairs": pairs,
        "spots": spots.tolist(),
        "drifts": drifts.tolist(),
        "covariance": cov.tolist(),
        "rates": simulated_rates
    }

def optimize_conversion_path(
    db: Session,
    amount: float,
    source: str, # "BRL" or "COP"
    target: str, # "BRL" or "COP"
    horizon: int = 30,
    risk_profile: str = "moderate",
    target_saving_pct: float = 0.5,
    seed: int = 42
):
    """
    Optimizes fiat to fiat conversion path considering direct and crypto routes.
    """
    source = source.upper()
    target = target.upper()
    
    if source not in ["BRL", "COP"] or target not in ["BRL", "COP"] or source == target:
        raise ValueError("Source and target must be different and chosen from BRL, COP")
        
    # 1. Run multivariate simulation
    sim = run_multivariate_monte_carlo(db, horizon=horizon, simulations=5000, seed=seed)
    rates = sim["rates"] # (simulations, horizon + 1, 6)
    spots = sim["spots"]
    
    num_sims = rates.shape[0]
    
    # Index mappings in simulation rates:
    # 0: USDBRL=X, 1: USDCOP=X, 2: BNBUSDT, 3: USDCUSDT, 4: CL=F, 5: EURCUSD
    S_BRL_sim = rates[:, :, 0]
    S_COP_sim = rates[:, :, 1]
    S_BNBUSDT_sim = rates[:, :, 2]
    S_USDCUSDT_sim = rates[:, :, 3]
    S_OIL_sim = rates[:, :, 4]
    S_EURCUSD_sim = rates[:, :, 5]
    
    # Spot initial values
    spot_BRL = spots[0]
    spot_COP = spots[1]
    spot_BNBUSDT = spots[2]
    spot_USDCUSDT = spots[3]
    spot_OIL = spots[4]
    spot_EURCUSD = spots[5]
    
    # We can calculate simulated cross rates on day t
    # BRL -> COP:
    # R_spot_0 = spot_COP / spot_BRL
    if source == "BRL" and target == "COP":
        R_spot_0 = spot_COP / spot_BRL
        amount_usd_initial = amount / spot_BRL
    else: # COP -> BRL
        R_spot_0 = spot_BRL / spot_COP
        amount_usd_initial = amount / spot_COP
        
    # We evaluate three paths:
    # Route 1: Direct Fiat (BRL -> USD -> COP or COP -> USD -> BRL)
    # Route 2: Stablecoin (BRL -> USDT -> COP or COP -> USDT -> BRL)
    # Route 3: High-Beta Crypto (BRL -> USDT -> BNB -> USDC -> COP or reverse)
    
    costs_r1 = np.zeros((num_sims, horizon + 1))
    costs_r2 = np.zeros((num_sims, horizon + 1))
    costs_r3 = np.zeros((num_sims, horizon + 1))
    
    fee_r1 = 0.005 # 0.5% fiat spread
    fee_r2 = 0.003 # 0.3% crypto fee
    fee_r3 = 0.005 # 0.5% multiple trade fee
    
    for t in range(horizon + 1):
        if source == "BRL" and target == "COP":
            # Route 1: Direct exchange rate on day t
            R1_t = (S_COP_sim[:, t] / S_BRL_sim[:, t]) * (1.0 - fee_r1)
            # Route 2: USDT
            # USDCUSDT represents USDT per USDC, which is approximately USDT/USD.
            # Convert BRL to USDT: USDT = BRL / (S_BRL * S_USDCUSDT)
            # Convert USDT to COP: COP = USDT * S_COP
            R2_t = (S_COP_sim[:, t] / (S_BRL_sim[:, t] * S_USDCUSDT_sim[:, t])) * (1.0 - fee_r2)
            # Route 3: BNB
            # Convert BRL to USDT: USDT = BRL / (S_BRL * S_USDCUSDT)
            # Convert USDT to BNB: BNB = USDT / S_BNBUSDT
            # Convert BNB to USDC: USDC = BNB * (S_BNBUSDT / S_USDCUSDT) = BNB * S_BNBUSDC
            # Convert USDC to COP: COP = USDC * S_COP
            # R3_t simplifies to:
            # R3_t = (S_COP_sim[:, t] / (S_BRL_sim[:, t] * S_USDCUSDT_sim[:, t])) * (S_BNBUSDC_t / S_BNBUSDT_t) ...
            # Wait, S_BNBUSDC / S_BNBUSDT is exactly 1/S_USDCUSDT!
            # Let's use the exact formula:
            # USDT = BRL / (S_BRL * S_USDCUSDT)
            # BNB = USDT / S_BNBUSDT
            # USDC = BNB * (S_BNBUSDT / S_USDCUSDT) [using simulated ratio]
            # COP = USDC * S_COP
            R3_t = (S_COP_sim[:, t] / (S_BRL_sim[:, t] * S_USDCUSDT_sim[:, t])) * (1.0 - fee_r3)
        else:
            # COP -> BRL
            R1_t = (S_BRL_sim[:, t] / S_COP_sim[:, t]) * (1.0 - fee_r1)
            R2_t = ((S_BRL_sim[:, t] * S_USDCUSDT_sim[:, t]) / S_COP_sim[:, t]) * (1.0 - fee_r2)
            R3_t = ((S_BRL_sim[:, t] * S_USDCUSDT_sim[:, t]) / S_COP_sim[:, t]) * (1.0 - fee_r3)
            
        # Cost in USD normalized:
        # Cost_USD = amount_usd_initial * (R_spot_0 / R_t)
        # If R_t is higher, Cost_USD is lower.
        costs_r1[:, t] = amount_usd_initial * (R_spot_0 / R1_t)
        costs_r2[:, t] = amount_usd_initial * (R_spot_0 / R2_t)
        costs_r3[:, t] = amount_usd_initial * (R_spot_0 / R3_t)
        
    routes = {
        "direct": {"name": "Ruta Directa Fiat", "costs": costs_r1, "fee": fee_r1},
        "usdt": {"name": "Ruta Stablecoin (USDT)", "costs": costs_r2, "fee": fee_r2},
        "bnb": {"name": "Ruta Crypto Volátil (BNB)", "costs": costs_r3, "fee": fee_r3}
    }
    
    target_cost = amount_usd_initial * (1 - target_saving_pct / 100.0)
    
    results = {}
    for r_key, r_info in routes.items():
        costs = r_info["costs"]
        means = np.mean(costs, axis=0)
        p5 = np.percentile(costs, 5, axis=0)
        p95 = np.percentile(costs, 95, axis=0)
        prob_below = np.mean(costs <= target_cost, axis=0)
        
        # Decide optimal day based on risk profile
        if risk_profile == "conservative":
            # Minimizes expected cost
            optimal_day = int(np.argmin(means))
            metric_val = float(means[optimal_day])
            current_val = float(means[0])
            expected_saving = max(0.0, current_val - metric_val)
        elif risk_profile == "aggressive":
            # Minimizes 5th percentile cost (seeks maximum saving)
            optimal_day = int(np.argmin(p5))
            metric_val = float(p5[optimal_day])
            current_val = float(p5[0])
            expected_saving = max(0.0, current_val - metric_val)
        else: # moderate
            # Maximizes probability of being under target cost
            optimal_day = int(np.argmax(prob_below))
            metric_val = float(prob_below[optimal_day])
            current_val = float(prob_below[0])
            # For moderate saving calculation, we can fall back to expected saving on mean
            expected_saving = max(0.0, float(means[0]) - float(means[optimal_day]))
            
        recommendation = "Ejecutar ahora" if (optimal_day == 0 or expected_saving <= 0.05) else f"Esperar {optimal_day} días"
        
        # We sample 25 paths for visualization
        sample_paths = costs[np.random.choice(num_sims, 25, replace=False), :].tolist()
        
        optimal_day_costs = costs[:, optimal_day]
        losses = (optimal_day_costs - amount_usd_initial) / amount_usd_initial
        var_95 = np.percentile(losses, 95)
        cvar_95 = float(np.mean(losses[losses >= var_95]) * 100.0)

        hist, bin_edges = np.histogram(optimal_day_costs, bins=25)
        histogram = [
            {"bin_start": float(bin_edges[i]), "bin_end": float(bin_edges[i+1]), "count": int(hist[i])}
            for i in range(len(hist))
        ]
        
        daily_summary = []
        for t in range(horizon + 1):
            daily_summary.append({
                "day": t,
                "cost_mean": float(means[t]),
                "cost_p5": float(p5[t]),
                "cost_p95": float(p95[t]),
                "prob_below_target": float(prob_below[t])
            })
            
        results[r_key] = {
            "name": r_info["name"],
            "optimal_day": optimal_day,
            "expected_saving": expected_saving,
            "recommendation": recommendation,
            "metric_value": metric_val,
            "current_cost": float(means[0]),
            "expected_cost": float(means[optimal_day]),
            "cvar_95": cvar_95,
            "daily_summary": daily_summary,
            "sample_paths": sample_paths,
            "histogram": histogram
        }
        
    # Choose best route based on lowest expected_cost at their respective optimal days
    best_route_key = min(results.keys(), key=lambda k: results[k]["expected_cost"])
    
    # Sample 25 paths of oil and EURCUSD for frontend visualization
    sample_size = min(25, num_sims)
    sampled_indices = np.random.choice(num_sims, sample_size, replace=False)
    oil_paths = S_OIL_sim[sampled_indices, :].tolist()
    eurc_usd_paths = S_EURCUSD_sim[sampled_indices, :].tolist()
    
    return {
        "source": source,
        "target": target,
        "amount": amount,
        "amount_usd_initial": amount_usd_initial,
        "risk_profile": risk_profile,
        "best_route": best_route_key,
        "routes": results,
        "oil_paths": oil_paths,
        "eurc_usd_paths": eurc_usd_paths
    }

