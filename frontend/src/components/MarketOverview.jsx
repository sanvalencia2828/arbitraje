import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { RefreshCw, TrendingUp, Globe, Database, ArrowUp, ArrowDown } from "lucide-react";

export default function MarketOverview() {
  const [pairs, setPairs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchPairs = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.getMarketPairs();
      setPairs(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPairs();
    const interval = setInterval(fetchPairs, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Globe size={20} style={{ color: "var(--accent-cyan)" }} />
            Mercados Monitoreados
          </h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
            Precios en tiempo real con actualización automática cada 15s.
          </p>
        </div>
        <button className="glow-btn btn-sm" onClick={fetchPairs} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin-animation" : ""} />
          {loading ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem" }}>
          <TrendingUp size={16} /> {error}
        </div>
      )}

      <div className="glass-panel" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table className="pool-table">
            <thead>
              <tr>
                <th>Par</th>
                <th>Fuente</th>
                <th>Precio</th>
                <th>Bid</th>
                <th>Ask</th>
                <th>Spread</th>
                <th>Cambio 24h</th>
              </tr>
            </thead>
            <tbody>
              {pairs.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: "2rem", textAlign: "center", color: "var(--text-muted)" }}>
                    No hay datos de mercado disponibles.{loading ? " Cargando..." : ""}
                  </td>
                </tr>
              ) : (
                pairs.map((pair, i) => {
                  const change = pair.change_24h;
                  const isPositive = change > 0;
                  return (
                    <tr key={i} className="market-pair-row">
                      <td style={{ color: "white", fontWeight: 600 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                          <Database size={14} style={{ color: pair.source?.toLowerCase().includes("uniswap") ? "var(--accent-pink)" : pair.source?.toLowerCase().includes("binance") ? "var(--warning)" : "var(--accent-cyan)" }} />
                          {pair.pair}
                        </div>
                      </td>
                      <td style={{ fontSize: "0.8rem" }}>{pair.source}</td>
                      <td style={{ color: "var(--accent-cyan)", fontWeight: 600, fontFamily: "monospace" }}>
                        {pair.price?.toFixed(pair.price < 10 ? 6 : pair.price < 1000 ? 4 : 2)}
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{pair.bid?.toFixed(pair.bid < 10 ? 6 : 2)}</td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{pair.ask?.toFixed(pair.ask < 10 ? 6 : 2)}</td>
                      <td>
                        <span className={`badge ${pair.spread_pct > 0.5 ? "badge-danger" : pair.spread_pct > 0.1 ? "badge-warning" : "badge-success"}`} style={{ fontSize: "0.65rem" }}>
                          {pair.spread_pct?.toFixed(3)}%
                        </span>
                      </td>
                      <td>
                        {change !== undefined ? (
                          <span style={{ color: isPositive ? "var(--success)" : "var(--danger)", display: "flex", alignItems: "center", gap: "0.2rem", fontWeight: 600, fontSize: "0.85rem" }}>
                            {isPositive ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                            {Math.abs(change).toFixed(2)}%
                          </span>
                        ) : (
                          <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>---</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
