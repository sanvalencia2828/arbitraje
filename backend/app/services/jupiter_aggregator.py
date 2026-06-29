import requests

JUPITER_QUOTE_URL = "https://quote-api.jup.ag/v6/quote"

# Standard Solana tokens
SOL = "So11111111111111111111111111111111111111112"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"

TOKEN_DECIMALS = {
    SOL: 9,
    USDC: 6,
    USDT: 6
}

MOCK_PRICES = {
    f"{SOL}-{USDC}": 145.60,
    f"{USDC}-{SOL}": 1.0 / 145.60,
    f"{USDT}-{USDC}": 0.9998,
    f"{USDC}-{USDT}": 1.0002,
    f"{SOL}-{USDT}": 145.55,
    f"{USDT}-{SOL}": 1.0 / 145.55
}

def get_jupiter_quote(input_mint: str, output_mint: str, amount_float: float, slippage_bps: int = 50):
    """
    Calls Jupiter Aggregator quote API.
    Converts amount_float to standard raw units based on token decimals.
    Falls back to high-fidelity mock if network/API fails.
    """
    dec_in = TOKEN_DECIMALS.get(input_mint, 6)
    dec_out = TOKEN_DECIMALS.get(output_mint, 6)
    
    raw_amount = int(amount_float * (10 ** dec_in))
    
    url = f"{JUPITER_QUOTE_URL}?inputMint={input_mint}&outputMint={output_mint}&amount={raw_amount}&slippageBps={slippage_bps}"
    
    try:
        response = requests.get(url, timeout=3)
        if response.status_code == 200:
            data = response.json()
            out_amount_raw = int(data.get("outAmount", 0))
            out_amount = out_amount_raw / (10 ** dec_out)
            
            price_impact_pct = float(data.get("priceImpactPct", "0.0")) / 100.0
            
            effective_price = out_amount / amount_float if amount_float > 0 else 0
            
            return {
                "connected": True,
                "source": "jupiter",
                "amount_in": amount_float,
                "amount_out": out_amount,
                "effective_price": effective_price,
                "price_impact": price_impact_pct,
                "fee_paid": amount_float * 0.001, # Estimated fee
                "route_plan": data.get("routePlan", [])
            }
    except Exception as e:
        print(f"Error fetching Jupiter quote: {e}. Using mock fallback.")
        
    # Mock fallback
    key = f"{input_mint}-{output_mint}"
    spot_price = MOCK_PRICES.get(key, 1.0)
    
    # Simple price impact model: 0.05% for small amounts, rises with size
    price_impact = amount_float / (5000000.0 + amount_float)
    amount_out_expected = amount_float * spot_price
    amount_out = amount_out_expected * (1.0 - price_impact - 0.001) # 0.1% fee
    
    return {
        "connected": False,
        "source": "jupiter",
        "amount_in": amount_float,
        "amount_out": amount_out,
        "effective_price": amount_out / amount_float if amount_float > 0 else spot_price,
        "price_impact": price_impact,
        "fee_paid": amount_float * 0.001,
        "route_plan": [{"swapInfo": {"label": "Jupiter Mock Route"}}]
    }
