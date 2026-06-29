import numpy as np
from sqlalchemy.orm import Session
from ..models import ExchangeRateHistory
from .exchange_rate import sync_exchange_rates

def get_market_sentiment(db: Session):
    """
    Analyzes WTI Crude Oil (CL=F) and EURC/USD (EURCUSD) trends to build qualitative sentiment
    signals for COP and BRL.
    """
    # 1. Sync rates first
    sync_exchange_rates(db, "CL=F", days=60)
    sync_exchange_rates(db, "EURCUSD", days=60)
    
    # 2. Process WTI Oil (CL=F) for COP
    oil_rates = db.query(ExchangeRateHistory).filter(
        ExchangeRateHistory.pair == "CL=F"
    ).order_by(ExchangeRateHistory.date.desc()).limit(60).all()
    
    if len(oil_rates) >= 50:
        oil_rates.reverse() # chronological
        oil_prices = np.array([r.rate for r in oil_rates])
        current_oil = float(oil_prices[-1])
        
        # Calculate MA50
        ma50 = float(np.mean(oil_prices[-50:]))
        
        # Calculate MA50 of 5 days ago to get the slope
        ma50_prev = float(np.mean(oil_prices[-55:-5])) if len(oil_prices) >= 55 else ma50 * 0.999
        slope = ma50 - ma50_prev
        
        # Determine COP signal
        if current_oil > ma50 and slope > 0:
            cop_status = "strong"
            cop_badge = "COP fuerte por petróleo alto"
            cop_message = "Entorno alcista del crudo (WTI > MA50). El COP tiende a fortalecerse, comprar COP es más costoso hoy. Sugerencia: esperar corrección del crudo."
        elif current_oil < ma50 and slope < 0:
            cop_status = "weak"
            cop_badge = "COP débil por petróleo bajo"
            cop_message = "Petróleo a la baja (WTI < MA50). Presión de devaluación para el COP. Momento favorable para remesas (comprar COP barato)."
        else:
            cop_status = "neutral"
            cop_badge = "Petróleo neutral (Estable)"
            cop_message = "Petróleo WTI operando en rangos promedio. La influencia en el COP es neutral. Seguir indicador cuantitativo."
    else:
        # Fallback if DB is empty
        current_oil = 76.5
        ma50 = 75.0
        slope = 0.2
        cop_status = "strong"
        cop_badge = "COP fuerte por petróleo alto (Simulado)"
        cop_message = "Petróleo WTI en tendencia alcista simulada. El COP se fortalece. Enviar COP puede ser costoso."

    # 3. Process EURCUSD for BRL
    eurc_rates = db.query(ExchangeRateHistory).filter(
        ExchangeRateHistory.pair == "EURCUSD"
    ).order_by(ExchangeRateHistory.date.desc()).limit(10).all()
    
    if len(eurc_rates) >= 5:
        eurc_rates.reverse()
        eurc_prices = np.array([r.rate for r in eurc_rates])
        current_eurc = float(eurc_prices[-1])
        
        # Check trend: price today vs 3 days ago
        trend = current_eurc - float(eurc_prices[-4]) if len(eurc_prices) >= 4 else 0.0001
        
        # Determine BRL signal
        if current_eurc > 1.005 and trend > 0:
            brl_status = "opportunity"
            brl_badge = "EURC fuerte favorece BRL"
            brl_message = "EURC en prima alcista (>1.005). Mayor apetito por riesgo y flujos de capital apoyan la compra de BRL. Oportunidad de envío."
        elif current_eurc < 0.995 and trend < 0:
            brl_status = "risk"
            brl_badge = "EURC débil presiona BRL"
            brl_message = "EURC por debajo de la paridad en caída. Fuga de riesgo global, presiones bajistas para BRL. Minimizar exposición."
        else:
            brl_status = "neutral"
            brl_badge = "EURC neutral (Paridad)"
            brl_message = "EURC/USDC operando cerca de la paridad 1:1. El impacto en BRL es neutral. Seguir optimizador cuantitativo."
    else:
        # Fallback
        current_eurc = 1.007
        brl_status = "opportunity"
        brl_badge = "EURC fuerte favorece BRL (Simulado)"
        brl_message = "EURC/USDC operando en prima alcista simulada. Favorable para BRL."

    return {
        "cop": {
            "status": cop_status,
            "badge": cop_badge,
            "message": cop_message,
            "price": current_oil,
            "ma50": ma50,
            "slope": "positive" if slope > 0 else "negative"
        },
        "brl": {
            "status": brl_status,
            "badge": brl_badge,
            "message": brl_message,
            "price": current_eurc,
            "deviation_pips": int((current_eurc - 1.0) * 10000)
        }
    }
