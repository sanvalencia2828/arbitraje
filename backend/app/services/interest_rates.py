import requests
import re
import datetime
from sqlalchemy.orm import Session
from ..models import InterestRateCache

FALLBACK_RATES = {
    "BRL": {"rate": 14.40, "source": "Fallback (último valor conocido)"},
    "COP": {"rate": 11.25, "source": "Fallback (último valor conocido)"}
}

BCB_API_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1178/dados/ultimos/1?formato=json"
TRADINGECONOMICS_URL = "https://tradingeconomics.com/colombia/interest-rate"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept": "application/json, text/html"
}

def fetch_selic():
    try:
        resp = requests.get(BCB_API_URL, headers=HEADERS, timeout=10)
        if resp.status_code == 200:
            data = resp.json()
            if data and len(data) > 0:
                valor_str = str(data[0].get("valor", "0")).replace(",", ".")
                rate = float(valor_str)
                return rate, "Banco Central do Brasil (BCB - Selic Meta)"
    except Exception as e:
        print(f"[interest_rates] BCB API error: {e}")
    return None

def fetch_colombia_rate():
    try:
        resp = requests.get(TRADINGECONOMICS_URL, headers=HEADERS, timeout=15)
        if resp.status_code == 200:
            html = resp.text
            for m in re.finditer(r'(\d+[.,]\d+)\s*%', html[:100000]):
                val = float(m.group(1).replace(',', '.'))
                if 1.0 <= val <= 100.0:
                    ctx_before = html[max(0, m.start()-80):m.start()].lower()
                    if any(kw in ctx_before for kw in ['policy rate', 'interest rate', 'unchanged at', 'kept its']):
                        return val, "Trading Economics"
            for m in re.finditer(r'(\d+[.,]\d+)\s*%', html[:100000]):
                val = float(m.group(1).replace(',', '.'))
                if 1.0 <= val <= 30.0:
                    return val, "Trading Economics"
    except Exception as e:
        print(f"[interest_rates] Trading Economics error: {e}")

    return None

def get_interest_rates(db: Session, force_refresh: bool = False):
    now = datetime.datetime.utcnow()
    rates = {}

    for currency in ["BRL", "COP"]:
        cached = db.query(InterestRateCache).filter(InterestRateCache.currency == currency).first()

        if cached and not force_refresh:
            age = (now - cached.fetched_at).total_seconds()
            if age < 86400:
                rates[currency] = {
                    "rate": cached.rate,
                    "source": cached.source,
                    "fetched_at": cached.fetched_at.isoformat(),
                    "age_hours": round(age / 3600, 1)
                }
                continue

        if currency == "BRL":
            result = fetch_selic()
        else:
            result = fetch_colombia_rate()

        if result:
            rate, source = result
        else:
            fallback = FALLBACK_RATES[currency]
            rate = fallback["rate"]
            source = fallback["source"]

        if cached:
            cached.rate = rate
            cached.source = source
            cached.fetched_at = now
        else:
            db.add(InterestRateCache(currency=currency, rate=rate, source=source, fetched_at=now))
        db.commit()

        rates[currency] = {
            "rate": rate,
            "source": source,
            "fetched_at": now.isoformat(),
            "age_hours": 0.0
        }

    return rates
