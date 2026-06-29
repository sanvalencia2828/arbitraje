from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..services.fx_sentiment import get_market_sentiment

router = APIRouter(prefix="/sentiment", tags=["sentiment"])

@router.get("")
def get_sentiment(db: Session = Depends(get_db)):
    """
    Returns the current qualitative market sentiment signals for COP and BRL
    based on WTI oil and EURC/USDC price deviation.
    """
    try:
        return get_market_sentiment(db)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to calculate sentiment: {str(e)}")
