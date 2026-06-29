import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { RefreshCw, ShieldCheck, TrendingUp, Globe, Zap, Layers, BarChart3, Info } from "lucide-react";

const CHAIN_ICONS = {
  Ethereum: { color: "var(--accent-cyan)", icon: "⟠" },
  Solana: { color: "var(--accent-purple)", icon: "◎" },
  "BNB Chain": { color: "var(--warning)", icon: "◆" }
};

const CHAIN_DESCRIPTIONS = {
  Ethereum: "Ecosistema DeFi maduro, alta liquidez, mejores oráculos. Recomendado en entornos risk-off.",
  Solana: "Alta velocidad, bajas comisiones, creciente TVL. Ideal para arbitraje de alta frecuencia.",
  "BNB Chain": "Comisiones bajas, gran volumen en PancakeSwap, buena para arbitraje triangular."
};

export default function ChainSelectorPanel() {
  const [suggestion, setSuggestion] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchSuggestion = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetch("http://127.0.0.1:8000/api/chain-suggestion").then(r => r.json());
      setSuggestion(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuggestion();
  }, []);

  const chains = suggestion ? [
    { name: "Ethereum", score: suggestion.ethereum_score, ...CHAIN_ICONS.Ethereum },
    { name: "Solana", score: suggestion.solana_score, ...CHAIN_ICONS.Solana },
    { name: "BNB Chain", score: suggestion.bnb_score, ...CHAIN_ICONS["BNB Chain"] }
  ].sort((a, b) => b.score - a.score) : [];

  const scaleScore = (score) => Math.min(100, Math.max(0, (score + 1) * 50));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Layers size={20} style={{ color: "var(--accent-purple)" }} />
            Chain Selector — Recomendador de Red
          </h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
            Evalúa dominancia BTC/USDT, ratios ETH/BTC, SOL/BTC, BNB/BTC para recomendar la mejor red.
          </p>
        </div>
        <button className="glow-btn btn-sm" onClick={fetchSuggestion} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin-animation" : ""} />
          {loading ? "Evaluando..." : "Reevaluar"}
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem" }}>
          <Info size={16} /> {error}
        </div>
      )}

      {suggestion && (
        <>
          <div className="glass-panel" style={{ borderLeft: `4px solid ${CHAIN_ICONS[suggestion.recommended_chain]?.color || "var(--accent-cyan)"}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
              <div style={{ fontSize: "3rem" }}>{CHAIN_ICONS[suggestion.recommended_chain]?.icon || "?"}</div>
              <div style={{ flex: 1 }}>
                <div style={{ color: "var(--text-muted)", fontSize: "0.8rem", marginBottom: "0.25rem" }}>Red Recomendada</div>
                <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>
                  {suggestion.recommended_chain}
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginTop: "0.5rem" }}>
                  {CHAIN_DESCRIPTIONS[suggestion.recommended_chain]}
                </div>
              </div>
              <div style={{ textAlign: "center", padding: "0.5rem 1.5rem", background: "rgba(255,255,255,0.03)", borderRadius: "12px" }}>
                <div style={{ color: "var(--text-muted)", fontSize: "0.7rem" }}>Entorno</div>
                <span className={`badge ${suggestion.market_environment === "risk-off" ? "badge-warning" : "badge-success"}`} style={{ fontSize: "0.75rem", marginTop: "0.25rem" }}>
                  {suggestion.market_environment === "risk-off" ? "🛡️ Risk-Off" : "🚀 Risk-On"}
                </span>
              </div>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <BarChart3 size={18} style={{ color: "var(--accent-cyan)" }} />
              Scores por Cadena
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
              {chains.map((chain, i) => {
                const scaled = scaleScore(chain.score);
                return (
                  <div key={chain.name} className="glass-panel" style={{
                    padding: "1.25rem",
                    borderLeft: i === 0 ? `4px solid ${chain.color}` : "4px solid transparent",
                    background: i === 0 ? "rgba(255,255,255,0.02)" : undefined
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span style={{ fontSize: "1.5rem" }}>{chain.icon}</span>
                        <span style={{ color: "white", fontWeight: 700, fontSize: "1rem" }}>{chain.name}</span>
                      </div>
                      {i === 0 && <span className="badge badge-success" style={{ fontSize: "0.6rem" }}>TOP</span>}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <div style={{ flex: 1, height: 8, background: "rgba(255,255,255,0.05)", borderRadius: 4, overflow: "hidden" }}>
                        <div style={{ width: `${scaled}%`, height: "100%", background: `linear-gradient(90deg, ${chain.color}, var(--accent-cyan))`, borderRadius: 4, transition: "width 0.5s ease" }} />
                      </div>
                      <span style={{ color: chain.color, fontWeight: 700, fontFamily: "monospace", fontSize: "0.9rem" }}>{chain.score.toFixed(4)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Globe size={18} style={{ color: "var(--warning)" }} />
              Indicadores de Mercado
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>BTC Dominance</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--warning)" }}>{suggestion.btc_dominance.toFixed(1)}%</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>USDT Dominance</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--success)" }}>{suggestion.usdt_dominance.toFixed(1)}%</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>ETH/BTC</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent-cyan)" }}>{suggestion.eth_btc_ratio.toFixed(5)}</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>SOL/BTC</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent-purple)" }}>{suggestion.sol_btc_ratio.toFixed(6)}</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>BNB/BTC</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--warning)" }}>{suggestion.bnb_btc_ratio.toFixed(6)}</div>
              </div>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <TrendingUp size={18} style={{ color: "var(--accent-pink)" }} />
              Cambios en 7 Días
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
              {[
                { label: "ETH/BTC 7d", value: suggestion.eth_btc_change_7d, color: "var(--accent-cyan)" },
                { label: "SOL/BTC 7d", value: suggestion.sol_btc_change_7d, color: "var(--accent-purple)" },
                { label: "BNB/BTC 7d", value: suggestion.bnb_btc_change_7d, color: "var(--warning)" }
              ].map(item => (
                <div key={item.label} style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{item.label}</div>
                  <div style={{ fontSize: "1.2rem", fontWeight: 700, color: item.value >= 0 ? "var(--success)" : "var(--danger)" }}>
                    {item.value >= 0 ? "+" : ""}{item.value.toFixed(2)}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
