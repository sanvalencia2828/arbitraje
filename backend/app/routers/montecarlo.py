from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
import io
import csv
from pydantic import BaseModel
from typing import Optional
from ..database import get_db
from ..services.exchange_rate import get_stats
from ..services.simulation import run_monte_carlo_simulation, optimize_conversion_path
from ..models import SimulationHistory

router = APIRouter(prefix="/montecarlo", tags=["montecarlo"])

class SimulationRequest(BaseModel):
    pair: str # "USD/BRL" or "USD/COP"
    horizon: int = 30
    simulations: int = 10000
    operation: str = "send" # "send" or "receive"
    amount_usd: float = 1000.0
    risk_profile: str = "moderate" # "conservative", "moderate", "aggressive"
    target_saving_pct: float = 0.5
    seed: int = 42
    window_days: int = 90

class ConversionOptimizationRequest(BaseModel):
    source: str
    target: str
    amount: float
    horizon: int = 30
    risk_profile: str = "moderate"
    target_saving_pct: float = 0.5
    seed: int = 42
    include_oil_sentiment: Optional[bool] = False


@router.get("/stats/{pair:path}")
def get_pair_stats(pair: str, window_days: int = 90, db: Session = Depends(get_db)):
    """
    Returns spot rate and parameters (drift, volatility) for a currency pair (e.g. USD/BRL).
    """
    # Normalize the pair format (replace any dash or slash)
    normalized_pair = pair.replace("-", "/").upper()
    if normalized_pair not in ["USD/BRL", "USD/COP"]:
        raise HTTPException(status_code=400, detail="Invalid currency pair. Supported: USD/BRL, USD/COP")
        
    try:
        stats = get_stats(db, normalized_pair, window_days)
        return stats
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error calculating stats: {str(e)}")

@router.post("/simulate")
def run_simulation(req: SimulationRequest, db: Session = Depends(get_db)):
    """
    Runs a Monte Carlo simulation and saves it to history.
    """
    normalized_pair = req.pair.replace("-", "/").upper()
    if normalized_pair not in ["USD/BRL", "USD/COP"]:
        raise HTTPException(status_code=400, detail="Supported pairs are USD/BRL and USD/COP")
    if req.operation not in ["send", "receive"]:
        raise HTTPException(status_code=400, detail="Operation must be 'send' or 'receive'")
    if req.risk_profile not in ["conservative", "moderate", "aggressive"]:
        raise HTTPException(status_code=400, detail="Invalid risk profile")
        
    try:
        # Get historical params
        stats = get_stats(db, normalized_pair, req.window_days)
        
        # Run simulation
        res = run_monte_carlo_simulation(
            spot=stats["spot"],
            daily_drift=stats["daily_drift"],
            daily_vol=stats["daily_volatility"],
            horizon=req.horizon,
            num_sims=req.simulations,
            operation=req.operation,
            amount_usd=req.amount_usd,
            risk_profile=req.risk_profile,
            target_saving_pct=req.target_saving_pct,
            seed=req.seed
        )
        
        # Save to database
        db_history = SimulationHistory(
            pair=normalized_pair,
            horizon=req.horizon,
            simulations=req.simulations,
            drift=stats["annual_drift"],
            volatility=stats["annual_volatility"],
            current_rate=stats["spot"],
            optimal_day=res["optimal_day"],
            recommendation=res["recommendation"],
            confidence_level=res["confidence_level"],
            expected_saving=res["expected_saving"]
        )
        db.add(db_history)
        db.commit()
        db.refresh(db_history)
        
        # Include history ID
        res["id"] = db_history.id
        
        return res
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Simulation failed: {str(e)}")

@router.get("/history")
def get_simulation_history(db: Session = Depends(get_db)):
    """
    Returns the log of recent simulations.
    """
    history = db.query(SimulationHistory).order_by(SimulationHistory.timestamp.desc()).limit(20).all()
    return history

@router.get("/export/{simulation_id}")
def export_simulation_csv(simulation_id: int, db: Session = Depends(get_db)):
    """
    Exports a summary of a past simulation run as a CSV.
    """
    sim = db.query(SimulationHistory).filter(SimulationHistory.id == simulation_id).first()
    if not sim:
        raise HTTPException(status_code=404, detail="Simulation not found")
        
    output = io.StringIO()
    writer = csv.writer(output)
    
    # Write metadata headers
    writer.writerow(["Parameter", "Value"])
    writer.writerow(["Simulation ID", sim.id])
    writer.writerow(["Pair", sim.pair])
    writer.writerow(["Timestamp", sim.timestamp.strftime("%Y-%m-%d %H:%M:%S")])
    writer.writerow(["Horizon (Days)", sim.horizon])
    writer.writerow(["Number of Sims", sim.simulations])
    writer.writerow(["Annualized Drift", f"{sim.drift:.4f}"])
    writer.writerow(["Annualized Volatility", f"{sim.volatility:.4f}"])
    writer.writerow(["Current Rate", f"{sim.current_rate:.4f}"])
    writer.writerow(["Optimal Execution Day", sim.optimal_day])
    writer.writerow(["Recommendation", sim.recommendation])
    writer.writerow(["Confidence Level", f"{sim.confidence_level * 100:.0f}%"])
    writer.writerow(["Expected Saving (USD)", f"{sim.expected_saving or 0.0:.2f}"])
    
    output.seek(0)
    response = StreamingResponse(
        io.BytesIO(output.getvalue().encode("utf-8")),
        media_type="text/csv"
    )
    response.headers["Content-Disposition"] = f"attachment; filename=montecarlo_simulation_{sim.pair.replace('/', '_')}_{sim.id}.csv"
    return response

@router.post("/optimize-conversion")
def optimize_conversion(req: ConversionOptimizationRequest, db: Session = Depends(get_db)):
    """
    Evaluates conversion pathways between BRL and COP using multivariate simulation
    and recommends the optimal route and execution timing based on user risk profile.
    """
    try:
        res = optimize_conversion_path(
            db=db,
            amount=req.amount,
            source=req.source,
            target=req.target,
            horizon=req.horizon,
            risk_profile=req.risk_profile,
            target_saving_pct=req.target_saving_pct,
            seed=req.seed
        )
        res["include_oil_sentiment"] = req.include_oil_sentiment
        return res
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Conversion optimization failed: {str(e)}")
