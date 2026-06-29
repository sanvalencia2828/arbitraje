import requests

ORCA_API_URL = "https://api.orca.so/pools"

# Standard Solana tokens
SOL = "So11111111111111111111111111111111111111112"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"

# Mock fallbacks for Solana Orca whirlpools
MOCK_WHIRLPOOLS = {
    "SOL/USDC": {"price": 145.50, "liquidity": 8500000.0, "fee": 0.003},
    "USDT/USDC": {"price": 1.0002, "liquidity": 12000000.0, "fee": 0.0005},
    "SOL/USDT": {"price": 145.45, "liquidity": 6000000.0, "fee": 0.003}
}

def fetch_orca_pools_data():
    """
    Queries the Orca public API for current whirlpool prices and liquidity.
    Returns parsed pools and connection success status.
    """
    try:
        res = requests.get(ORCA_API_URL, timeout=4)
        if res.status_code == 200:
            data = res.json()
            # Orca returns a JSON object where keys are pool names or IDs
            return data, True
    except Exception as e:
        print(f"Error fetching Orca pools: {e}. Using mock fallback.")
    return {}, False

def get_orca_pool_stats(pair_name: str):
    """
    Extracts stats for a specific pair, e.g. SOL/USDC.
    """
    pair_name = pair_name.upper().replace("-", "/")
    
    # Try fetching real data
    data, connected = fetch_orca_pools_data()
    
    if connected:
        try:
            # Map typical Orca API structure
            # Sometimes keys are e.g., 'SOL_USDC' or whirlpool addresses.
            # We look for match in key or name properties
            for key, pool in data.items():
                if pair_name.replace("/", "_") in key or pool.get("name", "").replace("_", "/") == pair_name:
                    price = float(pool.get("price", 0))
                    liq = float(pool.get("liquidity", 1000000))
                    fee = float(pool.get("fee", 0.003))
                    return {"price": price, "liquidity": liq, "fee": fee, "connected": True}
        except Exception:
            pass
            
    # Fallback to local mock data
    fb = MOCK_WHIRLPOOLS.get(pair_name, {"price": 1.0, "liquidity": 1000000.0, "fee": 0.003})
    return {
        "price": fb["price"],
        "liquidity": fb["liquidity"],
        "fee": fb["fee"],
        "connected": False
    }

def calculate_orca_swap(amount_in: float, token_in: str, token_out: str):
    """
    Calculates swap output on Orca Whirlpools (concentrated liquidity).
    """
    # Map token addresses to readable pair name
    name_map = {
        SOL: "SOL",
        USDC: "USDC",
        USDT: "USDT"
    }
    
    symbol_in = name_map.get(token_in, "SOL")
    symbol_out = name_map.get(token_out, "USDC")
    
    # Identify pool pair
    pair_name = f"{symbol_in}/{symbol_out}"
    reverse_pair = f"{symbol_out}/{symbol_in}"
    
    is_reverse = False
    pool_stats = get_orca_pool_stats(pair_name)
    if pool_stats["price"] == 1.0 and pair_name != "USDC/USDT":
        reverse_stats = get_orca_pool_stats(reverse_pair)
        if reverse_stats["price"] != 1.0 or reverse_pair == "USDT/USDC":
            pool_stats = reverse_stats
            is_reverse = True
            
    spot_price = pool_stats["price"]
    liquidity = pool_stats["liquidity"] # USD value of pool
    fee_rate = pool_stats["fee"]
    
    # Calculate swap price considering concentrated liquidity depth slippage model:
    # slippage is modeled as price_impact = amount_in_usd / (liquidity * 0.1) since concentrated liquidity is tighter
    amount_in_with_fee = amount_in * (1.0 - fee_rate)
    
    # Estimate USD value of input
    if symbol_in == "USDC" or symbol_in == "USDT":
        amount_in_usd = amount_in
    else:
        # Input is SOL
        amount_in_usd = amount_in * (spot_price if not is_reverse else 1.0 / spot_price)
        
    price_impact = amount_in_usd / (liquidity * 0.1 + amount_in_usd)
    
    if not is_reverse:
        # e.g., selling SOL buying USDC: output = amount * price * (1 - price_impact)
        # or selling USDT buying USDC: output = amount * price * (1 - price_impact)
        effective_price = spot_price * (1.0 - price_impact)
        amount_out = amount_in_with_fee * effective_price
    else:
        # Selling USDC buying SOL: output = amount / (price * (1 + price_impact))
        effective_price = (1.0 / spot_price) * (1.0 - price_impact)
        amount_out = amount_in_with_fee * effective_price
        
    return {
        "connected": pool_stats["connected"],
        "source": "orca",
        "amount_in": amount_in,
        "amount_out": amount_out,
        "effective_price": amount_out / amount_in if amount_in > 0 else spot_price,
        "price_impact": price_impact,
        "fee_paid": amount_in * fee_rate,
        "liquidity": liquidity
    }
