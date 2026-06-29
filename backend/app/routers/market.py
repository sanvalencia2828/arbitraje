from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..services.triangular import fetch_binance_market_data
from ..services.uniswap import get_uniswap_pool_data
from ..services.exchange_rate import get_stats, normalize_pair_name

router = APIRouter(prefix="/market", tags=["market"])

@router.get("/pairs")
def get_monitored_pairs(db: Session = Depends(get_db)):
    """
    Returns the list of monitored asset pairs with their current spot price, bid, ask, and spread.
    """
    try:
        results = []
        
        # 1. EURC/USDC (Uniswap V3)
        try:
            uni = get_uniswap_pool_data(None, None, db)
            price_uni = uni["price"]
            # Mock a small spread for Uniswap based on tick spacing or fees
            bid_uni = price_uni * 0.9995
            ask_uni = price_uni * 1.0005
            results.append({
                "pair": "EURC/USDC",
                "source": "Uniswap V3",
                "price": price_uni,
                "bid": bid_uni,
                "ask": ask_uni,
                "spread_pct": abs(ask_uni - bid_uni) / price_uni * 100.0
            })
        except Exception as e:
            print(f"Error fetching EURC/USDC for market status: {e}")
            results.append({
                "pair": "EURC/USDC",
                "source": "Uniswap V3 (Mock Fallback)",
                "price": 1.0025,
                "bid": 1.0020,
                "ask": 1.0030,
                "spread_pct": 0.1
            })
            
        # 2. USDC/USDT (Binance)
        usdc_usdt = fetch_binance_market_data("USDCUSDT")
        results.append({
            "pair": "USDC/USDT",
            "source": "Binance",
            "price": usdc_usdt["price"],
            "bid": usdc_usdt["bid"],
            "ask": usdc_usdt["ask"],
            "spread_pct": abs(usdc_usdt["ask"] - usdc_usdt["bid"]) / usdc_usdt["price"] * 100.0
        })
        
        # 3. BNB/USDT (Binance)
        bnb_usdt = fetch_binance_market_data("BNBUSDT")
        results.append({
            "pair": "BNB/USDT",
            "source": "Binance",
            "price": bnb_usdt["price"],
            "bid": bnb_usdt["bid"],
            "ask": bnb_usdt["ask"],
            "spread_pct": abs(bnb_usdt["ask"] - bnb_usdt["bid"]) / bnb_usdt["price"] * 100.0
        })
        
        # 4. USD/BRL (Yahoo / DB Cache)
        brl_stats = get_stats(db, "USD/BRL")
        results.append({
            "pair": "USD/BRL",
            "source": "Yahoo Finance (Cached)",
            "price": brl_stats["spot"],
            "bid": brl_stats["spot"] * 0.998,
            "ask": brl_stats["spot"] * 1.002,
            "spread_pct": 0.4
        })
        
        # 5. USD/COP (Yahoo / DB Cache)
        cop_stats = get_stats(db, "USD/COP")
        results.append({
            "pair": "USD/COP",
            "source": "Yahoo Finance (Cached)",
            "price": cop_stats["spot"],
            "bid": cop_stats["spot"] * 0.997,
            "ask": cop_stats["spot"] * 1.003,
            "spread_pct": 0.6
        })
        
        # 6. WTI Crude Oil (Yahoo / DB Cache)
        oil_stats = get_stats(db, "CL=F")
        results.append({
            "pair": "USDOIL",
            "source": "Yahoo Finance (Cached)",
            "price": oil_stats["spot"],
            "bid": oil_stats["spot"] * 0.999,
            "ask": oil_stats["spot"] * 1.001,
            "spread_pct": 0.2
        })
        
        # 7. EURC/USD (CoinGecko / DB Cache)
        eurc_stats = get_stats(db, "EURCUSD")
        results.append({
            "pair": "EURC/USD",
            "source": "CoinGecko (Cached)",
            "price": eurc_stats["spot"],
            "bid": eurc_stats["spot"] * 0.9999,
            "ask": eurc_stats["spot"] * 1.0001,
            "spread_pct": 0.02
        })
        
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load market pairs: {str(e)}")

@router.get("/price")
def get_pair_detail(pair: str = Query(..., description="e.g. BNBUSDT, USDCUSDT")):
    """
    Returns current price, bid, ask, and order book depth for a specific Binance symbol.
    """
    try:
        normalized = normalize_pair_name(pair)
        # Check if it's a Binance pair
        if normalized not in ["BNBUSDT", "USDCUSDT", "BNBUSDC", "EURCUSDT"]:
            raise HTTPException(status_code=400, detail=f"Unsupported Binance symbol: {pair}")
            
        data = fetch_binance_market_data(normalized)
        return {
            "pair": normalized,
            "connected": data["connected"],
            "price": data["price"],
            "bid": data["bid"],
            "ask": data["ask"],
            "bids_depth": data["bids"][:5],
            "asks_depth": data["asks"][:5]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch symbol status: {str(e)}")
