from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import AlertConfig, BacktestResult
from ..services.threshold_optimizer import calibrate_active_alert_thresholds

router = APIRouter(prefix="/docs", tags=["strategy"])

@router.get("/strategy")
def get_strategy_documentation(db: Session = Depends(get_db)):
    """
    Returns a documentation summary of the current active strategy, alert configurations,
    capital limits, and latest backtesting results.
    """
    try:
        # 1. Fetch active configurations
        configs = db.query(AlertConfig).filter(AlertConfig.is_active == True).all()
        active_thresholds = []
        total_capital_allocated = 0.0
        
        for c in configs:
            active_thresholds.append({
                "id": c.id,
                "type": c.type,
                "target": c.target,
                "threshold": c.threshold,
                "direction": c.direction,
                "capital_allocated": c.capital_allocated or 1000.0,
                "daily_stop_loss": c.daily_stop_loss or 100.0,
                "risk_cvar_limit": c.risk_cvar_limit or 5.0
            })
            total_capital_allocated += (c.capital_allocated or 0.0)
            
        # 2. Fetch latest backtest results
        latest_tri = db.query(BacktestResult).filter(BacktestResult.strategy_name == "triangular_arb").order_by(BacktestResult.id.desc()).first()
        latest_conv = db.query(BacktestResult).filter(BacktestResult.strategy_name == "conversion_optimal").order_by(BacktestResult.id.desc()).first()
        
        historical_performance = {}
        if latest_tri:
            historical_performance["triangular_arbitrage"] = {
                "run_id": latest_tri.id,
                "period": f"{latest_tri.period_start} to {latest_tri.period_end}",
                "total_return_pct": latest_tri.total_return,
                "sharpe_ratio": latest_tri.sharpe_ratio,
                "max_drawdown_pct": latest_tri.max_drawdown
            }
        else:
            historical_performance["triangular_arbitrage"] = "No backtest run yet"
            
        if latest_conv:
            historical_performance["conversion_optimal"] = {
                "run_id": latest_conv.id,
                "period": f"{latest_conv.period_start} to {latest_conv.period_end}",
                "total_return_pct": latest_conv.total_return,
                "sharpe_ratio": latest_conv.sharpe_ratio,
                "max_drawdown_pct": latest_conv.max_drawdown
            }
        else:
            historical_performance["conversion_optimal"] = "No backtest run yet"
            
        # 3. Algorithm methodology documentation
        methodology = {
            "arbitrage_engine": {
                "description": "Scans unified token graph across Uniswap V3 (Ethereum), PancakeSwap V2 (BSC), Orca (Solana), Jupiter (Solana) and Binance orderbooks.",
                "assumptions": {
                    "stablecoin_slippage_pct": 0.02,
                    "volatile_slippage_pct": 0.15,
                    "cross_chain_bridge_fee_pct": 0.10,
                    "execution_latency_secs": 12.0
                }
            },
            "risk_model": {
                "description": "Conditional Value at Risk (CVaR at 95% confidence level) computed daily via Geometric Brownian Motion simulation paths. Risk control blocks trade alerts if estimated potential losses exceed daily stop loss configurations.",
                "confidence_level": 0.95
            },
            "capital_allocation": {
                "description": "Markowitz mean-variance optimization portfolio model solved via Projected Gradient Descent (PGD) in NumPy. Allocates total available capital subject to exposure limits and asset covariances."
            }
        }
        
        return {
            "strategy_status": "active",
            "active_thresholds": active_thresholds,
            "total_capital_allocated_alerts": total_capital_allocated,
            "historical_performance": historical_performance,
            "methodology": methodology
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate strategy documentation: {str(e)}")

@router.post("/strategy/calibrate")
def calibrate_thresholds(db: Session = Depends(get_db)):
    """
    Runs threshold optimization based on historical Sharpe Ratio and updates alert configuration thresholds automatically.
    """
    try:
        calibrations = calibrate_active_alert_thresholds(db)
        return {
            "status": "success",
            "message": f"Successfully calibrated {len(calibrations)} active alert configurations.",
            "details": calibrations
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Threshold calibration failed: {str(e)}")
