import React, { useState } from "react";
import { api } from "../services/api";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { RefreshCw, ArrowRight, Globe, TrendingUp, AlertCircle, CheckCircle, DollarSign } from "lucide-react";

const ROUTE_NAMES = {
  direct: "Ruta Directa Fiat",
  usdt: "Ruta Stablecoin (USDT)",
  bnb: "Ruta Crypto Volátil (BNB)"
};

export default function ConversionOptimizer() {
  const [source, setSource] = useState("BRL");
  const [target, setTarget] = useState("COP");
  const [amount, setAmount] = useState(10000);
  const [horizon, setHorizon] = useState(30);
  const [riskProfile, setRiskProfile] = useState("moderate");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const runOptimization = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.optimizeConversion({
        source, target, amount, horizon, risk_profile: riskProfile
      });
      setResult(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const getRouteColor = (key) => {
    switch (key) {
      case "direct": return "var(--accent-cyan)";
      case "usdt": return "var(--success)";
      case "bnb": return "var(--accent-purple)";
      default: return "var(--text-secondary)";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Globe size={20} style={{ color: "var(--success)" }} />
          Optimizador de Conversión BRL ↔ COP
        </h3>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: 0 }}>
          Simulación Monte Carlo multivariable con 3 rutas: fiat directo, stablecoin (USDT) y crypto volátil (BNB).
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "1rem" }}>
          <div>
            <label className="input-label">Desde</label>
            <select className="input-glass" value={source} onChange={e => setSource(e.target.value)}>
              <option value="BRL">BRL (Real Brasileño)</option>
              <option value="COP">COP (Peso Colombiano)</option>
            </select>
          </div>
          <div>
            <label className="input-label">Hacia</label>
            <select className="input-glass" value={target} onChange={e => setTarget(e.target.value)}>
              <option value="COP">COP (Peso Colombiano)</option>
              <option value="BRL">BRL (Real Brasileño)</option>
            </select>
          </div>
          <div>
            <label className="input-label">Monto ({source})</label>
            <input className="input-glass" type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} min={100} step={1000} />
          </div>
          <div>
            <label className="input-label">Horizonte (días)</label>
            <input className="input-glass" type="number" value={horizon} onChange={e => setHorizon(Number(e.target.value))} min={1} max={90} />
          </div>
          <div>
            <label className="input-label">Perfil de Riesgo</label>
            <select className="input-glass" value={riskProfile} onChange={e => setRiskProfile(e.target.value)}>
              <option value="conservative">Conservador</option>
              <option value="moderate">Moderado</option>
              <option value="aggressive">Agresivo</option>
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="glow-btn" onClick={runOptimization} disabled={loading} style={{ width: "100%" }}>
              {loading ? <RefreshCw size={16} className="spin-animation" /> : <TrendingUp size={16} />}
              {loading ? "Optimizando..." : "Optimizar"}
            </button>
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
          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <CheckCircle size={18} style={{ color: "var(--success)" }} />
              Mejor Ruta: <span style={{ color: "var(--success)" }}>{result.routes[result.best_route].name}</span>
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem" }}>
              <div className="glass-panel" style={{ padding: "0.75rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Monto Original</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "white" }}>{amount.toLocaleString()} {source}</div>
              </div>
              <div className="glass-panel" style={{ padding: "0.75rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Equivalente USD</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent-cyan)" }}>${result.amount_usd_initial.toFixed(2)}</div>
              </div>
              <div className="glass-panel" style={{ padding: "0.75rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Día Óptimo</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--warning)" }}>{result.routes[result.best_route].optimal_day}</div>
              </div>
              <div className="glass-panel" style={{ padding: "0.75rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Ahorro Esperado</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--success)" }}>${result.routes[result.best_route].expected_saving.toFixed(2)}</div>
              </div>
              <div className="glass-panel" style={{ padding: "0.75rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>CVaR 95%</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent-pink)" }}>{result.routes[result.best_route].cvar_95.toFixed(2)}%</div>
              </div>
              <div className="glass-panel" style={{ padding: "0.75rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Recomendación</div>
                <div style={{ fontSize: "1rem", fontWeight: 700, color: result.routes[result.best_route].recommendation === "Ejecutar ahora" ? "var(--success)" : "var(--warning)" }}>
                  {result.routes[result.best_route].recommendation}
                </div>
              </div>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <TrendingUp size={18} style={{ color: "var(--accent-cyan)" }} />
              Comparación de Rutas — Costo Promedio por Día
            </h3>
            <div style={{ width: "100%", height: 300 }}>
              <ResponsiveContainer>
                <LineChart margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="day" stroke="var(--text-muted)" fontSize={12} domain={[0, 'dataMax']} allowDataOverflow />
                  <YAxis stroke="var(--text-muted)" fontSize={12} tickFormatter={v => `$${v.toFixed(0)}`} />
                  <Tooltip
                    contentStyle={{ background: "rgba(10,15,30,0.95)", border: "1px solid var(--border-glass)", borderRadius: "8px", fontSize: "0.75rem" }}
                    formatter={(value, name) => [`$${Number(value).toFixed(2)}`, name]}
                  />
                  <Legend
                    formatter={(value) => {
                      const key = value === "cost_direct" ? "direct" : value === "cost_usdt" ? "usdt" : "bnb";
                      return ROUTE_NAMES[key] || value;
                    }}
                  />
                  {["direct", "usdt", "bnb"].map(key => (
                    <Line
                      key={key}
                      type="monotone"
                      data={result.routes[key].daily_summary.map((d, i) => ({ ...d, day: i, [`cost_${key}`]: d.cost_mean }))}
                      dataKey={`cost_${key}`}
                      stroke={getRouteColor(key)}
                      strokeWidth={key === result.best_route ? 2.5 : 1}
                      strokeDasharray={key === result.best_route ? "none" : "3 3"}
                      dot={false}
                      name={`cost_${key}`}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(350px, 1fr))", gap: "1.5rem" }}>
            {["direct", "usdt", "bnb"].map(key => (
              <div key={key} className={`glass-panel ${key === result.best_route ? "" : ""}`}
                style={{ borderLeft: key === result.best_route ? `4px solid ${getRouteColor(key)}` : "4px solid transparent" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ color: "white", fontWeight: 600, fontSize: "0.95rem" }}>
                    {ROUTE_NAMES[key]}
                  </span>
                  {key === result.best_route && (
                    <span className="badge badge-success" style={{ fontSize: "0.6rem" }}>Mejor</span>
                  )}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", fontSize: "0.8rem" }}>
                  <div style={{ color: "var(--text-muted)" }}>Costo Actual:</div>
                  <div style={{ color: "white", fontWeight: 600, textAlign: "right" }}>${result.routes[key].current_cost.toFixed(2)}</div>
                  <div style={{ color: "var(--text-muted)" }}>Costo Esperado:</div>
                  <div style={{ color: "var(--accent-cyan)", fontWeight: 600, textAlign: "right" }}>${result.routes[key].expected_cost.toFixed(2)}</div>
                  <div style={{ color: "var(--text-muted)" }}>Día Óptimo:</div>
                  <div style={{ color: "var(--warning)", fontWeight: 600, textAlign: "right" }}>{result.routes[key].optimal_day}</div>
                  <div style={{ color: "var(--text-muted)" }}>Ahorro:</div>
                  <div style={{ color: "var(--success)", fontWeight: 600, textAlign: "right" }}>${result.routes[key].expected_saving.toFixed(2)}</div>
                  <div style={{ color: "var(--text-muted)" }}>CVaR 95%:</div>
                  <div style={{ color: "var(--accent-pink)", fontWeight: 600, textAlign: "right" }}>{result.routes[key].cvar_95.toFixed(2)}%</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
