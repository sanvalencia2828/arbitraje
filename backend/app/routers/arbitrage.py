from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
import datetime
from ..database import get_db
from ..models import ArbitragePair, OpportunityHistory
from ..services.uniswap import get_uniswap_pool_data, calculate_effective_price

router = APIRouter(prefix="/arbitrage", tags=["arbitrage"])

# Pydantic Schemas
class ArbitragePairCreate(BaseModel):
    base: str
    quote: str
    pool_address: str
    network: str = "ethereum"
    fee: int = 500
    is_active: bool = True
    rpc_url: Optional[str] = None
    decimals_base: int = 18
    decimals_quote: int = 18
    chainlink_feed_base: Optional[str] = None
    chainlink_feed_quote: Optional[str] = None

class ArbitragePairUpdate(BaseModel):
    base: Optional[str] = None
    quote: Optional[str] = None
    pool_address: Optional[str] = None
    network: Optional[str] = None
    fee: Optional[int] = None
    is_active: Optional[bool] = None
    rpc_url: Optional[str] = None
    decimals_base: Optional[int] = None
    decimals_quote: Optional[int] = None
    chainlink_feed_base: Optional[str] = None
    chainlink_feed_quote: Optional[str] = None


@router.get("/pairs", response_model=List[dict])
def get_arbitrage_pairs(db: Session = Depends(get_db)):
    """
    Returns all configured arbitrage pairs.
    """
    pairs = db.query(ArbitragePair).all()
    return [
        {
            "id": p.id,
            "base": p.base,
            "quote": p.quote,
            "pool_address": p.pool_address,
            "network": p.network,
            "fee": p.fee,
            "is_active": p.is_active,
            "rpc_url": p.rpc_url,
            "decimals_base": p.decimals_base,
            "decimals_quote": p.decimals_quote,
            "chainlink_feed_base": p.chainlink_feed_base,
            "chainlink_feed_quote": p.chainlink_feed_quote
        }
        for p in pairs
    ]

@router.post("/pairs")
def create_arbitrage_pair(data: ArbitragePairCreate, db: Session = Depends(get_db)):
    """
    Registers a new arbitrage pair.
    """
    addr = data.pool_address.strip().lower()
    if not addr.startswith("0x"):
        raise HTTPException(status_code=400, detail="Invalid pool address. Must start with 0x")
        
    db_pair = ArbitragePair(
        base=data.base.upper().strip(),
        quote=data.quote.upper().strip(),
        pool_address=addr,
        network=data.network.lower().strip(),
        fee=data.fee,
        is_active=data.is_active,
        rpc_url=data.rpc_url,
        decimals_base=data.decimals_base,
        decimals_quote=data.decimals_quote,
        chainlink_feed_base=data.chainlink_feed_base.strip() if data.chainlink_feed_base else None,
        chainlink_feed_quote=data.chainlink_feed_quote.strip() if data.chainlink_feed_quote else None
    )
    db.add(db_pair)
    db.commit()
    db.refresh(db_pair)
    return db_pair

@router.put("/pairs/{pair_id}")
def update_arbitrage_pair(pair_id: int, data: ArbitragePairUpdate, db: Session = Depends(get_db)):
    """
    Updates an existing arbitrage pair configuration.
    """
    db_pair = db.query(ArbitragePair).filter(ArbitragePair.id == pair_id).first()
    if not db_pair:
        raise HTTPException(status_code=404, detail="Arbitrage pair not found")
        
    update_data = data.dict(exclude_unset=True)
    for key, val in update_data.items():
        if key == "pool_address":
            val = val.strip().lower()
        setattr(db_pair, key, val)
        
    db.commit()
    db.refresh(db_pair)
    return db_pair

@router.delete("/pairs/{pair_id}")
def delete_arbitrage_pair(pair_id: int, db: Session = Depends(get_db)):
    """
    Deletes an arbitrage pair.
    """
    db_pair = db.query(ArbitragePair).filter(ArbitragePair.id == pair_id).first()
    if not db_pair:
        raise HTTPException(status_code=404, detail="Arbitrage pair not found")
        
    db.delete(db_pair)
    db.commit()
    return {"status": "success", "message": "Arbitrage pair deleted"}


@router.get("/opportunities")
def get_active_opportunities(limit: int = 20, db: Session = Depends(get_db)):
    """
    Returns active/profitable arbitrage opportunities sorted by date.
    """
    opps = db.query(OpportunityHistory).filter(
        OpportunityHistory.is_active == True
    ).order_by(OpportunityHistory.timestamp.desc()).limit(limit).all()
    
    result = []
    for opp in opps:
        result.append({
            "id": opp.id,
            "pair_name": f"{opp.pair.base}/{opp.pair.quote}" if opp.pair else "Unknown",
            "timestamp": opp.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "pool_price": opp.pool_price,
            "reference_price": opp.reference_price,
            "spread_pct": opp.spread_pct,
            "slippage_pct": opp.slippage_pct,
            "gas_cost_usd": opp.gas_cost_usd,
            "net_profit_usd": opp.net_profit_usd,
            "risk_score": opp.risk_score,
            "volatility": opp.volatility,
            "liquidity_depth": opp.liquidity_depth
        })
    return result


@router.get("/history")
def get_opportunity_history(limit: int = 50, db: Session = Depends(get_db)):
    """
    Returns the complete list of scanned arbitrage opportunities for audit.
    """
    opps = db.query(OpportunityHistory).order_by(OpportunityHistory.timestamp.desc()).limit(limit).all()
    result = []
    for opp in opps:
        result.append({
            "id": opp.id,
            "pair_name": f"{opp.pair.base}/{opp.pair.quote}" if opp.pair else "Unknown",
            "timestamp": opp.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "pool_price": opp.pool_price,
            "reference_price": opp.reference_price,
            "spread_pct": opp.spread_pct,
            "slippage_pct": opp.slippage_pct,
            "gas_cost_usd": opp.gas_cost_usd,
            "net_profit_usd": opp.net_profit_usd,
            "is_active": opp.is_active,
            "risk_score": opp.risk_score,
            "volatility": opp.volatility
        })
    return result


@router.get("/spot")
def get_spot(
    pair_id: Optional[int] = Query(None, description="Select ArbitragePair ID from database"),
    rpc_url: Optional[str] = Query(None),
    pool_address: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Returns spot price, active liquidity, fee tier, and ticks for the requested pool.
    Supports either passing a pair_id or a raw pool_address.
    """
    try:
        decimals_base = 6
        decimals_quote = 6
        fallback_price = 1.0025
        ref_rate = 1.0
        
        # If pair_id is provided, load its configurations
        if pair_id is not None:
            pair = db.query(ArbitragePair).filter(ArbitragePair.id == pair_id).first()
            if not pair:
                raise HTTPException(status_code=404, detail="Pair not found")
            
            p_addr = pool_address if pool_address else pair.pool_address
            p_rpc = rpc_url if rpc_url else pair.rpc_url
            decimals_base = pair.decimals_base
            decimals_quote = pair.decimals_quote
            
            # Select fallback price
            pair_name = f"{pair.base}/{pair.quote}"
            if pair_name == "ETH/BTC":
                fallback_price = 0.0525
            elif pair_name == "LINK/BTC":
                fallback_price = 0.00025
            else:
                fallback_price = 1.0025
        else:
            p_addr = pool_address
            p_rpc = rpc_url
            
        pool_data = get_uniswap_pool_data(
            rpc_url=p_rpc,
            pool_address=p_addr,
            db=db,
            decimals_base=decimals_base,
            decimals_quote=decimals_quote,
            fallback_price=fallback_price
        )
        
        # Compute spread
        # Note: default reference price is 1.0 for EURC/USDC, 0.052 for ETH/BTC, 0.00025 for LINK/BTC
        if pair_id is not None:
            # Synthetic reference rate from Chainlink
            from ..services.chainlink import get_chainlink_price
            ref_price_base = get_chainlink_price(pair.chainlink_feed_base, p_rpc)
            ref_price_quote = get_chainlink_price(pair.chainlink_feed_quote, p_rpc)
            ref_rate = ref_price_base / ref_price_quote
        else:
            ref_rate = 1.0 # default EURC/USDC parity
            
        price = pool_data["price"]
        spread = abs(price - ref_rate) / ref_rate
        
        pool_data["reference_price"] = ref_rate
        pool_data["spread_pct"] = spread * 100.0
        pool_data["arbitrage_opportunity"] = spread > 0.001
        
        return pool_data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading spot pool data: {str(e)}")


@router.post("/simulate-swap")
def simulate_swap(
    amount_in: float,
    direction: str, # "EURC_to_USDC" or "USDC_to_EURC"
    pair_id: Optional[int] = Query(None),
    rpc_url: Optional[str] = Query(None),
    pool_address: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Simulates swap on Uniswap V3 ticks. Supports custom pairs.
    """
    if amount_in <= 0:
        raise HTTPException(status_code=400, detail="Amount in must be greater than zero")
        
    try:
        decimals_base = 6
        decimals_quote = 6
        fallback_price = 1.0025
        ref_rate = 1.0
        
        if pair_id is not None:
            pair = db.query(ArbitragePair).filter(ArbitragePair.id == pair_id).first()
            if not pair:
                raise HTTPException(status_code=404, detail="Pair not found")
            p_addr = pool_address if pool_address else pair.pool_address
            p_rpc = rpc_url if rpc_url else pair.rpc_url
            decimals_base = pair.decimals_base
            decimals_quote = pair.decimals_quote
            pair_name = f"{pair.base}/{pair.quote}"
            if pair_name == "ETH/BTC":
                fallback_price = 0.0525
            elif pair_name == "LINK/BTC":
                fallback_price = 0.00025
            
            from ..services.chainlink import get_chainlink_price
            ref_price_base = get_chainlink_price(pair.chainlink_feed_base, p_rpc)
            ref_price_quote = get_chainlink_price(pair.chainlink_feed_quote, p_rpc)
            ref_rate = ref_price_base / ref_price_quote
        else:
            p_addr = pool_address
            p_rpc = rpc_url
            
        pool_data = get_uniswap_pool_data(
            rpc_url=p_rpc,
            pool_address=p_addr,
            db=db,
            decimals_base=decimals_base,
            decimals_quote=decimals_quote,
            fallback_price=fallback_price
        )
        
        result = calculate_effective_price(
            amount_in=amount_in,
            direction=direction,
            pool_data=pool_data,
            decimals_base=decimals_base,
            decimals_quote=decimals_quote
        )
        
        eff_price = result["effective_price"]
        result["spread_pct"] = abs(eff_price - ref_rate) / ref_rate * 100.0
        
        pool_fee_pct = (pool_data["fee"] / 1_000_000.0) * 100.0
        slippage_pct = result["price_impact"] * 100.0
        net_spread_pct = result["spread_pct"] - pool_fee_pct - slippage_pct
        
        result["net_spread_pct"] = net_spread_pct
        result["is_profitable"] = net_spread_pct > 0.0
        result["pool_fee_pct"] = pool_fee_pct
        result["slippage_pct"] = slippage_pct
        result["reference_price"] = ref_rate
        
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Swap simulation failed: {str(e)}")
