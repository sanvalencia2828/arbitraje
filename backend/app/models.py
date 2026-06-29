from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
import datetime
from .database import Base

class ExchangeRateHistory(Base):
    __tablename__ = "exchange_rate_history"

    id = Column(Integer, primary_key=True, index=True)
    pair = Column(String, index=True) # e.g. "USD/BRL", "USD/COP", "USDBRL=X", "USDCOP=X", "BNBUSDT", "USDCUSDT"
    date = Column(String, index=True) # "YYYY-MM-DD"
    rate = Column(Float, nullable=False)

class ManualPoolRange(Base):
    __tablename__ = "manual_pool_ranges"

    id = Column(Integer, primary_key=True, index=True)
    pool_address = Column(String, index=True)
    tick_lower = Column(Integer, nullable=False)
    tick_upper = Column(Integer, nullable=False)
    liquidity = Column(Float, nullable=False) # Store as float to support large numbers
    network = Column(String, default="mainnet") # e.g. "mainnet", "polygon"

class AlertConfig(Base):
    __tablename__ = "alert_configs"

    id = Column(Integer, primary_key=True, index=True)
    type = Column(String, nullable=False) # "spread", "montecarlo", "triangular", "conversion"
    target = Column(String, nullable=False) # "EURC/USDC", "USD/BRL", "USD/COP", etc.
    threshold = Column(Float, nullable=False) # e.g., 0.005 for spread (0.5%), or X days for montecarlo
    direction = Column(String, nullable=False) # "above", "below", or "change"
    is_active = Column(Boolean, default=True)
    email = Column(String, nullable=True)
    telegram_chat_id = Column(String, nullable=True)
    capital_allocated = Column(Float, default=1000.0, nullable=True)
    daily_stop_loss = Column(Float, default=100.0, nullable=True)
    risk_cvar_limit = Column(Float, default=5.0, nullable=True) # default 5% CVaR limit

    logs = relationship("AlertLog", back_populates="config", cascade="all, delete-orphan")

class AlertLog(Base):
    __tablename__ = "alert_logs"

    id = Column(Integer, primary_key=True, index=True)
    alert_id = Column(Integer, ForeignKey("alert_configs.id"))
    message = Column(String, nullable=False)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    triggered_value = Column(Float, nullable=False)

    config = relationship("AlertConfig", back_populates="logs")

class SimulationHistory(Base):
    __tablename__ = "simulation_history"

    id = Column(Integer, primary_key=True, index=True)
    pair = Column(String, index=True) # "USD/BRL" or "USD/COP"
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    horizon = Column(Integer, nullable=False)
    simulations = Column(Integer, nullable=False)
    drift = Column(Float, nullable=False)
    volatility = Column(Float, nullable=False)
    current_rate = Column(Float, nullable=False)
    optimal_day = Column(Integer, nullable=False)
    recommendation = Column(String, nullable=False) # "Esperar X días" or "Ejecutar ahora"
    confidence_level = Column(Float, nullable=False) # e.g., 0.95
    expected_saving = Column(Float, nullable=True) # Estimated saving in USD

class TriangularOpportunity(Base):
    __tablename__ = "triangular_opportunities"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    route = Column(JSON, nullable=False) # List/JSON representing sequence of pairs and directions
    net_profit_percent = Column(Float, nullable=False)
    profit_usd = Column(Float, nullable=False)
    executed = Column(Boolean, default=False)
    details = Column(JSON, nullable=False)

class BacktestResult(Base):
    __tablename__ = "backtest_results"

    id = Column(Integer, primary_key=True, index=True)
    strategy_name = Column(String, nullable=False) # e.g. "triangular_arb" or "conversion_optimal"
    period_start = Column(String, nullable=False) # "YYYY-MM-DD"
    period_end = Column(String, nullable=False) # "YYYY-MM-DD"
    total_return = Column(Float, nullable=False)
    sharpe_ratio = Column(Float, nullable=False)
    max_drawdown = Column(Float, nullable=False)
    details = Column(JSON, nullable=False) # JSON details of daily equity curves or stats

class ArbitragePair(Base):
    __tablename__ = "arbitrage_pairs"

    id = Column(Integer, primary_key=True, index=True)
    base = Column(String, nullable=False) # e.g. "EURC", "ETH"
    quote = Column(String, nullable=False) # e.g. "USDC", "BTC"
    pool_address = Column(String, nullable=False, index=True)
    network = Column(String, default="ethereum") # "ethereum", "arbitrum", "optimism"
    fee = Column(Integer, default=500) # pool fee, e.g. 500 (0.05%), 3000 (0.3%)
    is_active = Column(Boolean, default=True)
    rpc_url = Column(String, nullable=True)
    decimals_base = Column(Integer, default=18)
    decimals_quote = Column(Integer, default=18)
    chainlink_feed_base = Column(String, nullable=True) # Address for Chainlink feed base/USD or base/BTC
    chainlink_feed_quote = Column(String, nullable=True) # Address for Chainlink feed quote/USD

    opportunities = relationship("OpportunityHistory", back_populates="pair", cascade="all, delete-orphan")

class OpportunityHistory(Base):
    __tablename__ = "opportunity_history"

    id = Column(Integer, primary_key=True, index=True)
    pair_id = Column(Integer, ForeignKey("arbitrage_pairs.id"))
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    pool_price = Column(Float, nullable=False)
    reference_price = Column(Float, nullable=False)
    spread_pct = Column(Float, nullable=False)
    slippage_pct = Column(Float, nullable=False)
    gas_cost_usd = Column(Float, nullable=False)
    net_profit_usd = Column(Float, nullable=False)
    is_active = Column(Boolean, default=False)
    risk_score = Column(Float, nullable=False) # 0-100
    liquidity_depth = Column(Float, nullable=True)
    volatility = Column(Float, nullable=True)
    details = Column(JSON, nullable=True)

    pair = relationship("ArbitragePair", back_populates="opportunities")

class PriceHistory(Base):
    __tablename__ = "price_history"

    id = Column(Integer, primary_key=True, index=True)
    pair = Column(String, index=True) # e.g. "EURC/USDC", "ETH/BTC", "WBTC/BTC", "LINK/BTC"
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    price = Column(Float, nullable=False)

class InterestRateCache(Base):
    __tablename__ = "interest_rate_cache"

    id = Column(Integer, primary_key=True, index=True)
    currency = Column(String, nullable=False, unique=True) # "BRL" or "COP"
    rate = Column(Float, nullable=False)
    source = Column(String, nullable=False)
    fetched_at = Column(DateTime, default=datetime.datetime.utcnow)

class ChainSuggestion(Base):
    __tablename__ = "chain_suggestions"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    recommended_chain = Column(String, nullable=False) # "Ethereum", "Solana", "BNB Chain"
    btc_dominance = Column(Float, nullable=False)
    usdt_dominance = Column(Float, nullable=False)
    eth_btc_ratio = Column(Float, nullable=False)
    sol_btc_ratio = Column(Float, nullable=False)
    bnb_btc_ratio = Column(Float, nullable=False)
    eth_btc_change_7d = Column(Float, nullable=False)
    sol_btc_change_7d = Column(Float, nullable=False)
    bnb_btc_change_7d = Column(Float, nullable=False)
    market_environment = Column(String, nullable=False) # "risk-on", "risk-off"
    ethereum_score = Column(Float, nullable=False)
    solana_score = Column(Float, nullable=False)
    bnb_score = Column(Float, nullable=False)
    details = Column(JSON, nullable=True)



