from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..services.interest_rates import get_interest_rates

router = APIRouter(prefix="/rates", tags=["rates"])

@router.get("/interest")
def interest_rates(force_refresh: bool = Query(False), db: Session = Depends(get_db)):
    """
    Returns current interest rates for BRL (Selic) and COP (BanRep policy rate).
    Fetches from official central bank APIs with 24h cache.
    """
    try:
        rates = get_interest_rates(db, force_refresh=force_refresh)
        return rates
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch interest rates: {str(e)}")
