import requests
import datetime
import math
from sqlalchemy.orm import Session
from .uniswap import get_uniswap_pool_data, calculate_effective_price
from .pancake_swap import calculate_pancake_swap, WBNB, USDT as BSC_USDT, USDC as BSC_USDC
from .orca_pools import calculate_orca_swap, SOL, USDC as SOL_USDC, USDT as SOL_USDT
from .jupiter_aggregator import get_jupiter_quote
from ..models import TriangularOpportunity

BINANCE_API_URL = "https://api.binance.com/api/v3"

# Fallback values for resilience if Binance API is rate-limited or offline
FALLBACK_TICKERS = {
    "USDCUSDT": {"price": 1.0000, "bid": 0.9998, "ask": 1.0002},
    "BNBUSDT": {"price": 580.00, "bid": 579.50, "ask": 580.50},
    "BNBUSDC": {"price": 580.00, "bid": 579.50, "ask": 580.50},
    "EURCUSDT": {"price": 1.0800, "bid": 1.0792, "ask": 1.0808},
}

def fetch_binance_market_data(symbol: str):
    """
    Fetches real-time price and orderbook depth from Binance API.
    """
    symbol = symbol.upper()
    try:
        price_res = requests.get(f"{BINANCE_API_URL}/ticker/price?symbol={symbol}", timeout=3)
        depth_res = requests.get(f"{BINANCE_API_URL}/depth?symbol={symbol}&limit=5", timeout=3)
        
        if price_res.status_code == 200 and depth_res.status_code == 200:
            price_data = price_res.json()
            depth_data = depth_res.json()
            
            price = float(price_data.get("price", 0))
            bids = depth_data.get("bids", [])
            asks = depth_data.get("asks", [])
            
            bid = float(bids[0][0]) if bids else price * 0.9999
            ask = float(asks[0][0]) if asks else price * 1.0001
            
            formatted_bids = [[float(b[0]), float(b[1])] for b in bids]
            formatted_asks = [[float(a[0]), float(a[1])] for a in asks]
            
            return {
                "connected": True,
                "price": price,
                "bid": bid,
                "ask": ask,
                "bids": formatted_bids,
                "asks": formatted_asks
            }
    except Exception as e:
        print(f"Error connecting to Binance for symbol {symbol}: {e}")
        
    fb = FALLBACK_TICKERS.get(symbol, {"price": 1.0, "bid": 0.999, "ask": 1.001})
    mock_bids = [[fb["bid"], 1000.0], [fb["bid"] * 0.999, 2000.0]]
    mock_asks = [[fb["ask"], 1000.0], [fb["ask"] * 1.001, 2000.0]]
    return {
        "connected": False,
        "price": fb["price"],
        "bid": fb["bid"],
        "ask": fb["ask"],
        "bids": mock_bids,
        "asks": mock_asks
    }

def estimate_binance_swap(amount_in: float, direction: str, market_data: dict, fee_rate: float = 0.001):
    """
    Simulates a swap on Binance order book.
    """
    bids = market_data.get("bids", [])
    asks = market_data.get("asks", [])
    spot_price = market_data.get("price", 0)
    
    amount_remaining = amount_in * (1.0 - fee_rate)
    amount_out = 0.0
    
    if direction == "buy_base":
        for ask_price, ask_qty in asks:
            ask_val = ask_price * ask_qty
            if amount_remaining <= ask_val:
                qty_bought = amount_remaining / ask_price
                amount_out += qty_bought
                amount_remaining = 0.0
                break
            else:
                amount_out += ask_qty
                amount_remaining -= ask_val
        if amount_remaining > 0:
            last_ask = asks[-1][0] if asks else spot_price * 1.001
            qty_bought = amount_remaining / last_ask
            amount_out += qty_bought
            
        effective_price = amount_in / amount_out if amount_out > 0 else spot_price
        price_impact = max(0.0, (effective_price - spot_price) / spot_price)
        
    else: # sell_base
        for bid_price, bid_qty in bids:
            if amount_remaining <= bid_qty:
                quote_rec = amount_remaining * bid_price
                amount_out += quote_rec
                amount_remaining = 0.0
                break
            else:
                amount_out += bid_qty * bid_price
                amount_remaining -= bid_qty
        if amount_remaining > 0:
            last_bid = bids[-1][0] if bids else spot_price * 0.999
            quote_rec = amount_remaining * last_bid
            amount_out += quote_rec
            
        effective_price = amount_out / amount_in if amount_in > 0 else spot_price
        price_impact = max(0.0, (spot_price - effective_price) / spot_price)
        
    return {
        "amount_in": amount_in,
        "amount_out": amount_out,
        "effective_price": effective_price,
        "price_impact": price_impact,
        "fee_paid": amount_in * fee_rate
    }

class TriangularArbitrage:
    def __init__(self, db: Session, rpc_url: str = None, pool_address: str = None, bridge_fee_pct: float = 0.001):
        self.db = db
        self.rpc_url = rpc_url
        self.pool_address = pool_address
        self.bridge_fee_pct = bridge_fee_pct # Default 0.1% cross-chain bridge fee

    def find_opportunities(self, reference_amount_usd: float = 1000.0, threshold_pct: float = 0.3, dex_filter: str = "all"):
        """
        Scans unified token graph across Ethereum, Solana, BSC, and Binance.
        Paths evaluated:
        1. Solana Native: USDT -> SOL (Orca) -> USDC (Jupiter) -> USDT (Orca)
        2. BSC Native: USDT -> BNB (PancakeSwap V2) -> USDC (PancakeSwap V2) -> USDT (PancakeSwap V2)
        3. Uniswap V3 + Binance: USDT -> USDC (Binance) -> EURC (Uniswap V3) -> USDT (Binance)
        4. Cross-chain MultiDEX: USDT (Solana) -> USDC (Jupiter) -> USDC (BSC PancakeSwap - bridged) -> USDT (BSC PancakeSwap)
        """
        # Fetch markets
        binance_markets = {}
        for pair in ["USDCUSDT", "BNBUSDT", "BNBUSDC", "EURCUSDT"]:
            binance_markets[pair] = fetch_binance_market_data(pair)
            
        try:
            uniswap_data = get_uniswap_pool_data(self.rpc_url, self.pool_address, self.db)
        except Exception:
            # Fallback
            uniswap_data = {
                "connected": False,
                "price": 1.0025,
                "fee": 500,
                "sqrtPriceX96": str(int(math.sqrt(1.0025) * (2 ** 96))),
                "current_tick": 249,
                "liquidity": "8500000000000000000",
                "ticks": []
            }
            
        opportunities = []
        
        # Route 1: Solana Native (Orca + Jupiter)
        opt1 = self._evaluate_solana_route(reference_amount_usd)
        if opt1 and opt1["net_profit_percent"] >= threshold_pct:
            opportunities.append(opt1)
            
        # Route 2: BSC Native (PancakeSwap V2)
        opt2 = self._evaluate_bsc_route(reference_amount_usd)
        if opt2 and opt2["net_profit_percent"] >= threshold_pct:
            opportunities.append(opt2)
            
        # Route 3: Ethereum & Binance (Uniswap V3 + Binance)
        opt3 = self._evaluate_eth_binance_route(reference_amount_usd, binance_markets, uniswap_data)
        if opt3 and opt3["net_profit_percent"] >= threshold_pct:
            opportunities.append(opt3)
            
        # Route 4: Cross-chain MultiDEX (Solana -> BSC -> Solana)
        # Swap USDT to USDC on Solana via Jupiter, bridge USDC to BSC, swap USDC to USDT on PancakeSwap V2, bridge back
        opt4 = self._evaluate_cross_chain_route(reference_amount_usd)
        if opt4 and opt4["net_profit_percent"] >= threshold_pct:
            opportunities.append(opt4)
            
        # Filter by DEX / chain if requested
        if dex_filter != "all":
            filtered = []
            for opp in opportunities:
                # Check if any leg has the requested source
                sources = [leg["source"] for leg in opp["legs"]]
                if dex_filter.lower() in [s.lower() for s in sources]:
                    filtered.append(opp)
            return filtered
            
        return opportunities

    def _evaluate_solana_route(self, amount: float):
        # USDT -> SOL (Orca) -> USDC (Jupiter) -> USDT (Orca)
        # Leg 1: USDT -> SOL on Orca (sell USDT, buy SOL)
        leg1 = calculate_orca_swap(amount, SOL_USDT, SOL)
        sol_amount = leg1["amount_out"]
        
        # Leg 2: SOL -> USDC on Jupiter Quote
        leg2 = get_jupiter_quote(SOL, SOL_USDC, sol_amount)
        usdc_amount = leg2["amount_out"]
        
        # Leg 3: USDC -> USDT on Orca (sell USDC, buy USDT)
        leg3 = calculate_orca_swap(usdc_amount, SOL_USDC, SOL_USDT)
        final_usdt = leg3["amount_out"]
        
        profit_usd = final_usdt - amount
        profit_pct = (profit_usd / amount) * 100.0
        
        return {
            "route_name": "USDT → SOL [Orca] → USDC [Jupiter] → USDT [Orca]",
            "route_key": "solana_orca_jupiter",
            "net_profit_percent": profit_pct,
            "profit_usd": profit_usd,
            "legs": [
                {"action": "Buy SOL", "pair": "SOL/USDT", "source": "orca", "amount_in": amount, "amount_out": sol_amount, "rate": leg1["effective_price"]},
                {"action": "Swap to USDC", "pair": "USDC/SOL", "source": "jupiter", "amount_in": sol_amount, "amount_out": usdc_amount, "rate": leg2["effective_price"]},
                {"action": "Sell USDC", "pair": "USDC/USDT", "source": "orca", "amount_in": usdc_amount, "amount_out": final_usdt, "rate": leg3["effective_price"]}
            ],
            "details": {
                "price_impacts": [leg1["price_impact"], leg2["price_impact"], leg3["price_impact"]],
                "fees_paid": leg1["fee_paid"] + leg2["fee_paid"] + leg3["fee_paid"]
            }
        }

    def _evaluate_bsc_route(self, amount: float):
        # USDT -> BNB (PancakeSwap V2) -> USDC (PancakeSwap V2) -> USDT (PancakeSwap V2)
        # Leg 1: USDT -> BNB (buy WBNB with USDT)
        leg1 = calculate_pancake_swap(amount, WBNB, BSC_USDT) # WBNB is base, USDT is quote
        # Wait, calculate_pancake_swap takes amount_in, token_in, token_out.
        # Since we sell USDT to buy BNB:
        leg1 = calculate_pancake_swap(amount, BSC_USDT, WBNB)
        bnb_amount = leg1["amount_out"]
        
        # Leg 2: BNB -> USDC (sell BNB to buy USDC)
        leg2 = calculate_pancake_swap(bnb_amount, WBNB, BSC_USDC)
        usdc_amount = leg2["amount_out"]
        
        # Leg 3: USDC -> USDT (sell USDC to buy USDT)
        leg3 = calculate_pancake_swap(usdc_amount, BSC_USDC, BSC_USDT)
        final_usdt = leg3["amount_out"]
        
        profit_usd = final_usdt - amount
        profit_pct = (profit_usd / amount) * 100.0
        
        return {
            "route_name": "USDT → BNB [PancakeV2] → USDC [PancakeV2] → USDT [PancakeV2]",
            "route_key": "bsc_pancakeswap",
            "net_profit_percent": profit_pct,
            "profit_usd": profit_usd,
            "legs": [
                {"action": "Buy BNB", "pair": "BNB/USDT", "source": "pancakeswap_v2", "amount_in": amount, "amount_out": bnb_amount, "rate": leg1["effective_price"]},
                {"action": "Sell BNB to USDC", "pair": "BNB/USDC", "source": "pancakeswap_v2", "amount_in": bnb_amount, "amount_out": usdc_amount, "rate": leg2["effective_price"]},
                {"action": "Sell USDC", "pair": "USDC/USDT", "source": "pancakeswap_v2", "amount_in": usdc_amount, "amount_out": final_usdt, "rate": leg3["effective_price"]}
            ],
            "details": {
                "price_impacts": [leg1["price_impact"], leg2["price_impact"], leg3["price_impact"]],
                "fees_paid": leg1["fee_paid"] + leg2["fee_paid"] + leg3["fee_paid"]
            }
        }

    def _evaluate_eth_binance_route(self, amount: float, markets: dict, uniswap: dict):
        # USDT -> USDC -> EURC -> USDT
        # Leg 1: USDT -> USDC (Binance - buy base USDC with quote USDT)
        leg1 = estimate_binance_swap(amount, "buy_base", markets["USDCUSDT"])
        usdc_amount = leg1["amount_out"]
        
        # Leg 2: USDC -> EURC on Uniswap V3 (Ethereum)
        try:
            leg2 = calculate_effective_price(usdc_amount, "USDC_to_EURC", uniswap)
        except Exception:
            return None
            
        eurc_amount = leg2["amount_out"]
        
        # Leg 3: EURC -> USDT (Binance - sell EURC to buy USDT)
        leg3 = estimate_binance_swap(eurc_amount, "sell_base", markets["EURCUSDT"])
        final_usdt = leg3["amount_out"]
        
        profit_usd = final_usdt - amount
        profit_pct = (profit_usd / amount) * 100.0
        
        return {
            "route_name": "USDT → USDC [Binance] → EURC [Uniswap V3] → USDT [Binance]",
            "route_key": "usdt_usdc_eurc_usdt",
            "net_profit_percent": profit_pct,
            "profit_usd": profit_usd,
            "legs": [
                {"action": "Buy USDC", "pair": "USDC/USDT", "source": "binance", "amount_in": amount, "amount_out": usdc_amount, "rate": leg1["effective_price"]},
                {"action": "Swap to EURC", "pair": "EURC/USDC", "source": "uniswap_v3", "amount_in": usdc_amount, "amount_out": eurc_amount, "rate": leg2["effective_price"]},
                {"action": "Sell EURC", "pair": "EURC/USDT", "source": "binance", "amount_in": eurc_amount, "amount_out": final_usdt, "rate": leg3["effective_price"]}
            ],
            "details": {
                "price_impacts": [leg1["price_impact"], leg2["price_impact"], leg3["price_impact"]],
                "fees_paid": leg1["fee_paid"] + leg2["fee_paid"] + leg3["fee_paid"]
            }
        }

    def _evaluate_cross_chain_route(self, amount: float):
        # Solana USDT -> Solana USDC (Jupiter) -> bridge to BSC -> BSC USDT (PancakeSwap) -> bridge back
        # Leg 1: Swap USDT to USDC on Jupiter (Solana)
        leg1 = get_jupiter_quote(SOL_USDT, SOL_USDC, amount)
        sol_usdc = leg1["amount_out"]
        
        # Leg 2: Bridge USDC (Solana) to USDC (BSC)
        # Deduct bridge fee
        bsc_usdc = sol_usdc * (1.0 - self.bridge_fee_pct)
        
        # Leg 3: Swap USDC to USDT on PancakeSwap V2 (BSC)
        leg2 = calculate_pancake_swap(bsc_usdc, BSC_USDC, BSC_USDT)
        bsc_usdt = leg2["amount_out"]
        
        # Leg 4: Bridge USDT (BSC) back to USDT (Solana)
        final_usdt = bsc_usdt * (1.0 - self.bridge_fee_pct)
        
        profit_usd = final_usdt - amount
        profit_pct = (profit_usd / amount) * 100.0
        
        return {
            "route_name": "USDT [Solana Jupiter] ➔ USDC ➔ Bridged ➔ USDT [BSC PancakeV2]",
            "route_key": "crosschain_jup_pancake",
            "net_profit_percent": profit_pct,
            "profit_usd": profit_usd,
            "legs": [
                {"action": "Swap to USDC", "pair": "USDC/USDT", "source": "jupiter", "amount_in": amount, "amount_out": sol_usdc, "rate": leg1["effective_price"]},
                {"action": "Bridge Solana-BSC", "pair": "USDC/USDC", "source": "bridge", "amount_in": sol_usdc, "amount_out": bsc_usdc, "rate": 1.0 - self.bridge_fee_pct},
                {"action": "Swap USDC/USDT", "pair": "USDC/USDT", "source": "pancakeswap_v2", "amount_in": bsc_usdc, "amount_out": bsc_usdt, "rate": leg2["effective_price"]},
                {"action": "Bridge BSC-Solana", "pair": "USDT/USDT", "source": "bridge", "amount_in": bsc_usdt, "amount_out": final_usdt, "rate": 1.0 - self.bridge_fee_pct}
            ],
            "details": {
                "price_impacts": [leg1["price_impact"], 0.0, leg2["price_impact"], 0.0],
                "fees_paid": leg1["fee_paid"] + (sol_usdc * self.bridge_fee_pct) + leg2["fee_paid"] + (bsc_usdt * self.bridge_fee_pct)
            }
        }

    def save_opportunity(self, opportunity: dict):
        """
        Saves a found triangular arbitrage opportunity to the database.
        """
        db_opp = TriangularOpportunity(
            route=opportunity["legs"],
            net_profit_percent=opportunity["net_profit_percent"],
            profit_usd=opportunity["profit_usd"],
            details=opportunity["details"],
            executed=False
        )
        self.db.add(db_opp)
        self.db.commit()
        self.db.refresh(db_opp)
        return db_opp
