import math
import requests
from .orca_pools import get_orca_pool_stats, calculate_orca_swap
from .jupiter_aggregator import get_jupiter_quote

# ── Token addresses (Solana) ──
SOL  = "So11111111111111111111111111111111111111112"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"

RAYDIUM_API = "https://api.raydium.io/v2/main/pools"

MOCK_RAYDIUM_POOLS = {
    "SOL/USDC": {"price": 145.50, "tvl": 12500000, "volume_24h": 8500000, "fee": 0.0025},
    "SOL/USDT": {"price": 145.45, "tvl": 8000000,  "volume_24h": 4200000, "fee": 0.0025},
    "USDT/USDC": {"price": 1.0001, "tvl": 5500000,  "volume_24h": 3100000, "fee": 0.0005},
}

# ── CLMM Tick Math (pure functions) ──

def tick_to_price(tick: int) -> float:
    return math.pow(1.0001, tick)

def price_to_tick(price: float) -> int:
    return int(math.floor(math.log(price) / math.log(1.0001)))

def price_to_sqrt_price_q64(price: float) -> int:
    return int(math.isqrt(int(price * (1 << 128))) if price > 0 else 0)

def liquidity_for_amounts(amount_base: float, amount_quote: float,
                           tick_lower: int, tick_upper: int,
                           current_tick: int) -> float:
    sqrt_cur = math.sqrt(tick_to_price(current_tick))
    sqrt_lo  = math.sqrt(tick_to_price(tick_lower))
    sqrt_hi  = math.sqrt(tick_to_price(tick_upper))

    if current_tick < tick_lower:
        return amount_base / ((1.0 / sqrt_lo) - (1.0 / sqrt_hi))
    elif current_tick > tick_upper:
        return amount_quote / (sqrt_hi - sqrt_lo)
    else:
        liq_from_base  = amount_base  / ((1.0 / sqrt_cur) - (1.0 / sqrt_hi))
        liq_from_quote = amount_quote / (sqrt_cur - sqrt_lo)
        return min(liq_from_base, liq_from_quote) if liq_from_base > 0 and liq_from_quote > 0 else max(liq_from_base, liq_from_quote)

# ── API fetch ──

def fetch_raydium_pools():
    try:
        res = requests.get(RAYDIUM_API, timeout=4)
        if res.status_code == 200:
            return res.json(), True
    except Exception as e:
        print(f"[raydium] API error: {e}")
    return {}, False

def get_raydium_pool_stats(pair_name: str) -> dict:
    pair_name = pair_name.upper().replace("-", "/")
    data, connected = fetch_raydium_pools()
    if connected and isinstance(data, list):
        for pool in data:
            key = f"{pool.get('base', '').upper()}/{pool.get('quote', '').upper()}"
            if key == pair_name:
                return {
                    "price":     float(pool.get("price", 0) or 0),
                    "tvl":       float(pool.get("tvl", 0) or 0),
                    "volume_24h": float(pool.get("volume", 0) or 0),
                    "fee":       float(pool.get("fee", 0) or 0.0025),
                    "connected": True,
                }
    fb = MOCK_RAYDIUM_POOLS.get(pair_name, {"price": 1.0, "tvl": 1000000, "volume_24h": 500000, "fee": 0.0025})
    return {**fb, "connected": False}

# ── Score functions (pure) ──

def score_fee_tier(fee_bps: float) -> float:
    return max(0.0, 25.0 * (1.0 - fee_bps / 100.0))

def score_volume(volume_24h: float, max_volume: float) -> float:
    return 30.0 * (volume_24h / max_volume) if max_volume > 0 else 0.0

def score_tvl(tvl: float, max_tvl: float) -> float:
    return 20.0 * (tvl / max_tvl) if max_tvl > 0 else 0.0

def score_price_impact(amount_usd: float, liquidity_depth: float) -> float:
    impact = amount_usd / (liquidity_depth * 0.1 + amount_usd) if liquidity_depth > 0 else 1.0
    return 15.0 * max(0.0, 1.0 - impact)

def score_il_range(tick_lower: int, tick_upper: int, current_tick: int) -> float:
    p_lo = tick_to_price(tick_lower)
    p_hi = tick_to_price(tick_upper)
    p_cur = tick_to_price(current_tick)
    range_bps = ((p_hi - p_lo) / p_cur) * 10000 if p_cur > 0 else 0
    return min(10.0, range_bps / 100.0 * 10.0)

def calculate_pool_score(pair: str, platform: str, amount_usd: float,
                          tick_lower: int, tick_upper: int, current_tick: int) -> dict:
    if platform == "raydium":
        stats = get_raydium_pool_stats(pair)
        liquidity = stats.get("tvl", 1000000)
        volume = stats.get("volume_24h", 500000)
        fee = stats.get("fee", 0.0025)
    else:
        stats = get_orca_pool_stats(pair)
        liquidity = stats.get("liquidity", 1000000)
        volume = 0
        fee = stats.get("fee", 0.003)

    max_vol_pool = 12000000
    max_tvl_pool = 15000000

    s_fee    = score_fee_tier(fee * 10000)
    s_vol    = score_volume(volume, max_vol_pool)
    s_tvl    = score_tvl(liquidity, max_tvl_pool)
    s_impact = score_price_impact(amount_usd, liquidity)
    s_il     = score_il_range(tick_lower, tick_upper, current_tick)

    total = round(s_fee + s_vol + s_tvl + s_impact + s_il, 2)

    return {
        "platform": platform,
        "pair": pair,
        "total_score": total,
        "fee_score": round(s_fee, 2),
        "volume_score": round(s_vol, 2),
        "tvl_score": round(s_tvl, 2),
        "impact_score": round(s_impact, 2),
        "il_score": round(s_il, 2),
        "fee_pct": fee * 100,
        "tvl_usd": liquidity,
        "volume_24h_usd": volume,
    }

# ── Comparator ──

def compare_platforms(pair: str, amount_usd: float,
                       tick_lower: int = -50000, tick_upper: int = 50000,
                       current_tick: int = 0) -> dict:
    raydium = calculate_pool_score(pair, "raydium", amount_usd, tick_lower, tick_upper, current_tick)
    orca    = calculate_pool_score(pair, "orca",    amount_usd, tick_lower, tick_upper, current_tick)

    diff = raydium["total_score"] - orca["total_score"]

    if diff > 5:
        best_platform = "Raydium"
        best_score = raydium
    elif diff < -5:
        best_platform = "Orca"
        best_score = orca
    else:
        best_platform = "Raydium" if raydium["tvl_usd"] >= orca["tvl_usd"] else "Orca"
        best_score = raydium if best_platform == "Raydium" else orca

    # Determine buy currency
    base, quote = pair.split("/")
    sol_usdc = get_jupiter_quote(SOL, USDC, amount_usd * 0.5)
    usdc_sol = get_jupiter_quote(USDC, SOL, amount_usd * 0.5)

    if base == "SOL" and quote == "USDC":
        if usdc_sol["price_impact"] < 0.01:
            buy_currency = "USDC"
            buy_reason = "Swap USDC → SOL con bajo impacto de precio"
        elif sol_usdc["price_impact"] < 0.01:
            buy_currency = "SOL"
            buy_reason = "Ya tienes SOL, evitas costo de swap"
        else:
            buy_currency = "USDC"
            buy_reason = "USDC como estable para entrar al pool"
    elif base == "SOL" and quote == "USDT":
        buy_currency = "USDT"
        buy_reason = "Entrar con USDT al pool SOL/USDT"
    elif base == "USDT" and quote == "USDC":
        buy_currency = "USDC"
        buy_reason = "USDC tiene mayor liquidez en todos los pools"
    else:
        buy_currency = quote
        buy_reason = f"Entrar con {quote} (quote del pool)"

    # Take-profit currency
    sol_usdc_tp = get_jupiter_quote(SOL, USDC, amount_usd * 0.3)
    sol_usdt_tp = get_jupiter_quote(SOL, USDT, amount_usd * 0.3)

    if sol_usdc_tp["price_impact"] < 0.03:
        take_profit_currency = "USDC"
        take_profit_reason = "USDC estable, alta liquidez SOL→USDC"
    elif sol_usdt_tp["price_impact"] < 0.03:
        take_profit_currency = "USDT"
        take_profit_reason = "USDT alternativa con bajo impacto"
    else:
        take_profit_currency = "USDC"
        take_profit_reason = "USDC como stablecoin de referencia"

    return {
        "pair": pair,
        "amount_usd": amount_usd,
        "best_platform": best_platform,
        "buy_currency": {
            "currency": buy_currency,
            "reason": buy_reason,
        },
        "take_profit_currency": {
            "currency": take_profit_currency,
            "reason": take_profit_reason,
        },
        "platforms": {
            "raydium": raydium,
            "orca": orca,
        },
    }
