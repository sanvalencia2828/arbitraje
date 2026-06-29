import os

# Web3 RPC URLs (fallbacks for different networks)
DEFAULT_RPCS = {
    "ethereum": "https://cloudflare-eth.com",
    "arbitrum": "https://arb1.arbitrum.io/rpc",
    "optimism": "https://mainnet.optimism.io"
}

# Chainlink Aggregator V3 Addresses (Ethereum Mainnet)
# Reference: https://docs.chain.link/data-feeds/price-feeds/addresses
CHAINLINK_FEEDS = {
    # EUR/USD (For EURC parities)
    "EUR/USD": "0xbF1F884dB7a206b02a632b6e159178E998B32130",
    
    # Core Feeds
    "ETH/USD": "0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419",
    "BTC/USD": "0xF4030086522a5bEEa4988F8cA5B36dbC97BeE88c",
    
    # Altcoins
    "LINK/USD": "0x2c1d072E956AFFC0D435Cb7AC38EF18d24d9127c",
    "UNI/USD": "0x5533ba058e01C5Eaa947ecab375498a9c200259e",
    "AAVE/USD": "0x5540576562da3755c9aa402c5c962b1897c4cfed"
}

# Uniswap V3 Pool configuration defaults
DEFAULT_POOLS = [
    {
        "base": "EURC",
        "quote": "USDC",
        "pool_address": "0x7279c8821941655979c50c5512b9d3b145a366fb",
        "network": "ethereum",
        "fee": 500,
        "decimals_base": 6,
        "decimals_quote": 6,
        "chainlink_feed_base": "EUR/USD",
        "chainlink_feed_quote": "" # USDC is assumed 1 USD, or can use a feed
    },
    {
        "base": "ETH",
        "quote": "BTC",
        "pool_address": "0xcbcdf9626bc03e24f779434178a73a0b4bad62ed",
        "network": "ethereum",
        "fee": 3000,
        "decimals_base": 18,
        "decimals_quote": 8, # WBTC has 8 decimals
        "chainlink_feed_base": "ETH/USD",
        "chainlink_feed_quote": "BTC/USD"
    },
    {
        "base": "LINK",
        "quote": "BTC",
        "pool_address": "0xf9b9643d937078864d4b1a457492cfa71f76bd80", # Mock address or mainnet WBTC/LINK
        "network": "ethereum",
        "fee": 3000,
        "decimals_base": 18,
        "decimals_quote": 8,
        "chainlink_feed_base": "LINK/USD",
        "chainlink_feed_quote": "BTC/USD"
    }
]
