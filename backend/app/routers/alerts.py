from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
import datetime
from ..database import get_db
from ..models import AlertConfig, AlertLog
from ..services.uniswap import get_uniswap_pool_data
from ..services.exchange_rate import get_stats
from ..services.simulation import run_monte_carlo_simulation, optimize_conversion_path
from ..services.triangular import TriangularArbitrage


router = APIRouter(prefix="/alerts", tags=["alerts"])

class AlertConfigCreate(BaseModel):
    type: str # "spread", "montecarlo", "triangular", "conversion"
    target: str # "EURC/USDC", "USD/BRL", "USD/COP", "BRL/COP", etc.
    threshold: float
    direction: str # "above", "below", or "change"
    is_active: bool = True
    email: Optional[str] = None
    telegram_chat_id: Optional[str] = None
    capital_allocated: Optional[float] = 1000.0
    daily_stop_loss: Optional[float] = 100.0
    risk_cvar_limit: Optional[float] = 5.0

@router.get("/config")
def get_alert_configs(db: Session = Depends(get_db)):
    """
    Returns list of active alert configurations.
    """
    return db.query(AlertConfig).all()

@router.post("/config")
def create_alert_config(data: AlertConfigCreate, db: Session = Depends(get_db)):
    """
    Creates a new alert configuration.
    """
    valid_types = ["spread", "montecarlo", "triangular", "conversion"]
    if data.type not in valid_types:
        raise HTTPException(status_code=400, detail=f"Type must be one of {valid_types}")
    if data.direction not in ["above", "below", "change"]:
        raise HTTPException(status_code=400, detail="Direction must be 'above', 'below', or 'change'")
        
    db_alert = AlertConfig(
        type=data.type,
        target=data.target.upper(),
        threshold=data.threshold,
        direction=data.direction,
        is_active=data.is_active,
        email=data.email,
        telegram_chat_id=data.telegram_chat_id,
        capital_allocated=data.capital_allocated,
        daily_stop_loss=data.daily_stop_loss,
        risk_cvar_limit=data.risk_cvar_limit
    )
    db.add(db_alert)
    db.commit()
    db.refresh(db_alert)
    return db_alert

@router.delete("/config/{alert_id}")
def delete_alert_config(alert_id: int, db: Session = Depends(get_db)):
    """
    Deletes an alert configuration.
    """
    db_alert = db.query(AlertConfig).filter(AlertConfig.id == alert_id).first()
    if not db_alert:
        raise HTTPException(status_code=404, detail="Alert config not found")
        
    db.delete(db_alert)
    db.commit()
    return {"status": "success", "message": "Alert configuration deleted"}

@router.get("/logs")
def get_alert_logs(db: Session = Depends(get_db)):
    """
    Returns the log of triggered alerts.
    """
    logs = db.query(AlertLog).order_by(AlertLog.timestamp.desc()).limit(50).all()
    # Format log response to include config details
    result = []
    for log in logs:
        result.append({
            "id": log.id,
            "alert_id": log.alert_id,
            "message": log.message,
            "timestamp": log.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "triggered_value": log.triggered_value,
            "type": log.config.type if log.config else "Unknown",
            "target": log.config.target if log.config else "Unknown",
            "threshold": log.config.threshold if log.config else 0.0
        })
    return result

@router.post("/check")
def check_alerts(db: Session = Depends(get_db)):
    """
    Triggers a check on all active alert configs, evaluates current metrics,
    logs any triggered thresholds, and returns triggered events.
    """
    active_configs = db.query(AlertConfig).filter(AlertConfig.is_active == True).all()
    triggered_count = 0
    triggered_logs = []
    
    # Store local caches to prevent redundant calls
    spot_data_cache = {}
    mc_data_cache = {}
    
    for cfg in active_configs:
        try:
            # Common risk parameters (with defaults)
            capital = cfg.capital_allocated if cfg.capital_allocated is not None else 1000.0
            stop_loss = cfg.daily_stop_loss if cfg.daily_stop_loss is not None else 100.0
            cvar_limit = cfg.risk_cvar_limit if cfg.risk_cvar_limit is not None else 5.0

            if cfg.type == "spread" and cfg.target == "EURC/USDC":
                # Check live pool spread
                if "EURC/USDC" not in spot_data_cache:
                    pool_data = get_uniswap_pool_data(None, None, db)
                    # 1 EURC = 1 USDC reference price
                    price = pool_data["price"]
                    spread = abs(price - 1.0) / 1.0
                    spot_data_cache["EURC/USDC"] = (price, spread)
                
                price, spread = spot_data_cache["EURC/USDC"]
                
                # Check condition
                triggered = False
                if cfg.direction == "above" and spread >= cfg.threshold:
                    triggered = True
                elif cfg.direction == "below" and spread <= cfg.threshold:
                    triggered = True
                    
                if triggered:
                    # Risk evaluation: stablecoin spread is low risk, CVaR ~ 0.1%
                    cvar = 0.1
                    potential_loss = capital * (cvar / 100.0)
                    risk_ok = cvar <= cvar_limit and potential_loss <= stop_loss
                    
                    if risk_ok:
                        msg = f"EURC/USDC spread ({spread*100:.3f}%) is {cfg.direction} threshold ({cfg.threshold*100:.3f}%). CVaR {cvar:.2f}% (Riesgo OK)"
                        # Check if recently logged to prevent flooding (e.g. within last 1 hour)
                        one_hour_ago = datetime.datetime.utcnow() - datetime.timedelta(hours=1)
                        recent_log = db.query(AlertLog).filter(
                            AlertLog.alert_id == cfg.id,
                            AlertLog.timestamp >= one_hour_ago
                        ).first()
                        
                        if not recent_log:
                            new_log = AlertLog(alert_id=cfg.id, message=msg, triggered_value=spread)
                            db.add(new_log)
                            triggered_count += 1
                            triggered_logs.append({"alert_id": cfg.id, "message": msg, "value": spread})
                    else:
                        print(f"Alert {cfg.id} spread triggered but blocked by risk limits (CVaR {cvar:.2f}%, loss {potential_loss:.2f} USD)")
                        
            elif cfg.type == "montecarlo" and cfg.target in ["USD/BRL", "USD/COP"]:
                # Check MC optimization recommendations
                pair = cfg.target
                if pair not in mc_data_cache:
                    # Run a quick moderate simulation
                    stats = get_stats(db, pair)
                    res = run_monte_carlo_simulation(
                        spot=stats["spot"],
                        daily_drift=stats["daily_drift"],
                        daily_vol=stats["daily_volatility"],
                        horizon=30,
                        num_sims=5000,
                        operation="send",
                        amount_usd=capital, # use configured capital
                        risk_profile="moderate"
                    )
                    mc_data_cache[pair] = res
                    
                res = mc_data_cache[pair]
                optimal_day = res["optimal_day"]
                saving = res["expected_saving"]
                cvar = res.get("cvar_95", 1.0)
                
                triggered = False
                if cfg.direction == "above" and saving >= cfg.threshold:
                    triggered = True
                elif cfg.direction == "change" and optimal_day > 0:
                    triggered = True
                    
                if triggered:
                    potential_loss = capital * (cvar / 100.0)
                    risk_ok = cvar <= cvar_limit and potential_loss <= stop_loss
                    
                    if risk_ok:
                        msg = f"USD/{pair[-3:]} simulation suggests waiting {optimal_day} days. Saving: ${saving:.2f} USD. CVaR {cvar:.2f}% (Riesgo OK)"
                        one_hour_ago = datetime.datetime.utcnow() - datetime.timedelta(hours=1)
                        recent_log = db.query(AlertLog).filter(
                            AlertLog.alert_id == cfg.id,
                            AlertLog.timestamp >= one_hour_ago
                        ).first()
                        
                        if not recent_log:
                            new_log = AlertLog(alert_id=cfg.id, message=msg, triggered_value=saving)
                            db.add(new_log)
                            triggered_count += 1
                            triggered_logs.append({"alert_id": cfg.id, "message": msg, "value": saving})
                    else:
                        print(f"Alert {cfg.id} MC triggered but blocked by risk limits (CVaR {cvar:.2f}%, loss {potential_loss:.2f} USD)")

            elif cfg.type == "triangular":
                # Check active triangular opportunities
                engine = TriangularArbitrage(db)
                opps = engine.find_opportunities(threshold_pct=0.0)
                target_route = cfg.target.upper()
                for opp in opps:
                    normalized_route_key = opp["route_key"].replace("_", "/").upper()
                    if target_route in ["ALL", "ANY", ""] or target_route in normalized_route_key:
                        profit = opp["net_profit_percent"]
                        triggered = False
                        if cfg.direction == "above" and profit >= cfg.threshold:
                            triggered = True
                        
                        if triggered:
                            # Estimate CVaR based on route assets
                            route_key = opp["route_key"]
                            if "solana" in route_key:
                                cvar = 4.12
                            elif "bsc" in route_key:
                                cvar = 3.09
                            else:
                                cvar = 0.21
                                
                            potential_loss = capital * (cvar / 100.0)
                            risk_ok = cvar <= cvar_limit and potential_loss <= stop_loss
                            
                            if risk_ok:
                                msg = f"Triangular opportunity: {opp['route_name']} with profit {profit:.3f}% (threshold: {cfg.threshold}%). CVaR {cvar:.2f}% (Riesgo OK)"
                                one_hour_ago = datetime.datetime.utcnow() - datetime.timedelta(hours=1)
                                recent_log = db.query(AlertLog).filter(
                                    AlertLog.alert_id == cfg.id,
                                    AlertLog.timestamp >= one_hour_ago
                                ).first()
                                if not recent_log:
                                    new_log = AlertLog(alert_id=cfg.id, message=msg, triggered_value=profit)
                                    db.add(new_log)
                                    triggered_count += 1
                                    triggered_logs.append({"alert_id": cfg.id, "message": msg, "value": profit})
                                    break
                            else:
                                print(f"Alert {cfg.id} Triangular triggered but blocked by risk limits (CVaR {cvar:.2f}%, loss {potential_loss:.2f} USD)")

            elif cfg.type == "conversion" and "/" in cfg.target:
                # Target format is e.g. BRL/COP
                parts = cfg.target.split("/")
                if len(parts) == 2:
                    src, tgt = parts[0].upper(), parts[1].upper()
                    opt = optimize_conversion_path(db, amount=capital, source=src, target=tgt)
                    best_route = opt["best_route"]
                    best_opt_info = opt["routes"][best_route]
                    optimal_day = best_opt_info["optimal_day"]
                    expected_saving = best_opt_info["expected_saving"]
                    cvar = best_opt_info.get("cvar_95", 2.0)
                    
                    triggered = False
                    if cfg.direction == "change" and optimal_day == 0:
                        triggered = True
                    elif cfg.direction == "above" and expected_saving >= cfg.threshold:
                        triggered = True
                        
                    if triggered:
                        potential_loss = capital * (cvar / 100.0)
                        risk_ok = cvar <= cvar_limit and potential_loss <= stop_loss
                        
                        if risk_ok:
                            msg = f"Conversion optimization: Convert {src} → {tgt} today via '{best_route}'! Expected saving: ${expected_saving:.2f} USD. CVaR {cvar:.2f}% (Riesgo OK)"
                            one_hour_ago = datetime.datetime.utcnow() - datetime.timedelta(hours=1)
                            recent_log = db.query(AlertLog).filter(
                                AlertLog.alert_id == cfg.id,
                                AlertLog.timestamp >= one_hour_ago
                            ).first()
                            if not recent_log:
                                new_log = AlertLog(alert_id=cfg.id, message=msg, triggered_value=float(expected_saving))
                                db.add(new_log)
                                triggered_count += 1
                                triggered_logs.append({"alert_id": cfg.id, "message": msg, "value": float(expected_saving)})
                        else:
                            print(f"Alert {cfg.id} Conversion triggered but blocked by risk limits (CVaR {cvar:.2f}%, loss {potential_loss:.2f} USD)")

                        
        except Exception as e:
            print(f"Failed to check alert config {cfg.id}: {e}")
            
    if triggered_count > 0:
        db.commit()
        
    return {"triggered_count": triggered_count, "triggered_logs": triggered_logs}
