import time
from web3 import Web3
from ..config import DEFAULT_RPCS, CHAINLINK_FEEDS

CHAINLINK_ABI = [
    {
        "inputs": [],
        "name": "decimals",
        "outputs": [{"internalType": "uint8", "name": "", "type": "uint8"}],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [],
        "name": "latestRoundData",
        "outputs": [
            {"internalType": "uint80", "name": "roundId", "type": "uint80"},
            {"internalType": "int256", "name": "answer", "type": "int256"},
            {"internalType": "uint256", "name": "startedAt", "type": "uint256"},
            {"internalType": "uint256", "name": "updatedAt", "type": "uint256"},
            {"internalType": "uint80", "name": "answeredInRound", "type": "uint80"}
        ],
        "stateMutability": "view",
        "type": "function"
    }
]

# Static fallback prices if RPC or Chainlink calls fail
FALLBACK_PRICES = {
    "EUR/USD": 1.0850,
    "ETH/USD": 3500.0,
    "BTC/USD": 67000.0,
    "LINK/USD": 16.50,
    "UNI/USD": 7.50,
    "AAVE/USD": 95.0
}

def get_chainlink_price(feed_name: str, rpc_url: str = None) -> float:
    """
    Fetches the reference price from Chainlink Aggregator V3.
    Includes rate-limit handling, retries, and static fallback prices if blockchain query fails.
    """
    if not feed_name:
        return 1.0 # default multiplier for items with no feed (like USD stablecoins)
        
    feed_address = CHAINLINK_FEEDS.get(feed_name)
    if not feed_address:
        # Check if feed_name is already an address
        if feed_name.startswith("0x"):
            feed_address = feed_name
        else:
            return FALLBACK_PRICES.get(feed_name, 1.0)
            
    rpc = rpc_url if rpc_url else DEFAULT_RPCS["ethereum"]
    w3 = Web3(Web3.HTTPProvider(rpc))
    
    retries = 3
    for attempt in range(retries):
        try:
            if not w3.is_connected():
                raise ConnectionError("Web3 provider not connected")
                
            checksum_address = w3.to_checksum_address(feed_address)
            contract = w3.eth.contract(address=checksum_address, abi=CHAINLINK_ABI)
            
            # Read latest round data
            round_data = contract.functions.latestRoundData().call()
            decimals = contract.functions.decimals().call()
            
            raw_price = round_data[1]
            price = float(raw_price) / (10 ** decimals)
            return price
        except Exception as e:
            print(f"Chainlink fetch error for {feed_name} on attempt {attempt+1}/{retries}: {e}")
            if attempt < retries - 1:
                time.sleep(1) # wait before retrying
                
    # Fallback to hardcoded mock values
    print(f"Chainlink fetch failed for {feed_name}. Returning fallback price.")
    return FALLBACK_PRICES.get(feed_name, 1.0)
