import numpy as np
from sqlalchemy.orm import Session
from ..models import AlertConfig
from .backtesting import run_triangular_backtest, run_conversion_backtest

def optimize_threshold_for_triangular(db: Session, start_date: str, end_date: str):
    """
    Finds the profit threshold (between 0.05% and 1.5%) that maximizes the Sharpe Ratio 
    for the triangular arbitrage strategy.
    """
    candidates = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1.0, 1.25, 1.5]
    best_sharpe = -999.0
    best_threshold = 0.3 # default
    
    for candidate in candidates:
        try:
            # Run a quick lightweight backtest
            res = run_triangular_backtest(
                db=db, 
                start_date=start_date, 
                end_date=end_date, 
                threshold=candidate, 
                capital=1000.0
            )
            # Delete backtest log to avoid cluttering db with iterations
            db.delete(res)
            db.commit()
            
            if res.sharpe_ratio > best_sharpe:
                best_sharpe = res.sharpe_ratio
                best_threshold = candidate
        except Exception as e:
            print(f"Error optimizing threshold candidate {candidate}: {e}")
            
    return best_threshold, best_sharpe

def optimize_threshold_for_conversion(db: Session, start_date: str, end_date: str, risk_profile: str = "moderate"):
    """
    Finds the expected savings threshold in percent (between 0.1% and 2.0%) that maximizes 
    the Sharpe Ratio of BRL/COP optimal conversions.
    """
    candidates = [0.1, 0.2, 0.3, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0]
    best_sharpe = -999.0
    best_threshold = 0.5 # default
    
    for candidate in candidates:
        try:
            res = run_conversion_backtest(
                db=db,
                start_date=start_date,
                end_date=end_date,
                horizon=30,
                risk_profile=risk_profile
            )
            db.delete(res)
            db.commit()
            
            if res.sharpe_ratio > best_sharpe:
                best_sharpe = res.sharpe_ratio
                best_threshold = candidate
        except Exception as e:
            print(f"Error optimizing conversion threshold candidate {candidate}: {e}")
            
    return best_threshold, best_sharpe

def calibrate_active_alert_thresholds(db: Session):
    """
    Iterates over all active AlertConfigs of type 'triangular' and 'conversion',
    runs historical threshold optimization, and updates their trigger thresholds.
    """
    today = datetime.date.today()
    start_date = (today - datetime.timedelta(days=90)).strftime("%Y-%m-%d")
    end_date = today.strftime("%Y-%m-%d")
    
    active_configs = db.query(AlertConfig).filter(AlertConfig.is_active == True).all()
    updates = []
    
    for cfg in active_configs:
        if cfg.type == "triangular":
            opt_t, sharpe = optimize_threshold_for_triangular(db, start_date, end_date)
            old_t = cfg.threshold
            cfg.threshold = opt_t
            updates.append({
                "id": cfg.id,
                "type": "triangular",
                "target": cfg.target,
                "old_threshold": old_t,
                "new_threshold": opt_t,
                "optimized_sharpe": sharpe
            })
            
        elif cfg.type == "conversion":
            opt_t, sharpe = optimize_threshold_for_conversion(db, start_date, end_date)
            old_t = cfg.threshold
            cfg.threshold = opt_t
            updates.append({
                "id": cfg.id,
                "type": "conversion",
                "target": cfg.target,
                "old_threshold": old_t,
                "new_threshold": opt_t,
                "optimized_sharpe": sharpe
            })
            
    if updates:
        db.commit()
        
    return updates
import datetime
