import requests

def test_fetch(symbol):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=3mo"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
    }
    response = requests.get(url, headers=headers)
    print(f"Symbol: {symbol}, Status Code: {response.status_code}")
    if response.status_code == 200:
        data = response.json()
        result = data.get("chart", {}).get("result", [])
        if result:
            timestamps = result[0].get("timestamp", [])
            indicators = result[0].get("indicators", {}).get("quote", [{}])[0]
            close_prices = indicators.get("close", [])
            print(f"Fetched {len(timestamps)} data points. First price: {close_prices[0] if close_prices else None}, Last price: {close_prices[-1] if close_prices else None}")
        else:
            print("No result found in chart response.")
    else:
        print("Error response text:", response.text[:200])

if __name__ == "__main__":
    test_fetch("USDBRL=X")
    test_fetch("USDCOP=X")
