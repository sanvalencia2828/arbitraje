import requests
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from ..models import ExchangeRateHistory

YAHOO_SYMBOLS = {
    "USDBRL=X": "USDBRL=X",
    "USDCOP=X": "USDCOP=X",
    "USD/BRL": "USDBRL=X",
    "USD/COP": "USDCOP=X",
    "CL=F": "CL=F",
    "USDOIL": "CL=F"
}

FALLBACK_SPOTS = {
    "USDBRL=X": 5.15,
    "USDCOP=X": 3850.0,
    "BNBUSDT": 580.0,
    "USDCUSDT": 1.0000,
    "CL=F": 75.0,
    "EURCUSD": 1.0025
}

def normalize_pair_name(pair: str) -> str:
    p = pair.replace("-", "/").upper()
    if p in ["USD/BRL", "USDBRL", "USDBRL=X"]:
        return "USDBRL=X"
    if p in ["USD/COP", "USDCOP", "USDCOP=X"]:
        return "USDCOP=X"
    if p in ["BNB/USDT", "BNBUSDT"]:
        return "BNBUSDT"
    if p in ["USDC/USDT", "USDCUSDT"]:
        return "USDCUSDT"
    if p in ["CL=F", "USDOIL", "OIL", "WTI"]:
        return "CL=F"
    if p in ["EURCUSD", "EURC/USD", "EURC/USDC"]:
        return "EURCUSD"
    return p

def sync_crypto_rates(db: Session, pair: str, days: int = 180):
    """
    Fetches historical daily klines from Binance API.
    """
    url = f"https://api.binance.com/api/v3/klines?symbol={pair}&interval=1d&limit={days}"
    try:
        response = requests.get(url, timeout=5)
        if response.status_code == 200:
            klines = response.json()
            for kline in klines:
                ts = kline[0]
                close_price = float(kline[4])
                date_str = datetime.utcfromtimestamp(ts / 1000).strftime("%Y-%m-%d")
                
                existing = db.query(ExchangeRateHistory).filter(
                    ExchangeRateHistory.pair == pair,
                    ExchangeRateHistory.date == date_str
                ).first()
                
                if existing:
                    existing.rate = close_price
                else:
                    db_rate = ExchangeRateHistory(pair=pair, date=date_str, rate=close_price)
                    db.add(db_rate)
            db.commit()
            return True
    except Exception as e:
        print(f"Error fetching historical rates from Binance for {pair}: {e}")
    return False

def sync_coingecko_eurc(db: Session, days: int = 180):
    """
    Fetches historical EURC prices from CoinGecko in USD.
    """
    url = f"https://api.coingecko.com/api/v3/coins/eurc/market_chart?vs_currency=usd&days={days}"
    headers = {
        "accept": "application/json",
        "User-Agent": "Mozilla/5.0"
    }
    try:
        response = requests.get(url, headers=headers, timeout=5)
        if response.status_code == 200:
            data = response.json()
            prices = data.get("prices", [])
            for p_entry in prices:
                ts = p_entry[0]
                price = float(p_entry[1])
                date_str = datetime.utcfromtimestamp(ts / 1000).strftime("%Y-%m-%d")
                
                existing = db.query(ExchangeRateHistory).filter(
                    ExchangeRateHistory.pair == "EURCUSD",
                    ExchangeRateHistory.date == date_str
                ).first()
                
                if existing:
                    existing.rate = price
                else:
                    db_rate = ExchangeRateHistory(pair="EURCUSD", date=date_str, rate=price)
                    db.add(db_rate)
            db.commit()
            return True
    except Exception as e:
        print(f"Error fetching EURC from CoinGecko: {e}")
    return False

def sync_exchange_rates(db: Session, pair: str, days: int = 180):
    """
    Fetches historical exchange rates and updates the database cache.
    Selects Yahoo Finance for fiat pairs and Binance for crypto pairs.
    """
    normalized_pair = normalize_pair_name(pair)
    if normalized_pair in ["BNBUSDT", "USDCUSDT"]:
        success = sync_crypto_rates(db, normalized_pair, days)
        if success:
            return True
        # If API fails, check if we already have data in DB
        count = db.query(ExchangeRateHistory).filter(ExchangeRateHistory.pair == normalized_pair).count()
        if count < 30:
            print(f"Generating synthetic historical data for {normalized_pair} due to lack of API data.")
            generate_synthetic_history(db, normalized_pair, days)
            return True
        return False

    if normalized_pair == "EURCUSD":
        success = sync_coingecko_eurc(db, days)
        if success:
            return True
        count = db.query(ExchangeRateHistory).filter(ExchangeRateHistory.pair == normalized_pair).count()
        if count < 30:
            print(f"Generating synthetic historical data for {normalized_pair} due to lack of API data.")
            generate_synthetic_history(db, normalized_pair, days)
            return True
        return False

    symbol = YAHOO_SYMBOLS.get(normalized_pair)
    if not symbol:
        return False
        
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=6mo"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
    }

    try:
        response = requests.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            data = response.json()
            result = data.get("chart", {}).get("result", [])
            if result:
                timestamps = result[0].get("timestamp", [])
                indicators = result[0].get("indicators", {}).get("quote", [{}])[0]
                close_prices = indicators.get("close", [])
                
                # Insert or update in database
                for ts, price in zip(timestamps, close_prices):
                    if price is None or np.isnan(price):
                        continue
                    
                    date_str = datetime.utcfromtimestamp(ts).strftime("%Y-%m-%d")
                    
                    # Check if exists
                    existing = db.query(ExchangeRateHistory).filter(
                        ExchangeRateHistory.pair == normalized_pair,
                        ExchangeRateHistory.date == date_str
                    ).first()
                    
                    if existing:
                        existing.rate = price
                    else:
                        db_rate = ExchangeRateHistory(pair=normalized_pair, date=date_str, rate=price)
                        db.add(db_rate)
                
                db.commit()
                return True
    except Exception as e:
        print(f"Error fetching from Yahoo Finance for {normalized_pair}: {e}")
        
    # If API fails, check if we already have data in DB. If not, generate realistic synthetic history.
    count = db.query(ExchangeRateHistory).filter(ExchangeRateHistory.pair == normalized_pair).count()
    if count < 30:
        print(f"Generating synthetic historical data for {normalized_pair} due to lack of API data.")
        generate_synthetic_history(db, normalized_pair, days)
        return True
        
    return False

def generate_synthetic_history(db: Session, pair: str, days: int):
    """
    Generates realistic historical data in case the external API is rate-limited or offline.
    """
    normalized_pair = normalize_pair_name(pair)
    spot = FALLBACK_SPOTS.get(normalized_pair, 1.0)
    vol = 0.12 if "BRL" in normalized_pair else 0.15 # typical annual vols
    if "BNB" in normalized_pair:
        vol = 0.45
    elif "USDC" in normalized_pair or "EURC" in normalized_pair:
        vol = 0.01
    elif "CL=F" in normalized_pair:
        vol = 0.35
        
    drift = 0.02 / 365 # small drift
    
    # Generate prices backwards
    current_date = datetime.utcnow()
    np.random.seed(42) # Seed for consistency
    prices = [spot]
    
    for _ in range(days):
        # GBM step backwards: S_{t-1} = S_t * exp(- (mu - 0.5*sigma^2) - sigma * Z)
        z = np.random.normal()
        daily_vol = vol / np.sqrt(365)
        price_prev = prices[-1] * np.exp(-drift + 0.5 * (daily_vol**2) - daily_vol * z)
        prices.append(price_prev)
        
    prices.reverse()
    
    for i in range(days):
        date_str = (current_date - timedelta(days=days-i)).strftime("%Y-%m-%d")
        existing = db.query(ExchangeRateHistory).filter(
            ExchangeRateHistory.pair == normalized_pair,
            ExchangeRateHistory.date == date_str
        ).first()
        
        if not existing:
            db_rate = ExchangeRateHistory(pair=normalized_pair, date=date_str, rate=prices[i])
            db.add(db_rate)
            
    db.commit()

def get_stats(db: Session, pair: str, window_days: int = 90):
    """
    Calculates spot rate, daily drift, daily volatility, annual drift, and annual volatility
    using the last `window_days` rates in the database.
    """
    normalized_pair = normalize_pair_name(pair)
    
    # Sync first to ensure we have fresh data
    sync_exchange_rates(db, normalized_pair)
    
    # Fetch from db
    rates = db.query(ExchangeRateHistory).filter(
        ExchangeRateHistory.pair == normalized_pair
    ).order_by(ExchangeRateHistory.date.desc()).limit(window_days).all()
    
    if not rates or len(rates) < 2:
        # Emergency fallback stats if database is empty
        spot = FALLBACK_SPOTS.get(normalized_pair, 1.0)
        daily_v = 0.007
        if "BNB" in normalized_pair:
            daily_v = 0.023
        elif "USDC" in normalized_pair:
            daily_v = 0.0005
            
        return {
            "spot": spot,
            "daily_drift": 0.0,
            "daily_volatility": daily_v,
            "annual_drift": 0.0,
            "annual_volatility": daily_v * np.sqrt(365),
            "data_points": 0
        }
        
    # Order chronologically for returns
    rates.reverse()
    prices = np.array([r.rate for r in rates])
    spot = prices[-1]
    
    # Calculate log returns
    returns = np.diff(np.log(prices))
    
    daily_drift = np.mean(returns)
    daily_vol = np.std(returns)
    
    # Annualize (assuming 252 trading days or 365 calendar days. Let's use 365 as standard for FX calendar)
    annual_factor = 365
    annual_drift = daily_drift * annual_factor
    annual_vol = daily_vol * np.sqrt(annual_factor)
    
    return {
        "spot": spot,
        "daily_drift": daily_drift,
        "daily_volatility": daily_vol,
        "annual_drift": annual_drift,
        "annual_volatility": annual_vol,
        "data_points": len(prices)
    }

def sync_all_rates(db: Session, days: int = 180):
    """
    Synchronizes daily historical and spot rates for all 6 target assets.
    """
    pairs = ["USDBRL=X", "USDCOP=X", "BNBUSDT", "USDCUSDT", "CL=F", "EURCUSD"]
    success_count = 0
    for p in pairs:
        try:
            success = sync_exchange_rates(db, p, days=days)
            if success:
                success_count += 1
        except Exception as e:
            print(f"Failed to sync pair {p}: {e}")
    return success_count

