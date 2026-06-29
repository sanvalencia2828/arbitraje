from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from ..database import get_db
from ..models import ManualPoolRange
from ..services.raydium_pools import compare_platforms, tick_to_price, price_to_tick

router = APIRouter(prefix="/pools", tags=["pools"])


class ManualPoolRangeCreate(BaseModel):
    pool_address: str
    tick_lower: int
    tick_upper: int
    liquidity: float
    network: str = "mainnet"


class PoolCompareRequest(BaseModel):
    pair: str = "SOL/USDC"
    amount_usd: float = 1000.0
    tick_lower: int = -50000
    tick_upper: int = 50000
    current_tick: int = 0


@router.get("/manual")
def get_manual_ranges(db: Session = Depends(get_db)):
    return db.query(ManualPoolRange).all()


@router.post("/manual")
def add_manual_range(data: ManualPoolRangeCreate, db: Session = Depends(get_db)):
    addr = data.pool_address.strip().lower()
    if not addr.startswith("0x"):
        raise HTTPException(status_code=400, detail="Invalid pool address. Must start with 0x")
    if data.tick_lower >= data.tick_upper:
        raise HTTPException(status_code=400, detail="tick_lower must be strictly less than tick_upper")
    if data.liquidity <= 0:
        raise HTTPException(status_code=400, detail="Liquidity must be greater than zero")
    db_range = ManualPoolRange(
        pool_address=addr,
        tick_lower=data.tick_lower,
        tick_upper=data.tick_upper,
        liquidity=data.liquidity,
        network=data.network.strip().lower()
    )
    db.add(db_range)
    db.commit()
    db.refresh(db_range)
    return db_range


@router.delete("/manual/{range_id}")
def delete_manual_range(range_id: int, db: Session = Depends(get_db)):
    db_range = db.query(ManualPoolRange).filter(ManualPoolRange.id == range_id).first()
    if not db_range:
        raise HTTPException(status_code=404, detail="Range not found")
    db.delete(db_range)
    db.commit()
    return {"status": "success", "message": "Pool range deleted"}


@router.post("/compare")
def compare_pools(req: PoolCompareRequest):
    try:
        result = compare_platforms(
            pair=req.pair,
            amount_usd=req.amount_usd,
            tick_lower=req.tick_lower,
            tick_upper=req.tick_upper,
            current_tick=req.current_tick,
        )
        result["math"] = {
            "price_lower": round(tick_to_price(req.tick_lower), 4),
            "price_upper": round(tick_to_price(req.tick_upper), 4),
            "current_tick": req.current_tick,
        }
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Pool comparison failed: {str(e)}")
