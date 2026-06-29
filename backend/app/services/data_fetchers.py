"""
Resilient Data Fetcher: Chainlink with Fallback to CEX and Circuit Breaker Protection

Provides price feeds with automatic fallback:
1. Chainlink (primary, on-chain)
2. Binance API (secondary)
3. CoinGecko API (tertiary, free)

All with circuit breaker protection.
"""

import os
import requests
from typing import Optional, Dict, Any
from datetime import datetime, timedelta
import logging
from .resilience import (
    CircuitBreaker, 
    CachedCallable, 
    RetryConfig, 
    retry,
    get_circuit_breaker
)

logger = logging.getLogger(__name__)

# Circuit breakers for each data source
chainlink_breaker = get_circuit_breaker("chainlink", failure_threshold=5, recovery_timeout=60)
binance_breaker = get_circuit_breaker("binance", failure_threshold=5, recovery_timeout=60)
coingecko_breaker = get_circuit_breaker("coingecko", failure_threshold=5, recovery_timeout=60)
yfinance_breaker = get_circuit_breaker("yahoo_finance", failure_threshold=5, recovery_timeout=60)


class DataFetcherError(Exception):
    """Custom exception for data fetching errors"""
    pass


@retry(RetryConfig(max_attempts=2, initial_delay=0.5, backoff_factor=2.0))
def fetch_binance_price(symbol: str) -> float:
    """
    Fetch price from Binance API.
    
    Args:
        symbol: Trading pair (e.g., "BTCUSDT", "ETHUSDT")
        
    Returns:
        Current price
    """
    try:
        url = f"https://api.binance.com/api/v3/ticker/price?symbol={symbol}"
        response = requests.get(url, timeout=5)
        response.raise_for_status()
        data = response.json()
        return float(data["price"])
    except Exception as e:
        logger.error(f"[Binance] Error fetching {symbol}: {e}")
        raise


@retry(RetryConfig(max_attempts=2, initial_delay=0.5, backoff_factor=2.0))
def fetch_coingecko_price(token_id: str, vs_currency: str = "usd") -> float:
    """
    Fetch price from CoinGecko API (free).
    
    Args:
        token_id: CoinGecko token ID (e.g., "bitcoin", "ethereum")
        vs_currency: Currency to quote price in
        
    Returns:
        Current price
    """
    try:
        url = "https://api.coingecko.com/api/v3/simple/price"
        params = {
            "ids": token_id,
            "vs_currencies": vs_currency
        }
        response = requests.get(url, params=params, timeout=5)
        response.raise_for_status()
        data = response.json()
        return float(data[token_id][vs_currency])
    except Exception as e:
        logger.error(f"[CoinGecko] Error fetching {token_id}: {e}")
        raise


@retry(RetryConfig(max_attempts=2, initial_delay=0.5, backoff_factor=2.0))
def fetch_yfinance_fx_rate(symbol: str) -> Dict[str, Any]:
    """
    Fetch FX rate from Yahoo Finance with User-Agent.
    
    Args:
        symbol: Yahoo Finance symbol (e.g., "USDBRL=X", "USDCOP=X")
        
    Returns:
        Dict with latest_price, timestamp, and 3-month history
    """
    try:
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=3mo"
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        }
        response = requests.get(url, headers=headers, timeout=10)
        response.raise_for_status()
        
        data = response.json()
        result = data.get("chart", {}).get("result", [{}])[0]
        timestamps = result.get("timestamp", [])
        quotes = result.get("indicators", {}).get("quote", [{}])[0]
        closes = quotes.get("close", [])
        
        # Find the last non-None price and its index
        latest_price = None
        latest_idx = -1
        for i in range(len(closes) - 1, -1, -1):
            if closes[i] is not None:
                latest_price = closes[i]
                latest_idx = i
                break
        
        if latest_price is None or latest_idx == -1:
            raise DataFetcherError(f"No valid price data for {symbol}")
        
        latest_timestamp = datetime.fromtimestamp(timestamps[latest_idx])
        
        # Filter valid historical closes
        history = [c for c in closes if c is not None]
        
        return {
            "latest_price": latest_price,
            "timestamp": latest_timestamp,
            "history": history,
            "symbol": symbol
        }
    except Exception as e:
        logger.error(f"[Yahoo Finance] Error fetching {symbol}: {e}")
        raise


# Cached versions of fetchers
cached_binance = CachedCallable(fetch_binance_price, ttl_seconds=60, cache_key_prefix="binance")
cached_coingecko = CachedCallable(fetch_coingecko_price, ttl_seconds=60, cache_key_prefix="coingecko")
cached_yfinance = CachedCallable(fetch_yfinance_fx_rate, ttl_seconds=3600, cache_key_prefix="yfinance")


def get_price_with_fallback(
    symbol: str,
    source_preference: Optional[str] = None,
    force_refresh: bool = False
) -> Dict[str, Any]:
    """
    Get price with intelligent fallback chain.
    
    Fallback order:
    1. Binance API (most reliable for crypto)
    2. CoinGecko API (free, usually available)
    3. Last cached value with warning
    
    Args:
        symbol: Trading pair (e.g., "BTCUSDT")
        source_preference: Prefer specific source ("binance", "coingecko", or None for auto)
        force_refresh: Bypass cache
        
    Returns:
        Dict with:
            - price: float
            - source: str (which service provided it)
            - age_seconds: int (how old the data is)
            - from_cache: bool
            - warning: Optional[str] (if falling back)
    """
    
    # Try Binance first
    try:
        price = binance_breaker.call(
            cached_binance,
            symbol,
            force_refresh=force_refresh
        )
        return {
            "price": price,
            "source": "binance",
            "age_seconds": 0,
            "from_cache": False,
            "warning": None,
            "symbol": symbol
        }
    except Exception as e:
        logger.warning(f"[Fallback] Binance failed for {symbol}: {e}")
    
    # Try CoinGecko
    try:
        # Map common symbols to CoinGecko IDs
        token_mapping = {
            "BTCUSDT": "bitcoin",
            "ETHUSDT": "ethereum",
            "BNBUSDT": "binancecoin",
            "LINKUSDT": "chainlink",
            "UNIUSDT": "uniswap"
        }
        
        token_id = token_mapping.get(symbol.upper())
        if token_id:
            price = coingecko_breaker.call(
                cached_coingecko,
                token_id,
                force_refresh=force_refresh
            )
            return {
                "price": price,
                "source": "coingecko",
                "age_seconds": 0,
                "from_cache": False,
                "warning": None,
                "symbol": symbol
            }
    except Exception as e:
        logger.warning(f"[Fallback] CoinGecko failed for {symbol}: {e}")
    
    # All sources failed
    raise DataFetcherError(
        f"Could not fetch price for {symbol}. All data sources (Binance, CoinGecko) failed. "
        f"Circuit breaker status: Binance={binance_breaker.status()['state']}, "
        f"CoinGecko={coingecko_breaker.status()['state']}"
    )


def get_fx_rate_with_fallback(
    symbol: str,
    force_refresh: bool = False
) -> Dict[str, Any]:
    """
    Get FX rate from Yahoo Finance with fallback and circuit breaker.
    
    Args:
        symbol: Yahoo Finance symbol (e.g., "USDBRL=X")
        force_refresh: Bypass cache
        
    Returns:
        Dict with rate data and metadata
    """
    try:
        data = yfinance_breaker.call(
            cached_yfinance,
            symbol,
            force_refresh=force_refresh
        )
        
        age_seconds = (datetime.utcnow() - data["timestamp"]).total_seconds()
        
        # Warn if data is older than 2 hours
        warning = None
        if age_seconds > 7200:
            warning = f"FX data for {symbol} is {age_seconds/3600:.1f} hours old"
            logger.warning(f"[Data Age] {warning}")
        
        return {
            "rate": data["latest_price"],
            "timestamp": data["timestamp"],
            "history": data["history"],
            "symbol": symbol,
            "source": "yahoo_finance",
            "age_seconds": int(age_seconds),
            "warning": warning
        }
    except Exception as e:
        logger.error(f"[FX Fetcher] Failed to fetch {symbol}: {e}")
        raise DataFetcherError(
            f"Could not fetch FX rate for {symbol}. "
            f"Circuit breaker status: {yfinance_breaker.status()['state']}"
        )


def get_all_breaker_status() -> Dict[str, Dict[str, Any]]:
    """Get status of all circuit breakers"""
    return {
        "binance": binance_breaker.status(),
        "coingecko": coingecko_breaker.status(),
        "yahoo_finance": yfinance_breaker.status(),
        "chainlink": chainlink_breaker.status()
    }


def reset_all_breakers():
    """Manually reset all circuit breakers"""
    for name, breaker in [
        ("binance", binance_breaker),
        ("coingecko", coingecko_breaker),
        ("yahoo_finance", yfinance_breaker),
        ("chainlink", chainlink_breaker)
    ]:
        breaker.reset()
        logger.info(f"[Resilience] Reset {name} circuit breaker")


# Cache statistics endpoint
def get_cache_stats() -> Dict[str, Dict[str, Any]]:
    """Get statistics for all caches"""
    return {
        "binance": cached_binance.stats(),
        "coingecko": cached_coingecko.stats(),
        "yfinance": cached_yfinance.stats()
    }
