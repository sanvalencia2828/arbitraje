from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from ..database import get_db
from ..services.savings_plan import optimize_savings_plan

router = APIRouter(prefix="/savings-plan", tags=["savings-plan"])


class SavingsPlanRequest(BaseModel):
    savings_brl: float = 0.0
    savings_cop: float = 0.0
    monthly_income_brl: float = 0.0
    monthly_expenses_brl: float = 0.0
    need_loan: bool = False
    loan_amount_cop: float = 0.0
    loan_term_days: int = 30
    risk_profile: str = "moderate"
    use_savings_as_guarantee: bool = False


@router.post("/optimize")
def savings_plan_optimization(req: SavingsPlanRequest, db: Session = Depends(get_db)):
    try:
        result = optimize_savings_plan(
            db=db,
            savings_brl=req.savings_brl,
            savings_cop=req.savings_cop,
            monthly_income_brl=req.monthly_income_brl,
            monthly_expenses_brl=req.monthly_expenses_brl,
            need_loan=req.need_loan,
            loan_amount_cop=req.loan_amount_cop,
            loan_term_days=req.loan_term_days,
            risk_profile=req.risk_profile,
            use_savings_as_guarantee=req.use_savings_as_guarantee,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Savings plan optimization failed: {str(e)}")
