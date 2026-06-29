"""
Resilience Module: Circuit Breaker, Caching, and Retry Logic for External Services

This module provides production-grade resilience patterns:
- CircuitBreaker: Prevents cascading failures when external services are down
- CachedCallable: Smart caching with TTL for API responses
- RetryConfig: Exponential backoff retry decorator
"""

import time
import functools
from datetime import datetime, timedelta
from enum import Enum
from typing import Any, Callable, Optional, Dict, List
import logging

logger = logging.getLogger(__name__)


class CircuitState(Enum):
    """States for the Circuit Breaker pattern"""
    CLOSED = "closed"  # Normal operation
    OPEN = "open"  # Service down, reject requests
    HALF_OPEN = "half_open"  # Testing if service recovered


class CircuitBreaker:
    """
    Implements the Circuit Breaker pattern to prevent cascading failures.
    
    Usage:
        breaker = CircuitBreaker(failure_threshold=5, recovery_timeout=60)
        result = breaker.call(my_service_function, arg1, arg2)
    """

    def __init__(
        self,
        failure_threshold: int = 5,
        recovery_timeout: int = 60,
        service_name: str = "Unknown"
    ):
        """
        Args:
            failure_threshold: Number of consecutive failures before opening circuit
            recovery_timeout: Seconds to wait before attempting recovery (half-open)
            service_name: Name for logging purposes
        """
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.service_name = service_name
        
        self.state = CircuitState.CLOSED
        self.failure_count = 0
        self.last_failure_time = None
        self.success_count = 0
        
    def call(self, func: Callable, *args, **kwargs) -> Any:
        """
        Executes a function through the circuit breaker.
        
        Returns:
            Function result if successful
            
        Raises:
            Exception: CircuitBreakerOpen if circuit is open, or original exception
        """
        if self.state == CircuitState.OPEN:
            if self._should_attempt_reset():
                self.state = CircuitState.HALF_OPEN
                logger.info(f"[{self.service_name}] Circuit breaker entering HALF_OPEN state")
            else:
                raise Exception(
                    f"[{self.service_name}] Circuit breaker is OPEN. "
                    f"Service unavailable. Retry in {self._time_until_retry()}s"
                )
        
        try:
            result = func(*args, **kwargs)
            self._on_success()
            return result
        except Exception as e:
            self._on_failure()
            raise
    
    def _should_attempt_reset(self) -> bool:
        """Check if enough time has passed to attempt recovery"""
        if not self.last_failure_time:
            return False
        elapsed = time.time() - self.last_failure_time
        return elapsed >= self.recovery_timeout
    
    def _time_until_retry(self) -> int:
        """Calculate seconds until next retry attempt"""
        if not self.last_failure_time:
            return 0
        elapsed = time.time() - self.last_failure_time
        remaining = self.recovery_timeout - elapsed
        return max(0, int(remaining))
    
    def _on_success(self):
        """Handle successful call"""
        if self.state == CircuitState.HALF_OPEN:
            self.success_count += 1
            if self.success_count >= 2:  # 2 successes to fully close
                logger.info(f"[{self.service_name}] Circuit breaker CLOSED (recovered)")
                self.state = CircuitState.CLOSED
                self.failure_count = 0
                self.success_count = 0
        else:
            self.failure_count = 0
    
    def _on_failure(self):
        """Handle failed call"""
        self.failure_count += 1
        self.last_failure_time = time.time()
        
        if self.state == CircuitState.HALF_OPEN:
            logger.warning(f"[{self.service_name}] Recovery attempt failed, reopening circuit")
            self.state = CircuitState.OPEN
            self.success_count = 0
        elif self.failure_count >= self.failure_threshold:
            logger.error(
                f"[{self.service_name}] Failure threshold reached ({self.failure_count}/{self.failure_threshold}). "
                f"Opening circuit breaker."
            )
            self.state = CircuitState.OPEN
    
    def reset(self):
        """Manually reset the circuit breaker"""
        self.state = CircuitState.CLOSED
        self.failure_count = 0
        self.success_count = 0
        self.last_failure_time = None
        logger.info(f"[{self.service_name}] Circuit breaker manually reset")
    
    def status(self) -> Dict[str, Any]:
        """Get current status"""
        return {
            "state": self.state.value,
            "failure_count": self.failure_count,
            "success_count": self.success_count,
            "last_failure": self.last_failure_time,
            "time_until_retry": self._time_until_retry() if self.state == CircuitState.OPEN else 0
        }


class CachedResponse:
    """Wrapper for cached data with TTL"""
    
    def __init__(self, data: Any, ttl_seconds: int):
        self.data = data
        self.created_at = time.time()
        self.ttl_seconds = ttl_seconds
    
    def is_expired(self) -> bool:
        """Check if cache entry has expired"""
        elapsed = time.time() - self.created_at
        return elapsed > self.ttl_seconds
    
    def age_seconds(self) -> float:
        """Get age of cached data in seconds"""
        return time.time() - self.created_at


class CachedCallable:
    """
    Smart caching layer for API calls with TTL.
    
    Usage:
        cached_get_price = CachedCallable(get_price_api, ttl_seconds=60, cache_key_prefix="price")
        price = cached_get_price(symbol="BTC")
    """
    
    def __init__(self, func: Callable, ttl_seconds: int = 60, cache_key_prefix: str = ""):
        """
        Args:
            func: Function to cache results for
            ttl_seconds: Cache time-to-live in seconds
            cache_key_prefix: Prefix for cache keys (useful for debugging)
        """
        self.func = func
        self.ttl_seconds = ttl_seconds
        self.cache_key_prefix = cache_key_prefix
        self.cache: Dict[str, CachedResponse] = {}
    
    def __call__(self, *args, force_refresh: bool = False, **kwargs) -> Any:
        """
        Execute function with caching.
        
        Args:
            force_refresh: If True, bypass cache and fetch fresh data
            
        Returns:
            Cached or fresh function result
        """
        cache_key = self._make_cache_key(args, kwargs)
        
        # Check cache
        if not force_refresh and cache_key in self.cache:
            cached = self.cache[cache_key]
            if not cached.is_expired():
                logger.debug(f"[Cache] HIT: {cache_key} (age: {cached.age_seconds():.1f}s)")
                return cached.data
            else:
                logger.debug(f"[Cache] EXPIRED: {cache_key}")
                del self.cache[cache_key]
        
        # Cache miss or force refresh - call function
        logger.debug(f"[Cache] MISS/FETCH: {cache_key}")
        result = self.func(*args, **kwargs)
        
        # Store in cache
        self.cache[cache_key] = CachedResponse(result, self.ttl_seconds)
        return result
    
    def _make_cache_key(self, args: tuple, kwargs: dict) -> str:
        """Generate unique cache key from arguments"""
        # Simple string representation; for complex objects, override this
        key_parts = [self.cache_key_prefix]
        key_parts.extend(str(arg) for arg in args)
        key_parts.extend(f"{k}={v}" for k, v in sorted(kwargs.items()))
        return "|".join(key_parts)
    
    def invalidate(self, *args, **kwargs):
        """Manually invalidate a specific cache entry"""
        cache_key = self._make_cache_key(args, kwargs)
        if cache_key in self.cache:
            del self.cache[cache_key]
            logger.debug(f"[Cache] INVALIDATED: {cache_key}")
    
    def clear(self):
        """Clear entire cache"""
        self.cache.clear()
        logger.info(f"[Cache] Cleared all entries (prefix: {self.cache_key_prefix})")
    
    def stats(self) -> Dict[str, Any]:
        """Get cache statistics"""
        total = len(self.cache)
        expired = sum(1 for c in self.cache.values() if c.is_expired())
        valid = total - expired
        return {
            "total_entries": total,
            "valid_entries": valid,
            "expired_entries": expired,
            "ttl_seconds": self.ttl_seconds,
            "prefix": self.cache_key_prefix
        }


class RetryConfig:
    """Configuration for retry attempts with exponential backoff"""
    
    def __init__(
        self,
        max_attempts: int = 3,
        initial_delay: float = 1.0,
        backoff_factor: float = 2.0,
        max_delay: float = 60.0,
        exceptions: tuple = (Exception,)
    ):
        """
        Args:
            max_attempts: Maximum number of retry attempts
            initial_delay: Initial delay between retries (seconds)
            backoff_factor: Multiplier for exponential backoff
            max_delay: Maximum delay between retries (seconds)
            exceptions: Tuple of exceptions to catch and retry on
        """
        self.max_attempts = max_attempts
        self.initial_delay = initial_delay
        self.backoff_factor = backoff_factor
        self.max_delay = max_delay
        self.exceptions = exceptions


def retry(config: Optional[RetryConfig] = None):
    """
    Decorator for automatic retry with exponential backoff.
    
    Usage:
        @retry(RetryConfig(max_attempts=3, initial_delay=1.0, backoff_factor=2.0))
        def call_external_api():
            ...
    """
    if config is None:
        config = RetryConfig()
    
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            last_exception = None
            
            for attempt in range(1, config.max_attempts + 1):
                try:
                    logger.debug(f"[Retry] Attempt {attempt}/{config.max_attempts} for {func.__name__}")
                    return func(*args, **kwargs)
                except config.exceptions as e:
                    last_exception = e
                    
                    if attempt == config.max_attempts:
                        logger.error(
                            f"[Retry] All {config.max_attempts} attempts failed for {func.__name__}: {e}"
                        )
                        raise
                    
                    # Calculate exponential backoff
                    delay = min(
                        config.initial_delay * (config.backoff_factor ** (attempt - 1)),
                        config.max_delay
                    )
                    
                    logger.warning(
                        f"[Retry] Attempt {attempt} failed ({type(e).__name__}). "
                        f"Retrying in {delay:.2f}s... ({config.max_attempts - attempt} attempts remaining)"
                    )
                    time.sleep(delay)
            
            # Fallback (should not reach here)
            if last_exception:
                raise last_exception
        
        return wrapper
    
    return decorator


# Global circuit breakers for common external services
circuit_breakers: Dict[str, CircuitBreaker] = {}


def get_circuit_breaker(service_name: str, **kwargs) -> CircuitBreaker:
    """
    Get or create a circuit breaker for a service.
    
    Usage:
        breaker = get_circuit_breaker("chainlink", failure_threshold=5)
        price = breaker.call(fetch_chainlink_price, symbol)
    """
    if service_name not in circuit_breakers:
        circuit_breakers[service_name] = CircuitBreaker(
            service_name=service_name,
            **kwargs
        )
    return circuit_breakers[service_name]


def list_circuit_breaker_status() -> Dict[str, Dict[str, Any]]:
    """Get status of all active circuit breakers"""
    return {name: breaker.status() for name, breaker in circuit_breakers.items()}
