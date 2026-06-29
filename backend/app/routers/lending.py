from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from ..database import get_db
from ..services.lending_optimizer import optimize_lending

router = APIRouter(prefix="/lending", tags=["lending"])

class LendingRequest(BaseModel):
    loan_amount_cop: float
    loan_term_days: int = 30
    brl_interest_rate: float = 0.1375
    cop_interest_rate: float = 0.1200
    risk_profile: str = "moderate"
    horizon: int = 60
    seed: int = 42

@router.post("/optimize")
def lending_optimization(req: LendingRequest, db: Session = Depends(get_db)):
    try:
        result = optimize_lending(
            db=db,
            loan_amount_cop=req.loan_amount_cop,
            loan_term_days=req.loan_term_days,
            brl_interest_rate=req.brl_interest_rate,
            cop_interest_rate=req.cop_interest_rate,
            risk_profile=req.risk_profile,
            horizon=req.horizon,
            seed=req.seed
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lending optimization failed: {str(e)}")
