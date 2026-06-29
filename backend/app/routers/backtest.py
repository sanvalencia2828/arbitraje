from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from ..database import get_db
from ..models import BacktestResult
from ..services.backtesting import run_triangular_backtest, run_conversion_backtest

router = APIRouter(prefix="/backtest", tags=["backtest"])

class RunBacktestRequest(BaseModel):
    strategy: str # "triangular_arb" or "conversion_optimal"
    start_date: str # "YYYY-MM-DD"
    end_date: str # "YYYY-MM-DD"
    threshold: Optional[float] = None # e.g. 0.3%
    capital: Optional[float] = 1000.0
    horizon: Optional[int] = 30
    risk_profile: Optional[str] = "moderate"

@router.post("/run")
def run_backtest(req: RunBacktestRequest, db: Session = Depends(get_db)):
    """
    Executes a historical backtest for a strategy and saves the result to the database.
    """
    try:
        if req.strategy == "triangular_arb":
            threshold_val = req.threshold if req.threshold is not None else 0.3
            res = run_triangular_backtest(
                db=db,
                start_date=req.start_date,
                end_date=req.end_date,
                threshold=threshold_val,
                capital=req.capital
            )
        elif req.strategy == "conversion_optimal":
            res = run_conversion_backtest(
                db=db,
                start_date=req.start_date,
                end_date=req.end_date,
                horizon=req.horizon,
                risk_profile=req.risk_profile
            )
        else:
            raise HTTPException(status_code=400, detail="Invalid strategy name. Must be 'triangular_arb' or 'conversion_optimal'")
            
        return {
            "status": "success",
            "id": res.id,
            "strategy_name": res.strategy_name,
            "period_start": res.period_start,
            "period_end": res.period_end,
            "total_return": res.total_return,
            "sharpe_ratio": res.sharpe_ratio,
            "max_drawdown": res.max_drawdown,
            "details": res.details
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Backtest execution failed: {str(e)}")

@router.get("/results")
def get_backtest_results(db: Session = Depends(get_db)):
    """
    Retrieves all previously run backtests.
    """
    try:
        results = db.query(BacktestResult).order_by(BacktestResult.id.desc()).all()
        res_list = []
        for r in results:
            res_list.append({
                "id": r.id,
                "strategy_name": r.strategy_name,
                "period_start": r.period_start,
                "period_end": r.period_end,
                "total_return": r.total_return,
                "sharpe_ratio": r.sharpe_ratio,
                "max_drawdown": r.max_drawdown,
                "details": r.details
            })
        return res_list
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch backtest results: {str(e)}")
