"""
API Router: System Health & Resilience Status

Endpoints for monitoring circuit breakers, cache status, and external service connectivity.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import Dict, Any
from ..database import get_db
from ..services.data_fetchers import (
    get_all_breaker_status,
    get_cache_stats,
    reset_all_breakers,
    get_price_with_fallback,
    get_fx_rate_with_fallback
)

router = APIRouter(tags=["system", "health"])


@router.get("/health")
def health_check():
    """
    Basic health check endpoint.
    
    Returns:
        Service status
    """
    return {
        "status": "online",
        "service": "EURC/USDC Arbitrage & FX Monte Carlo Engine",
        "version": "1.0.0"
    }


@router.get("/health/circuit-breakers")
def circuit_breaker_status():
    """
    Get status of all circuit breakers.
    
    Returns:
        Dict with each service's circuit breaker state (CLOSED/OPEN/HALF_OPEN)
    """
    return {
        "circuit_breakers": get_all_breaker_status(),
        "description": "CLOSED=healthy, HALF_OPEN=testing recovery, OPEN=service unavailable"
    }


@router.get("/health/caches")
def cache_status():
    """
    Get cache statistics for all data sources.
    
    Returns:
        Cache hit/miss stats and TTL configuration
    """
    return {
        "caches": get_cache_stats()
    }


@router.post("/health/reset-breakers")
def reset_breakers():
    """
    Manually reset all circuit breakers (admin endpoint).
    
    Returns:
        Confirmation message
    """
    reset_all_breakers()
    return {
        "status": "success",
        "message": "All circuit breakers have been manually reset"
    }


@router.get("/health/test-price-fetch")
def test_price_fetch(symbol: str = "BTCUSDT"):
    """
    Test price fetching with fallback chain.
    
    Args:
        symbol: Trading pair to test (default: BTCUSDT)
        
    Returns:
        Price data with source and age information
    """
    try:
        result = get_price_with_fallback(symbol, force_refresh=True)
        return {
            "status": "success",
            "data": result
        }
    except Exception as e:
        return {
            "status": "error",
            "error": str(e),
            "circuit_breaker_status": get_all_breaker_status()
        }


@router.get("/health/test-fx-fetch")
def test_fx_fetch(symbol: str = "USDBRL=X"):
    """
    Test FX rate fetching from Yahoo Finance.
    
    Args:
        symbol: Yahoo Finance symbol (default: USDBRL=X)
        
    Returns:
        FX rate data with timestamp and historical context
    """
    try:
        result = get_fx_rate_with_fallback(symbol, force_refresh=True)
        return {
            "status": "success",
            "data": {
                "rate": result["rate"],
                "symbol": result["symbol"],
                "timestamp": str(result["timestamp"]),
                "age_seconds": result["age_seconds"],
                "warning": result["warning"],
                "history_samples": len(result["history"])
            }
        }
    except Exception as e:
        return {
            "status": "error",
            "error": str(e),
            "circuit_breaker_status": get_all_breaker_status()
        }


@router.get("/health/full-diagnostics")
def full_diagnostics(db: Session = Depends(get_db)):
    """
    Complete system diagnostics report.
    
    Returns:
        Full health check with all metrics
    """
    return {
        "status": "online",
        "circuit_breakers": get_all_breaker_status(),
        "caches": get_cache_stats(),
        "service": "EURC/USDC Arbitrage & FX Monte Carlo Engine",
        "version": "1.0.0"
    }
