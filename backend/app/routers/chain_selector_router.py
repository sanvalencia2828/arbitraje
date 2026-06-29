from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import SessionLocal
from ..services.chain_selector import calculate_chain_suggestion, get_suggestion_history
from typing import List, Optional

router = APIRouter(
    prefix="/chain-suggestion",
    tags=["Chain Selector"]
)

# Dependency to get db session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@router.get("")
def get_chain_suggestion(
    btc_threshold: Optional[float] = Query(None, description="BTC Dominance threshold to determine risk-off"),
    usdt_threshold: Optional[float] = Query(None, description="USDT Dominance threshold to determine risk-off"),
    db: Session = Depends(get_db)
):
    """
    Calculate and return the daily chain suggestion.
    Evaluates CoinGecko global market data and relative strength ratios
    against BTC for Ethereum, Solana, and BNB Chain.
    """
    try:
        kwargs = {}
        if btc_threshold is not None:
            kwargs["btc_threshold"] = btc_threshold
        if usdt_threshold is not None:
            kwargs["usdt_threshold"] = usdt_threshold
            
        suggestion = calculate_chain_suggestion(db, **kwargs)
        return suggestion
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to calculate chain suggestion: {str(e)}")

@router.get("/history")
def get_chain_suggestion_history(
    limit: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """
    Get historical chain suggestion logs (last N suggestions).
    """
    try:
        history = get_suggestion_history(db, limit=limit)
        return [
            {
                "id": h.id,
                "timestamp": h.timestamp.isoformat(),
                "recommended_chain": h.recommended_chain,
                "btc_dominance": h.btc_dominance,
                "usdt_dominance": h.usdt_dominance,
                "eth_btc_ratio": h.eth_btc_ratio,
                "sol_btc_ratio": h.sol_btc_ratio,
                "bnb_btc_ratio": h.bnb_btc_ratio,
                "eth_btc_change_7d": h.eth_btc_change_7d,
                "sol_btc_change_7d": h.sol_btc_change_7d,
                "bnb_btc_change_7d": h.bnb_btc_change_7d,
                "market_environment": h.market_environment,
                "ethereum_score": h.ethereum_score,
                "solana_score": h.solana_score,
                "bnb_score": h.bnb_score,
                "details": h.details
            }
            for h in history
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch suggestion history: {str(e)}")
