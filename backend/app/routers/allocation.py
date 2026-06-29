from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..services.capital_allocation import get_capital_allocation

router = APIRouter(prefix="/allocation", tags=["allocation"])

@router.get("/recommendation")
def get_allocation_recommendation(
    capital: float = Query(10000.0, description="Total capital allocated to trading in USD"),
    stop_loss_pct: float = Query(2.0, description="Daily stop loss limit in percentage of capital"),
    max_exposure: float = Query(0.4, description="Maximum exposure weight per asset (e.g. 0.4 = 40%)"),
    db: Session = Depends(get_db)
):
    """
    Returns risk-optimized capital allocation vector across all active opportunities.
    """
    try:
        recommendations = get_capital_allocation(
            db=db,
            total_capital=capital,
            stop_loss_pct=stop_loss_pct,
            max_exposure=max_exposure
        )
        return recommendations
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to calculate capital allocation: {str(e)}")
