import React, { useState } from "react";
import { api } from "../services/api";
import {
  BarChart3, RefreshCw, TrendingUp, Globe, AlertCircle,
  CheckCircle, DollarSign, Layers, Zap, Shield, ArrowRight, Percent
} from "lucide-react";

const PAIRS = ["SOL/USDC", "SOL/USDT", "USDT/USDC"];

export default function PoolComparatorPanel() {
  const [pair, setPair] = useState("SOL/USDC");
  const [amount, setAmount] = useState(1000);
  const [tickLower, setTickLower] = useState(-50000);
  const [tickUpper, setTickUpper] = useState(50000);
  const [currentTick, setCurrentTick] = useState(69300);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const runComparison = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.comparePools({
        pair,
        amount_usd: amount,
        tick_lower: tickLower,
        tick_upper: tickUpper,
        current_tick: currentTick,
      });
      setResult(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <BarChart3 size={20} style={{ color: "var(--accent-purple)" }} />
              Comparador de Pools — Raydium vs Orca
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
              Ecosistema Solana. Evalúa plataforma, divisa de compra y take-profit basado en score multi-factor.
            </p>
          </div>
          <button className="glow-btn btn-sm" onClick={runComparison} disabled={loading}
            style={{ background: "linear-gradient(135deg, var(--accent-purple), var(--accent-cyan))" }}>
            <BarChart3 size={14} className={loading ? "spin-animation" : ""} />
            {loading ? "Comparando..." : "Comparar"}
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.75rem" }}>
          <div>
            <label className="input-label">Par</label>
            <select className="input-glass" value={pair} onChange={e => setPair(e.target.value)}>
              {PAIRS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="input-label">Capital (USD)</label>
            <input className="input-glass" type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} min={10} />
          </div>
          <div>
            <label className="input-label">Tick Lower</label>
            <input className="input-glass" type="number" value={tickLower} onChange={e => setTickLower(Number(e.target.value))} />
          </div>
          <div>
            <label className="input-label">Tick Upper</label>
            <input className="input-glass" type="number" value={tickUpper} onChange={e => setTickUpper(Number(e.target.value))} />
          </div>
          <div>
            <label className="input-label">Current Tick</label>
            <input className="input-glass" type="number" value={currentTick} onChange={e => setCurrentTick(Number(e.target.value))} />
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {result && (
        <>
          <div className="glass-panel" style={{ borderLeft: `4px solid var(--success)` }}>
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <CheckCircle size={18} style={{ color: "var(--success)" }} />
              Recomendación
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1.5rem" }}>
              <div style={{ textAlign: "center", padding: "1rem", background: "rgba(255,255,255,0.03)", borderRadius: "12px" }}>
                <div style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Plataforma</div>
                <div style={{ fontSize: "1.8rem", fontWeight: 800, color: result.best_platform === "Raydium" ? "var(--accent-purple)" : "var(--accent-cyan)" }}>
                  {result.best_platform}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{result.pair}</div>
              </div>
              <div style={{ textAlign: "center", padding: "1rem", background: "rgba(255,255,255,0.03)", borderRadius: "12px" }}>
                <div style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Comprar con</div>
                <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--success)" }}>
                  {result.buy_currency.currency}
                </div>
                <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)", marginTop: "0.25rem" }}>
                  {result.buy_currency.reason}
                </div>
              </div>
              <div style={{ textAlign: "center", padding: "1rem", background: "rgba(255,255,255,0.03)", borderRadius: "12px" }}>
                <div style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Take-Profit en</div>
                <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--warning)" }}>
                  {result.take_profit_currency.currency}
                </div>
                <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)", marginTop: "0.25rem" }}>
                  {result.take_profit_currency.reason}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            {["raydium", "orca"].map(platform => {
              const p = result.platforms[platform];
              const isBest = (platform === "raydium" && result.best_platform === "Raydium") ||
                             (platform === "orca" && result.best_platform === "Orca");
              return (
                <div key={platform} className="glass-panel" style={{
                  border: isBest ? "1px solid var(--success)" : "none",
                }}>
                  <h4 style={{
                    fontSize: "1rem", color: "white", margin: "0 0 0.75rem 0",
                    display: "flex", alignItems: "center", gap: "0.4rem"
                  }}>
                    <Layers size={16} style={{ color: platform === "raydium" ? "var(--accent-purple)" : "var(--accent-cyan)" }} />
                    {platform === "raydium" ? "Raydium" : "Orca"}
                    {isBest && <Shield size={14} style={{ color: "var(--success)" }} />}
                  </h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontSize: "0.85rem" }}>
                    <ScoreBar label="Fee Tier" value={p.fee_score} max={25} color="var(--accent-cyan)" />
                    <ScoreBar label="Volumen 24h" value={p.volume_score} max={30} color="var(--success)" />
                    <ScoreBar label="TVL" value={p.tvl_score} max={20} color="var(--accent-purple)" />
                    <ScoreBar label="Price Impact" value={p.impact_score} max={15} color="var(--warning)" />
                    <ScoreBar label="Rango IL" value={p.il_score} max={10} color="var(--accent-pink)" />
                    <div style={{
                      marginTop: "0.5rem", padding: "0.5rem", borderRadius: "8px",
                      background: "rgba(255,255,255,0.03)", textAlign: "center"
                    }}>
                      <span style={{ color: "var(--text-muted)", fontSize: "0.7rem" }}>TOTAL </span>
                      <span style={{ fontSize: "1.3rem", fontWeight: 800, color: isBest ? "var(--success)" : "var(--text-secondary)" }}>
                        {p.total_score}
                      </span>
                      <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>/100</span>
                    </div>
                    <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.3rem" }}>
                      Fee: {p.fee_pct.toFixed(2)}% · TVL: ${(p.tvl_usd / 1e6).toFixed(1)}M · Vol: ${(p.volume_24h_usd / 1e6).toFixed(1)}M
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {result.math && (
            <div className="glass-panel">
              <h4 style={{ fontSize: "0.9rem", color: "var(--text-muted)", margin: 0 }}>
                Rango de precio: ${result.math.price_lower} — ${result.math.price_upper} (tick actual: {result.math.current_tick})
              </h4>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ScoreBar({ label, value, max, color }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
      <span style={{ color: "var(--text-muted)", width: 100, fontSize: "0.75rem" }}>{label}</span>
      <div style={{ flex: 1, height: 8, background: "rgba(255,255,255,0.06)", borderRadius: 4, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 4 }} />
      </div>
      <span style={{ color: "white", fontSize: "0.75rem", width: 30, textAlign: "right" }}>{value.toFixed(1)}</span>
    </div>
  );
}
