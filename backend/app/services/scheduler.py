import datetime
import random
import math
import numpy as np
from sqlalchemy.orm import Session
from apscheduler.schedulers.background import BackgroundScheduler
from ..database import SessionLocal
from ..models import ArbitragePair, OpportunityHistory, PriceHistory, ExchangeRateHistory, AlertConfig, AlertLog
from ..config import DEFAULT_POOLS
from .uniswap import get_uniswap_pool_data, calculate_effective_price
from .chainlink import get_chainlink_price
from .exchange_rate import sync_exchange_rates, get_stats
from .simulation import run_monte_carlo_simulation

scheduler = BackgroundScheduler()

def init_db_data():
    """
    Initializes default arbitrage pairs and mock price histories if database is empty.
    """
    db = SessionLocal()
    try:
        # 1. Pre-populate Arbitrage Pairs
        pair_count = db.query(ArbitragePair).count()
        if pair_count == 0:
            print("[Scheduler] Pre-populating default arbitrage pairs...")
            for p in DEFAULT_POOLS:
                db_pair = ArbitragePair(
                    base=p["base"],
                    quote=p["quote"],
                    pool_address=p["pool_address"],
                    network=p["network"],
                    fee=p["fee"],
                    decimals_base=p["decimals_base"],
                    decimals_quote=p["decimals_quote"],
                    chainlink_feed_base=p["chainlink_feed_base"],
                    chainlink_feed_quote=p["chainlink_feed_quote"],
                    is_active=True
                )
                db.add(db_pair)
            db.commit()
            
        # 2. Pre-populate Price History (for volatility calculations)
        price_count = db.query(PriceHistory).count()
        if price_count == 0:
            print("[Scheduler] Pre-populating mock price history for volatility calculations...")
            pairs = db.query(ArbitragePair).all()
            now = datetime.datetime.utcnow()
            for pair in pairs:
                pair_name = f"{pair.base}/{pair.quote}"
                
                # Determine initial base spot price
                if pair_name == "EURC/USDC":
                    base_price = 1.0025
                    vol = 0.005 # very low vol for stablecoins
                elif pair_name == "ETH/BTC":
                    base_price = 0.0525
                    vol = 0.35 # medium vol
                else: # Altcoin e.g. LINK/BTC
                    base_price = 0.00025
                    vol = 0.55 # high vol
                    
                # Generate 30 days of daily price points backwards
                prices = []
                current = base_price
                for i in range(30):
                    change = np.random.normal(0, vol / math.sqrt(365))
                    current = current * math.exp(change)
                    prices.append(current)
                prices.reverse()
                
                for idx, price in enumerate(prices):
                    date = now - datetime.timedelta(days=30-idx)
                    db_price = PriceHistory(
                        pair=pair_name,
                        price=price,
                        timestamp=date
                    )
                    db.add(db_price)
            db.commit()
            
        # 3. Pre-populate a default Alert Config if none exist
        alert_count = db.query(AlertConfig).count()
        if alert_count == 0:
            print("[Scheduler] Pre-populating default alert configurations...")
            # Spread alert
            db.add(AlertConfig(
                type="spread",
                target="EURC/USDC",
                threshold=0.001, # 0.1%
                direction="above",
                is_active=True,
                capital_allocated=1000.0,
                daily_stop_loss=100.0,
                risk_cvar_limit=5.0
            ))
            # Monte Carlo alert
            db.add(AlertConfig(
                type="montecarlo",
                target="USD/BRL",
                threshold=25.0, # expected saving in USD
                direction="above",
                is_active=True,
                capital_allocated=5000.0,
                daily_stop_loss=250.0,
                risk_cvar_limit=3.0
            ))
            db.commit()
            
    except Exception as e:
        print(f"[Scheduler] Error initializing database: {e}")
        db.rollback()
    finally:
        db.close()


def calculate_historical_volatility(db: Session, pair_name: str) -> float:
    """
    Calculates volatility based on PriceHistory table for the last 30 entries.
    """
    history = db.query(PriceHistory).filter(
        PriceHistory.pair == pair_name
    ).order_by(PriceHistory.timestamp.desc()).limit(30).all()
    
    if len(history) < 5:
        # Default fallback values
        if "EURC" in pair_name:
            return 0.01
        if "ETH" in pair_name:
            return 0.35
        return 0.55
        
    prices = [h.price for h in history]
    prices.reverse() # chronological
    
    returns = np.diff(np.log(prices))
    daily_vol = np.std(returns)
    # Annualized volatility
    return float(daily_vol * math.sqrt(365))


def calculate_risk_score(volatility: float, liquidity: float, fee: int) -> float:
    """
    Computes a risk score between 0 and 100 based on:
    - Volatility (higher vol -> higher risk)
    - Liquidity (lower liquidity -> higher risk)
    - MEV/Pool fees
    """
    # 1. Volatility Risk (0 - 100)
    # e.g., vol >= 60% is max risk
    vol_risk = min(100.0, volatility * 100.0 * 1.5)
    
    # 2. Liquidity Risk (0 - 100)
    # Raw liquidity (L) ranges from 1e12 to 1e20 depending on token decimals
    # Let's log scale it. L = 1e15 is typical threshold
    if liquidity <= 0:
        liq_risk = 100.0
    else:
        log_liq = math.log10(liquidity)
        # Scale: log_liq >= 18 is very deep (0 risk), log_liq <= 12 is very shallow (100 risk)
        liq_risk = max(0.0, min(100.0, (18.0 - log_liq) * (100.0 / 6.0)))
        
    # 3. MEV Risk (0 - 100)
    # Higher fees and low liquidity increase sandwiching risk.
    mev_risk = min(100.0, (liq_risk * 0.7) + (fee / 100.0))
    
    # Combined weighted risk score
    score = (0.4 * vol_risk) + (0.4 * liq_risk) + (0.2 * mev_risk)
    return round(max(1.0, min(99.0, score)), 2)


def scan_arbitrage():
    """
    Background job: updates pool and reference prices, calculates swap opportunity and risk,
    stores in OpportunityHistory, and evaluates alert thresholds.
    """
    db = SessionLocal()
    try:
        active_pairs = db.query(ArbitragePair).filter(ArbitragePair.is_active == True).all()
        now = datetime.datetime.utcnow()
        
        for pair in active_pairs:
            pair_name = f"{pair.base}/{pair.quote}"
            
            # 1. Fetch live pool price
            fallback_price = 1.0025
            if pair_name == "ETH/BTC":
                fallback_price = 0.0525
            elif pair_name == "LINK/BTC":
                fallback_price = 0.00025
                
            pool_data = get_uniswap_pool_data(
                rpc_url=pair.rpc_url,
                pool_address=pair.pool_address,
                db=db,
                decimals_base=pair.decimals_base,
                decimals_quote=pair.decimals_quote,
                fallback_price=fallback_price
            )
            pool_price = pool_data["price"]
            
            # Save price to PriceHistory for future volatility calculation
            db_price = PriceHistory(pair=pair_name, price=pool_price, timestamp=now)
            db.add(db_price)
            
            # 2. Fetch Chainlink Reference price
            ref_price_base = get_chainlink_price(pair.chainlink_feed_base, pair.rpc_url)
            ref_price_quote = get_chainlink_price(pair.chainlink_feed_quote, pair.rpc_url)
            
            # Compute reference rate
            reference_price = ref_price_base / ref_price_quote
            
            # 3. Compute spread
            spread_pct = 100.0 * (pool_price - reference_price) / reference_price
            
            # 4. Swap simulation (default 1000 USD equivalent)
            swap_monto_usd = 1000.0
            
            # Amount in base tokens = swap_monto_usd / ref_price_base
            amount_in_base = swap_monto_usd / ref_price_base
            
            # Determine profitable swap direction
            # If pool_price > reference_price: selling base is profitable (sell base to get quote)
            # If pool_price < reference_price: buying base is profitable (sell quote to get base)
            if pool_price > reference_price:
                direction = "EURC_to_USDC" # Selling token0 for token1
                # Simulator returns quote received
                swap_sim = calculate_effective_price(
                    amount_in=amount_in_base,
                    direction=direction,
                    pool_data=pool_data,
                    decimals_base=pair.decimals_base,
                    decimals_quote=pair.decimals_quote
                )
                # Amount received in USD = amount_out * ref_price_quote
                amount_out_usd = swap_sim["amount_out"] * ref_price_quote
                gross_profit_usd = amount_out_usd - swap_monto_usd
            else:
                direction = "USDC_to_EURC" # Selling token1 for token0
                # Swap amount is in quote token
                amount_in_quote = swap_monto_usd / ref_price_quote
                swap_sim = calculate_effective_price(
                    amount_in=amount_in_quote,
                    direction=direction,
                    pool_data=pool_data,
                    decimals_base=pair.decimals_base,
                    decimals_quote=pair.decimals_quote
                )
                amount_out_usd = swap_sim["amount_out"] * ref_price_base
                gross_profit_usd = amount_out_usd - swap_monto_usd
                
            # 5. Gas calculation
            # Gas Limit 200k, gas price approx 30 gwei
            gas_price_gwei = 30
            gas_limit = 200000
            eth_price_usd = get_chainlink_price("ETH/USD", pair.rpc_url)
            
            # Gas cost in ETH = gas_limit * gas_price_gwei * 1e-9
            gas_cost_eth = gas_limit * gas_price_gwei * 1e-9
            gas_cost_usd = gas_cost_eth * eth_price_usd
            
            # Net profit after gas and pool fees
            net_profit_usd = gross_profit_usd - gas_cost_usd
            slippage_pct = swap_sim["price_impact"] * 100.0
            
            # 6. Risk and Volatility Score
            volatility = calculate_historical_volatility(db, pair_name)
            raw_liquidity = float(pool_data["liquidity"])
            risk_score = calculate_risk_score(volatility, raw_liquidity, pair.fee)
            
            # Is opportunity active? Profitable and exceeds threshold (0.1%)
            is_active = net_profit_usd > (swap_monto_usd * 0.001)
            
            # Save opportunity to history
            db_opp = OpportunityHistory(
                pair_id=pair.id,
                timestamp=now,
                pool_price=pool_price,
                reference_price=reference_price,
                spread_pct=spread_pct,
                slippage_pct=slippage_pct,
                gas_cost_usd=gas_cost_usd,
                net_profit_usd=net_profit_usd,
                is_active=is_active,
                risk_score=risk_score,
                liquidity_depth=raw_liquidity,
                volatility=volatility,
                details={
                    "direction": direction,
                    "gross_profit_usd": gross_profit_usd,
                    "fee_paid_usd": swap_sim["fee_paid"] * (ref_price_base if direction == "EURC_to_USDC" else ref_price_quote)
                }
            )
            db.add(db_opp)
            
            # 7. Evaluate Spread Alerts
            check_spread_alerts(db, pair_name, spread_pct, net_profit_usd)
            
        db.commit()
    except Exception as e:
        print(f"[Scheduler] Error running scan_arbitrage: {e}")
        db.rollback()
    finally:
        db.close()


def check_spread_alerts(db: Session, pair_name: str, spread_pct: float, net_profit_usd: float):
    """
    Evaluates active spread alert configurations for a pair.
    """
    alerts = db.query(AlertConfig).filter(
        AlertConfig.type == "spread",
        AlertConfig.target == pair_name.upper(),
        AlertConfig.is_active == True
    ).all()
    
    now = datetime.datetime.utcnow()
    one_hour_ago = now - datetime.timedelta(hours=1)
    
    abs_spread = abs(spread_pct) / 100.0 # threshold is stored as fraction (e.g. 0.005 for 0.5%)
    
    for cfg in alerts:
        triggered = False
        if cfg.direction == "above" and abs_spread >= cfg.threshold:
            triggered = True
        elif cfg.direction == "below" and abs_spread <= cfg.threshold:
            triggered = True
            
        if triggered:
            # Check if alert has been fired in the last hour to prevent spamming
            recent_log = db.query(AlertLog).filter(
                AlertLog.alert_id == cfg.id,
                AlertLog.timestamp >= one_hour_ago
            ).first()
            
            if not recent_log:
                msg = f"¡Alerta de spread! El spread de {pair_name} ({spread_pct:.3f}%) superó el umbral ({cfg.threshold * 100:.3f}%). Beneficio neto: ${net_profit_usd:.2f} USD."
                db_log = AlertLog(
                    alert_id=cfg.id,
                    message=msg,
                    triggered_value=spread_pct,
                    timestamp=now
                )
                db.add(db_log)
                print(f"[Alert] Triggered: {msg}")


def update_forex_rates():
    """
    Background job: Updates BRL and COP historical rate records from Yahoo Finance,
    then recalculates the Monte Carlo simulation to keep recommendations fresh.
    """
    db = SessionLocal()
    try:
        print("[Scheduler] Fetching daily Forex data from Yahoo Finance...")
        # Sync fiat pairs
        sync_exchange_rates(db, "USD/BRL")
        sync_exchange_rates(db, "USD/COP")
        
        # Recalculate Monte Carlo for both pairs to update simulation logs
        for pair in ["USD/BRL", "USD/COP"]:
            stats = get_stats(db, pair)
            
            # Perform moderate risk profile simulation
            res = run_monte_carlo_simulation(
                spot=stats["spot"],
                daily_drift=stats["daily_drift"],
                daily_vol=stats["daily_volatility"],
                horizon=30,
                num_sims=5000,
                operation="send",
                amount_usd=1000.0,
                risk_profile="moderate"
            )
            
            # Check if there is an alert configuration for this pair
            alerts = db.query(AlertConfig).filter(
                AlertConfig.type == "montecarlo",
                AlertConfig.target == pair.upper(),
                AlertConfig.is_active == True
            ).all()
            
            now = datetime.datetime.utcnow()
            one_hour_ago = now - datetime.timedelta(hours=1)
            
            for cfg in alerts:
                triggered = False
                val = res["expected_saving"]
                if cfg.direction == "above" and val >= cfg.threshold:
                    triggered = True
                elif cfg.direction == "change" and res["optimal_day"] > 0:
                    triggered = True
                    
                if triggered:
                    recent_log = db.query(AlertLog).filter(
                        AlertLog.alert_id == cfg.id,
                        AlertLog.timestamp >= one_hour_ago
                    ).first()
                    
                    if not recent_log:
                        msg = f"Forex {pair}: Simulación sugiere esperar {res['optimal_day']} días para operar. Ahorro estimado: ${val:.2f} USD."
                        db_log = AlertLog(
                            alert_id=cfg.id,
                            message=msg,
                            triggered_value=val,
                            timestamp=now
                        )
                        db.add(db_log)
                        print(f"[Alert] Triggered MC: {msg}")
                        
        db.commit()
    except Exception as e:
        print(f"[Scheduler] Error running update_forex_rates: {e}")
        db.rollback()
    finally:
        db.close()


def start_scheduler():
    """
    Initializes and starts the APScheduler background tasks.
    """
    # 1. Initialize Database values if empty
    init_db_data()
    
    # 2. Add jobs to scheduler
    # Scan arbitrage every 45 seconds
    scheduler.add_job(scan_arbitrage, 'interval', seconds=45, id='arbitrage_scan_job')
    
    # Sync exchange rates & run Monte Carlo every 6 hours
    scheduler.add_job(update_forex_rates, 'interval', hours=6, id='forex_sync_job')
    
    # Start
    scheduler.start()
    print("[Scheduler] Background jobs started. Scanning pools every 45 seconds.")
    
    # Run immediate scan on startup in background
    scheduler.add_job(scan_arbitrage, 'date', run_date=datetime.datetime.now())
    scheduler.add_job(update_forex_rates, 'date', run_date=datetime.datetime.now())

def stop_scheduler():
    scheduler.shutdown()
