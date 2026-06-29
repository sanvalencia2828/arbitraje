import datetime
import logging
import requests
from sqlalchemy.orm import Session
from sqlalchemy import desc
from ..models import ChainSuggestion, PriceHistory

logger = logging.getLogger("chain_selector")

# CoinGecko API URLs (using free endpoints)
COINGECKO_GLOBAL_URL = "https://api.coingecko.com/api/v3/global"
COINGECKO_PRICE_URL = "https://api.coingecko.com/api/v3/simple/price"

# Configuration defaults
DEFAULT_BTC_DOMINANCE_THRESHOLD = 52.0
DEFAULT_USDT_DOMINANCE_THRESHOLD = 5.5

def fetch_coingecko_global():
    """
    Fetch global crypto metrics from CoinGecko.
    Includes fallback mock data in case of rate limits (HTTP 429) or connection issues.
    """
    try:
        response = requests.get(COINGECKO_GLOBAL_URL, timeout=10)
        if response.status_code == 200:
            data = response.json().get("data", {})
            market_cap_percentages = data.get("market_cap_percentage", {})
            return {
                "btc_dominance": market_cap_percentages.get("btc", 54.5),
                "usdt_dominance": market_cap_percentages.get("usdt", 5.2),
            }
        else:
            logger.warning(f"CoinGecko global API returned status {response.status_code}. Using mock fallbacks.")
    except Exception as e:
        logger.error(f"Error fetching global CoinGecko data: {str(e)}. Using mock fallbacks.")
    
    # Mock fallback values
    return {
        "btc_dominance": 54.5,
        "usdt_dominance": 5.2
    }

def fetch_coingecko_prices():
    """
    Fetch prices for ETH, SOL, BNB in BTC terms from CoinGecko.
    Includes fallback mock data in case of rate limits.
    """
    params = {
        "ids": "ethereum,solana,binancecoin",
        "vs_currencies": "btc"
    }
    try:
        response = requests.get(COINGECKO_PRICE_URL, params=params, timeout=10)
        if response.status_code == 200:
            data = response.json()
            return {
                "eth_btc": data.get("ethereum", {}).get("btc", 0.052),
                "sol_btc": data.get("solana", {}).get("btc", 0.0022),
                "bnb_btc": data.get("binancecoin", {}).get("btc", 0.0089)
            }
        else:
            logger.warning(f"CoinGecko price API returned status {response.status_code}. Using mock fallbacks.")
    except Exception as e:
        logger.error(f"Error fetching prices from CoinGecko: {str(e)}. Using mock fallbacks.")
    
    # Mock fallback values
    return {
        "eth_btc": 0.052,
        "sol_btc": 0.0022,
        "bnb_btc": 0.0089
    }

def get_historical_ratio(db: Session, pair: str, days_ago: int = 7) -> float:
    """
    Retrieve the price ratio from PriceHistory from approximately days_ago days.
    """
    target_date = datetime.datetime.utcnow() - datetime.timedelta(days=days_ago)
    
    # Query for the closest PriceHistory entry for this pair around target_date
    record = db.query(PriceHistory).filter(
        PriceHistory.pair == pair,
        PriceHistory.timestamp <= target_date
    ).order_by(desc(PriceHistory.timestamp)).first()
    
    if record:
        return record.price
        
    # If not found, try getting the oldest available record
    oldest_record = db.query(PriceHistory).filter(
        PriceHistory.pair == pair
    ).order_by(PriceHistory.timestamp.asc()).first()
    
    if oldest_record:
        return oldest_record.price
        
    return None

def store_price_history(db: Session, pair: str, price: float):
    """
    Store a price ratio in PriceHistory for future historical lookups.
    """
    # Prevent duplicate records for the exact same hour to avoid db bloat
    one_hour_ago = datetime.datetime.utcnow() - datetime.timedelta(hours=1)
    exists = db.query(PriceHistory).filter(
        PriceHistory.pair == pair,
        PriceHistory.timestamp >= one_hour_ago
    ).first()
    
    if not exists:
        history = PriceHistory(pair=pair, price=price)
        db.add(history)
        db.commit()

def calculate_chain_suggestion(db: Session, btc_threshold: float = DEFAULT_BTC_DOMINANCE_THRESHOLD, usdt_threshold: float = DEFAULT_USDT_DOMINANCE_THRESHOLD) -> dict:
    """
    Main business logic for the Chain Selector.
    1. Fetch current metrics (dominance, prices)
    2. Store current prices in PriceHistory
    3. Calculate 7-day changes
    4. Determine market environment
    5. Score chains
    6. Save suggestion to ChainSuggestion (once per day)
    7. Return suggestion details
    """
    # 1. Fetch current metrics
    global_metrics = fetch_coingecko_global()
    prices = fetch_coingecko_prices()
    
    btc_dom = global_metrics["btc_dominance"]
    usdt_dom = global_metrics["usdt_dominance"]
    
    eth_btc = prices["eth_btc"]
    sol_btc = prices["sol_btc"]
    bnb_btc = prices["bnb_btc"]
    
    # 2. Store current prices in PriceHistory
    store_price_history(db, "ETH/BTC", eth_btc)
    store_price_history(db, "SOL/BTC", sol_btc)
    store_price_history(db, "BNB/BTC", bnb_btc)
    
    # 3. Calculate 7-day changes comparing with historical records in DB
    eth_btc_7d = get_historical_ratio(db, "ETH/BTC", 7)
    sol_btc_7d = get_historical_ratio(db, "SOL/BTC", 7)
    bnb_btc_7d = get_historical_ratio(db, "BNB/BTC", 7)
    
    # Fallback to current ratio if no history is in DB
    eth_change = ((eth_btc - eth_btc_7d) / eth_btc_7d) * 100.0 if eth_btc_7d else 0.0
    sol_change = ((sol_btc - sol_btc_7d) / sol_btc_7d) * 100.0 if sol_btc_7d else 0.0
    bnb_change = ((bnb_btc - bnb_btc_7d) / bnb_btc_7d) * 100.0 if bnb_btc_7d else 0.0
    
    # 4. Determine market environment
    # Standard rule: High BTC dominance + High USDT dominance = risk-off (flight to safety)
    # Low dominance or decreasing stablecoin dominance = risk-on (speculation/DeFi activity)
    is_risk_off = (btc_dom > btc_threshold) or (usdt_dom > usdt_threshold)
    market_env = "risk-off" if is_risk_off else "risk-on"
    
    # 5. Score chains
    # Base scores: Ethereum starts with higher standard DeFi trust
    eth_base = 50.0
    sol_base = 40.0
    bnb_base = 45.0
    
    # Add strength momentum (7-day relative performance against BTC)
    eth_score = eth_base + (eth_change * 2.0)
    sol_score = sol_base + (sol_change * 2.0)
    bnb_score = bnb_base + (bnb_change * 2.0)
    
    # Adjust for market cycle/environment
    if market_env == "risk-on":
        sol_score += 25.0  # Solana is high beta, excels in risk-on cycles
        eth_score += 10.0  # Ethereum gains, but less aggressively than Solana
        bnb_score += 15.0  # BNB performs well in farming and launchpads
    else: # risk-off
        eth_score += 20.0  # Ethereum is seen as the safest DeFi bluechip
        sol_score -= 20.0  # Solana suffers more in liquidations and risk-off
        bnb_score += 5.0   # BNB is relatively stable but rangebound
        
    # Ensure scores are within reasonable bounds
    eth_score = max(0.0, min(100.0, eth_score))
    sol_score = max(0.0, min(100.0, sol_score))
    bnb_score = max(0.0, min(100.0, bnb_score))
    
    # Recommend chain with highest score
    scores_dict = {
        "Ethereum": eth_score,
        "Solana": sol_score,
        "BNB Chain": bnb_score
    }
    recommended = max(scores_dict, key=scores_dict.get)
    
    # Details payload for the UI
    details_json = {
        "eth_base": eth_base,
        "sol_base": sol_base,
        "bnb_base": bnb_base,
        "btc_threshold": btc_threshold,
        "usdt_threshold": usdt_threshold,
        "eth_btc_historical_7d": eth_btc_7d or eth_btc,
        "sol_btc_historical_7d": sol_btc_7d or sol_btc,
        "bnb_btc_historical_7d": bnb_btc_7d or bnb_btc
    }
    
    # 6. Save suggestion in DB daily
    today_start = datetime.datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    existing_today = db.query(ChainSuggestion).filter(
        ChainSuggestion.timestamp >= today_start
    ).first()
    
    suggestion = None
    if existing_today:
        # Update existing record for today
        existing_today.recommended_chain = recommended
        existing_today.btc_dominance = btc_dom
        existing_today.usdt_dominance = usdt_dom
        existing_today.eth_btc_ratio = eth_btc
        existing_today.sol_btc_ratio = sol_btc
        existing_today.bnb_btc_ratio = bnb_btc
        existing_today.eth_btc_change_7d = eth_change
        existing_today.sol_btc_change_7d = sol_change
        existing_today.bnb_btc_change_7d = bnb_change
        existing_today.market_environment = market_env
        existing_today.ethereum_score = eth_score
        existing_today.solana_score = sol_score
        existing_today.bnb_score = bnb_score
        existing_today.details = details_json
        db.commit()
        suggestion = existing_today
    else:
        # Create new record
        suggestion = ChainSuggestion(
            recommended_chain=recommended,
            btc_dominance=btc_dom,
            usdt_dominance=usdt_dom,
            eth_btc_ratio=eth_btc,
            sol_btc_ratio=sol_btc,
            bnb_btc_ratio=bnb_btc,
            eth_btc_change_7d=eth_change,
            sol_btc_change_7d=sol_change,
            bnb_btc_change_7d=bnb_change,
            market_environment=market_env,
            ethereum_score=eth_score,
            solana_score=sol_score,
            bnb_score=bnb_score,
            details=details_json
        )
        db.add(suggestion)
        db.commit()
        db.refresh(suggestion)
        
    return {
        "id": suggestion.id,
        "timestamp": suggestion.timestamp.isoformat(),
        "recommended_chain": suggestion.recommended_chain,
        "btc_dominance": suggestion.btc_dominance,
        "usdt_dominance": suggestion.usdt_dominance,
        "eth_btc_ratio": suggestion.eth_btc_ratio,
        "sol_btc_ratio": suggestion.sol_btc_ratio,
        "bnb_btc_ratio": suggestion.bnb_btc_ratio,
        "eth_btc_change_7d": suggestion.eth_btc_change_7d,
        "sol_btc_change_7d": suggestion.sol_btc_change_7d,
        "bnb_btc_change_7d": suggestion.bnb_btc_change_7d,
        "market_environment": suggestion.market_environment,
        "ethereum_score": suggestion.ethereum_score,
        "solana_score": suggestion.solana_score,
        "bnb_score": suggestion.bnb_score,
        "details": suggestion.details
    }

def get_suggestion_history(db: Session, limit: int = 30):
    """
    Get the historical suggestions list.
    """
    return db.query(ChainSuggestion).order_by(desc(ChainSuggestion.timestamp)).limit(limit).all()
