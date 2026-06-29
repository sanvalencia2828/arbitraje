import requests
import math
from web3 import Web3
from sqlalchemy.orm import Session
from ..models import ManualPoolRange

UNISWAP_V3_POOL_ABI = [
    {
        "inputs": [],
        "name": "slot0",
        "outputs": [
            {"internalType": "uint160", "name": "sqrtPriceX96", "type": "uint160"},
            {"internalType": "int24", "name": "tick", "type": "int24"},
            {"internalType": "uint16", "name": "observationIndex", "type": "uint16"},
            {"internalType": "uint16", "name": "observationCardinality", "type": "uint16"},
            {"internalType": "uint16", "name": "observationCardinalityNext", "type": "uint16"},
            {"internalType": "uint8", "name": "feeProtocol", "type": "uint8"},
            {"internalType": "bool", "name": "unlocked", "type": "bool"}
        ],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [],
        "name": "liquidity",
        "outputs": [{"internalType": "uint128", "name": "", "type": "uint128"}],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [],
        "name": "fee",
        "outputs": [{"internalType": "uint24", "name": "", "type": "uint24"}],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [{"internalType": "int24", "name": "tick", "type": "int24"}],
        "name": "ticks",
        "outputs": [
            {"internalType": "uint128", "name": "liquidityGross", "type": "uint128"},
            {"internalType": "int128", "name": "liquidityNet", "type": "int128"},
            {"internalType": "uint256", "name": "feeGrowthInside0X128", "type": "uint256"},
            {"internalType": "uint256", "name": "feeGrowthInside1X128", "type": "uint256"},
            {"internalType": "int56", "name": "tickCumulativeInside", "type": "int56"},
            {"internalType": "uint160", "name": "secondsPerLiquidityInsideX128", "type": "uint160"},
            {"internalType": "uint32", "name": "secondsInside", "type": "uint32"},
            {"internalType": "bool", "name": "initialized", "type": "bool"}
        ],
        "stateMutability": "view",
        "type": "function"
    }
]

# Default pool: EURC/USDC 0.05% fee tier on Ethereum
DEFAULT_POOL_ADDRESS = "0x7279c8821941655979c50c5512b9d3b145a366fb"
DEFAULT_RPC_URL = "https://cloudflare-eth.com"
SUBGRAPH_URL = "https://api.thegraph.com/subgraphs/name/uniswap/uniswap-v3"

def tick_to_price(tick: int) -> float:
    """Calculates price = 1.0001^tick"""
    return 1.0001 ** tick

def price_to_tick(price: float) -> int:
    """Calculates tick = log_1.0001(price)"""
    if price <= 0:
        return 0
    return int(math.log(price) / math.log(1.0001))

def sqrt_price_to_price(sqrt_price_x96: int, decimals_base: int = 6, decimals_quote: int = 6) -> float:
    """Converts sqrtPriceX96 to normal price for configurable token decimals"""
    raw_price = (sqrt_price_x96 / (2 ** 96)) ** 2
    return raw_price * (10 ** (decimals_base - decimals_quote))

def get_uniswap_pool_data(
    rpc_url: str, 
    pool_address: str, 
    db: Session = None, 
    decimals_base: int = 6, 
    decimals_quote: int = 6, 
    fallback_price: float = 1.0025
):
    """
    Connects to blockchain and fetches slot0, liquidity, and fee from Uniswap V3 Pool.
    Includes mock fallback if connection fails.
    """
    # Normalize address
    if not pool_address or not pool_address.startswith("0x"):
        pool_address = DEFAULT_POOL_ADDRESS
    else:
        pool_address = Web3.to_checksum_address(pool_address)
        
    rpc = rpc_url if rpc_url else DEFAULT_RPC_URL
    w3 = Web3(Web3.HTTPProvider(rpc))
    
    connected = w3.is_connected()
    
    if connected:
        try:
            pool_contract = w3.eth.contract(address=pool_address, abi=UNISWAP_V3_POOL_ABI)
            slot0 = pool_contract.functions.slot0().call()
            liq = pool_contract.functions.liquidity().call()
            fee_tier = pool_contract.functions.fee().call()
            
            sqrtPriceX96 = slot0[0]
            current_tick = slot0[1]
            price = sqrt_price_to_price(sqrtPriceX96, decimals_base, decimals_quote)
            
            # Try to fetch ticks from subgraph
            ticks = fetch_ticks_from_subgraph(pool_address)
            
            # Merge with database manual ticks if available
            if db:
                db_ticks = db.query(ManualPoolRange).filter(
                    ManualPoolRange.pool_address == pool_address.lower()
                ).all()
                for t in db_ticks:
                    ticks.append({
                        "tickIdx": t.tick_lower,
                        "liquidityNet": int(t.liquidity),
                        "price": tick_to_price(t.tick_lower) * (10 ** (decimals_base - decimals_quote))
                    })
                    ticks.append({
                        "tickIdx": t.tick_upper,
                        "liquidityNet": -int(t.liquidity),
                        "price": tick_to_price(t.tick_upper) * (10 ** (decimals_base - decimals_quote))
                    })
                ticks = sorted(ticks, key=lambda x: x["tickIdx"])
                
            return {
                "connected": True,
                "pool_address": pool_address,
                "sqrtPriceX96": str(sqrtPriceX96),
                "current_tick": current_tick,
                "liquidity": str(liq),
                "fee": fee_tier,
                "price": price,
                "ticks": ticks
            }
        except Exception as e:
            print(f"Error reading pool contract: {e}. Falling back to mock data.")
            
    # Mock / Fallback if Web3 fails
    mock_price = fallback_price
    raw_price = mock_price * (10 ** (decimals_quote - decimals_base))
    mock_sqrt_price = int(math.sqrt(max(1e-24, raw_price)) * (2 ** 96))
    mock_tick = price_to_tick(raw_price)
    mock_liq = 8500000000000000000 # ~8.5B raw liquidity units
    
    # Generate mock active ticks centered around current tick
    ticks = []
    # Create ticks in spacing of 10 ticks from mock_tick - 200 to mock_tick + 200
    for i in range(-50, 50):
        tick_idx = mock_tick + i * 10
        dist = math.exp(-((i / 15) ** 2))
        liq_net = int((dist * 5e16) * (1 if i > 0 else -1))
        ticks.append({
            "tickIdx": tick_idx,
            "liquidityNet": liq_net,
            "price": tick_to_price(tick_idx) * (10 ** (decimals_base - decimals_quote))
        })
        
    # Append manual db ranges if db exists
    if db:
        db_ticks = db.query(ManualPoolRange).filter(
            ManualPoolRange.pool_address == pool_address.lower()
        ).all()
        for t in db_ticks:
            ticks.append({
                "tickIdx": t.tick_lower,
                "liquidityNet": int(t.liquidity),
                "price": tick_to_price(t.tick_lower) * (10 ** (decimals_base - decimals_quote))
            })
            ticks.append({
                "tickIdx": t.tick_upper,
                "liquidityNet": -int(t.liquidity),
                "price": tick_to_price(t.tick_upper) * (10 ** (decimals_base - decimals_quote))
            })
            
    ticks = sorted(ticks, key=lambda x: x["tickIdx"])
    
    return {
        "connected": False,
        "pool_address": pool_address,
        "sqrtPriceX96": str(mock_sqrt_price),
        "current_tick": mock_tick,
        "liquidity": str(mock_liq),
        "fee": 500, # 0.05%
        "price": mock_price,
        "ticks": ticks
    }


def fetch_ticks_from_subgraph(pool_address: str):
    """
    Queries Uniswap v3 Subgraph for initialized ticks in the pool.
    """
    query = """
    {
      ticks(where: {pool: "%s"}, orderBy: tickIdx, orderDirection: asc, first: 1000) {
        tickIdx
        liquidityNet
      }
    }
    """ % pool_address.lower()
    
    try:
        response = requests.post(SUBGRAPH_URL, json={"query": query}, timeout=5)
        if response.status_code == 200:
            data = response.json()
            raw_ticks = data.get("data", {}).get("ticks", [])
            ticks = []
            for t in raw_ticks:
                ticks.append({
                    "tickIdx": int(t["tickIdx"]),
                    "liquidityNet": int(t["liquidityNet"]),
                    "price": tick_to_price(int(t["tickIdx"]))
                })
            return ticks
    except Exception as e:
        print(f"Error fetching ticks from Uniswap Subgraph: {e}")
    return []

def calculate_effective_price(
    amount_in: float,
    direction: str, # "EURC_to_USDC" (token0 to token1) or "USDC_to_EURC" (token1 to token0)
    pool_data: dict,
    decimals_base: int = 6,
    decimals_quote: int = 6
):
    """
    Simulates swapping amount_in on Uniswap V3 ticks to calculate:
    - effective_price: average exchange rate received
    - amount_out: total tokens received
    - price_impact: slippage due to liquidity depth
    - fee_paid: pool fee deducted
    """
    sqrtPriceX96 = int(pool_data["sqrtPriceX96"])
    current_tick = int(pool_data["current_tick"])
    current_liq = int(pool_data["liquidity"])
    fee_tier = int(pool_data["fee"]) # e.g. 500 = 0.05%
    fee_rate = fee_tier / 1_000_000.0 # 0.0005
    
    spot_price = pool_data["price"]
    ticks = pool_data["ticks"]
    
    # Filter and index ticks
    tick_net_map = {t["tickIdx"]: t["liquidityNet"] for t in ticks}
    sorted_ticks = sorted(tick_net_map.keys())
    
    # Scale input amount to raw units
    if direction == "EURC_to_USDC":
        raw_amount_in = amount_in * (10 ** decimals_base)
    else:
        raw_amount_in = amount_in * (10 ** decimals_quote)
        
    amount_remaining = raw_amount_in
    amount_out = 0.0
    
    # State variables during swap (in raw/ticks units)
    current_sqrt_price = sqrtPriceX96 / (2 ** 96)
    L = current_liq
    
    if direction == "EURC_to_USDC":
        active_boundaries = [t for t in sorted_ticks if t <= current_tick]
        active_boundaries.reverse() # Descending order
        
        if not active_boundaries:
            active_boundaries = [current_tick - 1000]
            
        boundary_idx = 0
        
        while amount_remaining > 0 and L > 0:
            if boundary_idx < len(active_boundaries):
                tick_next = active_boundaries[boundary_idx]
                boundary_idx += 1
            else:
                tick_next = current_tick - 1000 - (boundary_idx * 100)
                
            sqrt_price_next = math.sqrt(tick_to_price(tick_next))
            
            # Max token0 in this range: delta_x = L * (1/sqrtPrice_next - 1/sqrtPrice_current)
            max_x = L * (1.0 / sqrt_price_next - 1.0 / current_sqrt_price)
            
            # Deduct fee
            amount_in_with_fee = amount_remaining * (1.0 - fee_rate)
            
            if amount_in_with_fee <= max_x:
                final_sqrt_price = 1.0 / (1.0 / current_sqrt_price + amount_in_with_fee / L)
                delta_y = L * (current_sqrt_price - final_sqrt_price)
                amount_out += delta_y
                amount_remaining = 0
                current_sqrt_price = final_sqrt_price
            else:
                delta_y = L * (current_sqrt_price - sqrt_price_next)
                amount_out += delta_y
                amount_spent = max_x / (1.0 - fee_rate)
                amount_remaining -= amount_spent
                current_sqrt_price = sqrt_price_next
                
                net_liq = tick_net_map.get(tick_next, 0)
                L = max(0, L - net_liq)
                
    else: # "USDC_to_EURC"
        active_boundaries = [t for t in sorted_ticks if t > current_tick]
        
        if not active_boundaries:
            active_boundaries = [current_tick + 1000]
            
        boundary_idx = 0
        
        while amount_remaining > 0 and L > 0:
            if boundary_idx < len(active_boundaries):
                tick_next = active_boundaries[boundary_idx]
                boundary_idx += 1
            else:
                tick_next = current_tick + 1000 + (boundary_idx * 100)
                
            sqrt_price_next = math.sqrt(tick_to_price(tick_next))
            
            # Max token1 in this range: delta_y = L * (sqrt_price_next - current_sqrt_price)
            max_y = L * (sqrt_price_next - current_sqrt_price)
            
            amount_in_with_fee = amount_remaining * (1.0 - fee_rate)
            
            if amount_in_with_fee <= max_y:
                final_sqrt_price = current_sqrt_price + amount_in_with_fee / L
                delta_x = L * (1.0 / current_sqrt_price - 1.0 / final_sqrt_price)
                amount_out += delta_x
                amount_remaining = 0
                current_sqrt_price = final_sqrt_price
            else:
                delta_x = L * (1.0 / current_sqrt_price - 1.0 / sqrt_price_next)
                amount_out += delta_x
                amount_spent = max_y / (1.0 - fee_rate)
                amount_remaining -= amount_spent
                current_sqrt_price = sqrt_price_next
                
                net_liq = tick_net_map.get(tick_next, 0)
                L = max(0, L + net_liq)
                
    if amount_in <= 0:
        return {
            "amount_in": 0.0,
            "amount_out": 0.0,
            "effective_price": 0.0,
            "price_impact": 0.0,
            "fee_paid": 0.0
        }
        
    # Scale output amount back to human units
    if direction == "EURC_to_USDC":
        amount_out_human = amount_out / (10 ** decimals_quote)
    else:
        amount_out_human = amount_out / (10 ** decimals_base)
        
    effective_price = amount_out_human / amount_in
    fee_paid = amount_in * fee_rate
    
    # Slippage / price impact calculation:
    if direction == "EURC_to_USDC":
        price_impact = (spot_price - effective_price) / spot_price
    else:
        spot_price_inv = 1.0 / spot_price
        price_impact = (spot_price_inv - effective_price) / spot_price_inv
        
    return {
        "amount_in": amount_in,
        "amount_out": amount_out_human,
        "effective_price": effective_price,
        "price_impact": max(0.0, price_impact),
        "fee_paid": fee_paid
    }

