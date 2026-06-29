import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { RefreshCw, TrendingUp, Globe, AlertTriangle, ShieldCheck, Activity } from "lucide-react";

const SENTIMENT_META = {
  brl: { label: "USD/BRL", color: "var(--success)", icon: "🇧🇷" },
  cop: { label: "USD/COP", color: "var(--accent-purple)", icon: "🇨🇴" },
  eurc: { label: "EURC/USDC", color: "var(--accent-cyan)", icon: "💶" },
  oil: { label: "Petróleo WTI", color: "var(--warning)", icon: "🛢️" }
};

const STATUS_META = {
  strong: { badge: "badge-danger", label: "Fuerte" },
  weak: { badge: "badge-success", label: "Débil" },
  opportunity: { badge: "badge-success", label: "Oportunidad" },
  risk: { badge: "badge-danger", label: "Riesgo" },
  normal: { badge: "badge-info", label: "Normal" }
};

export default function SentimentPanel() {
  const [sentiment, setSentiment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchSentiment = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.getMarketSentiment();
      setSentiment(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSentiment();
    const interval = setInterval(fetchSentiment, 30000);
    return () => clearInterval(interval);
  }, []);

  const getValueColor = (key) => {
    if (!sentiment) return "var(--text-muted)";
    const s = sentiment[key];
    if (!s) return "var(--text-muted)";
    if (s.slope === "positive") return "var(--success)";
    if (s.slope === "negative") return "var(--danger)";
    return "var(--text-secondary)";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Activity size={20} style={{ color: "var(--accent-pink)" }} />
            Sentimiento de Mercado
          </h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
            Análisis de tendencia y señales para los activos monitoreados. Actualización cada 30s.
          </p>
        </div>
        <button className="glow-btn btn-sm" onClick={fetchSentiment} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin-animation" : ""} />
          {loading ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem" }}>
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {!sentiment && !error && (
        <div className="glass-panel" style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
          <Activity size={32} style={{ opacity: 0.3, marginBottom: "0.5rem" }} />
          <div>Cargando datos de sentimiento...</div>
        </div>
      )}

      {sentiment && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: "1.5rem" }}>
          {Object.entries(SENTIMENT_META).map(([key, meta]) => {
            const s = sentiment[key];
            if (!s) return null;
            const statusInfo = STATUS_META[s.status] || STATUS_META.normal;
            return (
              <div key={key} className="glass-panel" style={{ borderLeft: `4px solid ${meta.color}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ fontSize: "1.5rem" }}>{meta.icon}</span>
                    <div>
                      <div style={{ color: "white", fontWeight: 700, fontSize: "1.1rem" }}>{meta.label}</div>
                      <div style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Slope: {s.slope}</div>
                    </div>
                  </div>
                  <span className={`badge ${statusInfo.badge}`} style={{ fontSize: "0.65rem" }}>
                    {statusInfo.label}
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", fontSize: "0.9rem" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Precio</span>
                    <span style={{ color: "white", fontWeight: 700, fontFamily: "monospace", fontSize: "1.3rem" }}>
                      {key === "brl" || key === "eurc" ? s.price?.toFixed(4) : key === "cop" ? s.price?.toFixed(2) : `$${s.price?.toFixed(2)}`}
                    </span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem", textAlign: "right" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Tendencia</span>
                    <span style={{ color: getValueColor(key), fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "0.3rem" }}>
                      {s.slope === "positive" ? <TrendingUp size={18} /> : s.slope === "negative" ? <TrendingUp size={18} style={{ transform: "rotate(180deg)" }} /> : null}
                      {s.slope === "positive" ? "Alcista" : s.slope === "negative" ? "Bajista" : "Neutral"}
                    </span>
                  </div>
                </div>

                <div style={{ marginTop: "1rem", fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.4 }}>
                  <div style={{ marginBottom: "0.4rem" }}>
                    <span className={`badge ${statusInfo.badge}`} style={{ fontSize: "0.6rem", marginRight: "0.5rem" }}>
                      {s.badge || s.status}
                    </span>
                    <span>{s.message}</span>
                  </div>
                  {s.price_ma && (
                    <div style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
                      MA (20): {key === "cop" ? s.price_ma?.toFixed(2) : s.price_ma?.toFixed(4)} | 
                      Desviación: {s.deviation_pips !== undefined ? `${s.deviation_pips >= 0 ? "+" : ""}${s.deviation_pips?.toFixed(1)} pips` : `${s.deviation_pct?.toFixed(2)}%`}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
