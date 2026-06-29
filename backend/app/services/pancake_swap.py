import math
from web3 import Web3

# PancakeSwap V2 configuration
BSC_RPC_URL = "https://binance.llamarpc.com"
PANCAKE_FACTORY_ADDRESS = "0xcA143Ce32Fe78f1f7019d7d551a6402fc5350c73"

# Standard ERC20 / Uniswap V2 Pair minimal ABIs
FACTORY_ABI = [
    {
        "constant": True,
        "inputs": [
            {"name": "tokenA", "type": "address"},
            {"name": "tokenB", "type": "address"}
        ],
        "name": "getPair",
        "outputs": [{"name": "pair", "type": "address"}],
        "payable": False,
        "stateMutability": "view",
        "type": "function"
    }
]

PAIR_ABI = [
    {
        "constant": True,
        "inputs": [],
        "name": "getReserves",
        "outputs": [
            {"name": "_reserve0", "type": "uint112"},
            {"name": "_reserve1", "type": "uint112"},
            {"name": "_blockTimestampLast", "type": "uint32"}
        ],
        "payable": False,
        "stateMutability": "view",
        "type": "function"
    },
    {
        "constant": True,
        "inputs": [],
        "name": "token0",
        "outputs": [{"name": "", "type": "address"}],
        "payable": False,
        "stateMutability": "view",
        "type": "function"
    }
]

# Standard BSC tokens
WBNB = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c"
USDT = "0x55d398326f99059fF775485246999027B3197955"
USDC = "0x8AC76a51cc950d9822D68b83fE1Ad97B32CD580d"

# Fallback reserves in case of RPC issues (approximate sizes in raw units)
MOCK_RESERVES = {
    f"{WBNB.lower()}-{USDT.lower()}": (10000 * 10**18, 5800000 * 10**18), # BNB price ~580
    f"{USDC.lower()}-{USDT.lower()}": (5000000 * 10**18, 5002000 * 10**18), # USDC price ~1.0004 USDT
    f"{WBNB.lower()}-{USDC.lower()}": (10000 * 10**18, 5800000 * 10**18)
}

def get_pancake_pair_reserves(tokenA: str, tokenB: str):
    """
    Connects to BSC and retrieves the reserves of the PancakeSwap V2 Pair.
    Returns (reserveA, reserveB, spot_price, connected)
    """
    addrA = Web3.to_checksum_address(tokenA)
    addrB = Web3.to_checksum_address(tokenB)
    
    w3 = Web3(Web3.HTTPProvider(BSC_RPC_URL))
    
    if w3.is_connected():
        try:
            factory = w3.eth.contract(address=Web3.to_checksum_address(PANCAKE_FACTORY_ADDRESS), abi=FACTORY_ABI)
            pair_address = factory.functions.getPair(addrA, addrB).call()
            
            if pair_address and pair_address != "0x0000000000000000000000000000000000000000":
                pair_contract = w3.eth.contract(address=pair_address, abi=PAIR_ABI)
                token0_address = pair_contract.functions.token0().call()
                reserves = pair_contract.functions.getReserves().call()
                
                # Check decimals or assume 18 for simplicity in math
                # Normalizing for WBNB (18), USDT (18 on BSC), USDC (18 on BSC)
                # Note: On BSC, USDC and USDT are standard BEP20 with 18 decimals!
                decA = 18
                decB = 18
                
                res0 = reserves[0] / (10 ** decA)
                res1 = reserves[1] / (10 ** decB)
                
                if addrA.lower() == token0_address.lower():
                    reserveA, reserveB = res0, res1
                else:
                    reserveA, reserveB = res1, res0
                    
                spot_price = reserveB / reserveA if reserveA > 0 else 0
                return reserveA, reserveB, spot_price, True
        except Exception as e:
            print(f"Error fetching Pancake reserves: {e}. Falling back to mock.")
            
    # Mock fallback
    key1 = f"{tokenA.lower()}-{tokenB.lower()}"
    key2 = f"{tokenB.lower()}-{tokenA.lower()}"
    
    if key1 in MOCK_RESERVES:
        resA = MOCK_RESERVES[key1][0] / 10**18
        resB = MOCK_RESERVES[key1][1] / 10**18
    elif key2 in MOCK_RESERVES:
        resA = MOCK_RESERVES[key2][1] / 10**18
        resB = MOCK_RESERVES[key2][0] / 10**18
    else:
        resA, resB = 1000000, 1000000
        
    spot_price = resB / resA if resA > 0 else 1.0
    return resA, resB, spot_price, False

def calculate_pancake_swap(amount_in: float, token_in: str, token_out: str):
    """
    Simulates a swap on PancakeSwap V2 using the x * y = k formula.
    PancakeSwap V2 fee is 0.25% (0.0025).
    """
    reserve_in, reserve_out, spot_price, connected = get_pancake_pair_reserves(token_in, token_out)
    
    # Pancake V2 fee is 0.25%
    fee_rate = 0.0025
    amount_in_with_fee = amount_in * (1.0 - fee_rate)
    
    # Uniswap V2 formula: dy = (dx * y) / (x + dx)
    amount_out = (amount_in_with_fee * reserve_out) / (reserve_in + amount_in_with_fee)
    
    effective_price = amount_out / amount_in if amount_in > 0 else spot_price
    
    # Expected output without price impact
    expected_out = amount_in * spot_price
    price_impact = max(0.0, (expected_out - amount_out) / expected_out) if expected_out > 0 else 0.0
    
    return {
        "connected": connected,
        "source": "pancakeswap_v2",
        "amount_in": amount_in,
        "amount_out": amount_out,
        "effective_price": effective_price,
        "price_impact": price_impact,
        "fee_paid": amount_in * fee_rate,
        "reserves": {"in": reserve_in, "out": reserve_out}
    }
