import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { DollarSign, RefreshCw, AlertTriangle, ShieldCheck, PieChart as PieIcon, TrendingUp, Info } from "lucide-react";

const COLORS = ["#00f2fe", "#8b5cf6", "#ec4899", "#10b981", "#f59e0b", "#3b82f6", "#06b6d4", "#f87171"];

export default function CapitalAllocationPanel() {
  const [capital, setCapital] = useState(10000);
  const [stopLossPct, setStopLossPct] = useState(2.0);
  const [maxExposure, setMaxExposure] = useState(0.4);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchAllocation = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api.getCapitalAllocation(capital, stopLossPct, maxExposure);
      setData(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllocation();
  }, []);

  const pieData = data?.recommendations?.map((r, i) => ({
    name: r.name.length > 25 ? r.name.slice(0, 25) + "..." : r.name,
    value: r.allocated_amount,
    originalName: r.name,
    color: COLORS[i % COLORS.length]
  })) || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <DollarSign size={20} style={{ color: "var(--accent-pink)" }} />
          Asignación de Capital — Markowitz & CVaR
        </h3>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: 0 }}>
          Optimización mean-variance con Projected Gradient Descent. Asigna capital entre oportunidades de arbitraje triangular y conversión FX.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
          <div>
            <label className="input-label">Capital Total (USD)</label>
            <input className="input-glass" type="number" value={capital} onChange={e => setCapital(Number(e.target.value))} min={100} step={1000} />
          </div>
          <div>
            <label className="input-label">Stop-Loss Diario (%)</label>
            <input className="input-glass" type="number" value={stopLossPct} onChange={e => setStopLossPct(Number(e.target.value))} min={0.1} max={10} step={0.1} />
          </div>
          <div>
            <label className="input-label">Exposición Máx por Asset</label>
            <input className="input-glass" type="number" value={maxExposure} onChange={e => setMaxExposure(Number(e.target.value))} min={0.05} max={1} step={0.05} />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="glow-btn" onClick={fetchAllocation} disabled={loading} style={{ width: "100%" }}>
              {loading ? <RefreshCw size={16} className="spin-animation" /> : <RefreshCw size={16} />}
              {loading ? "Calculando..." : "Recalcular"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {data && (
        <>
          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <ShieldCheck size={18} style={{ color: "var(--accent-cyan)" }} />
              Resumen del Portfolio
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "1rem" }}>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Capital Total</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "white" }}>${data.total_capital.toLocaleString()}</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Asignado</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--success)" }}>${data.allocated_capital.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Cash Reservado</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--warning)" }}>${data.cash_reserved.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Retorno Esperado</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--accent-cyan)" }}>{data.expected_portfolio_return.toFixed(2)}%</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Volatilidad Portfolio</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--accent-purple)" }}>{data.portfolio_volatility.toFixed(2)}%</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>CVaR 95%</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--accent-pink)" }}>{data.portfolio_cvar_95.toFixed(2)}%</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Stop-Loss Diario</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--danger)" }}>${data.daily_stop_loss_usd.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
              </div>
            </div>
          </div>

          {pieData.length > 0 && (
            <div className="glass-panel">
              <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <PieIcon size={18} style={{ color: "var(--accent-purple)" }} />
                Distribución de Capital
              </h3>
              <div style={{ display: "flex", justifyContent: "center", height: 280 }}>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={3} dataKey="value" nameKey="name">
                      {pieData.map((entry, index) => (
                        <Cell key={index} fill={entry.color} stroke="rgba(255,255,255,0.05)" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: "rgba(10,15,30,0.95)", border: "1px solid var(--border-glass)", borderRadius: "8px", fontSize: "0.75rem" }}
                      formatter={(value, name) => [`$${value.toLocaleString(undefined, { minimumFractionDigits: 2 })}`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="glass-panel" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "1.5rem 1.5rem 0.5rem 1.5rem" }}>
              <h3 style={{ fontSize: "1.1rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <TrendingUp size={18} style={{ color: "var(--accent-pink)" }} />
                Recomendaciones Detalladas
              </h3>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="pool-table">
                <thead>
                  <tr>
                    <th>Oportunidad</th>
                    <th>Tipo</th>
                    <th>Retorno Esp.</th>
                    <th>CVaR 95%</th>
                    <th>Peso</th>
                    <th>Monto Asignado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recommendations.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: "2rem", textAlign: "center", color: "var(--text-muted)" }}>
                        No hay recomendaciones de asignación disponibles.
                      </td>
                    </tr>
                  ) : (
                    data.recommendations.map((rec, i) => (
                      <tr key={i}>
                        <td style={{ color: "white", fontWeight: 600 }}>{rec.name}</td>
                        <td>
                          <span className={`badge ${rec.type === "triangular" ? "badge-info" : "badge-success"}`} style={{ fontSize: "0.65rem" }}>
                            {rec.type === "triangular" ? "Triangular" : "Conversión"}
                          </span>
                        </td>
                        <td style={{ color: "var(--success)", fontWeight: 600 }}>{rec.expected_return.toFixed(3)}%</td>
                        <td style={{ color: "var(--accent-pink)" }}>{rec.risk_cvar_95.toFixed(2)}%</td>
                        <td>{(rec.allocated_weight * 100).toFixed(1)}%</td>
                        <td style={{ color: "var(--accent-cyan)", fontWeight: 600 }}>${rec.allocated_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {data.recommendations.length > 0 && (
              <div style={{ padding: "1rem 1.5rem 1.5rem 1.5rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {data.recommendations.map((rec, i) => (
                  <div key={i} style={{ display: "flex", gap: "0.5rem", fontSize: "0.8rem", color: "var(--text-secondary)", padding: "0.5rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px" }}>
                    <Info size={14} style={{ color: "var(--accent-cyan)", flexShrink: 0, marginTop: "0.15rem" }} />
                    <span><strong style={{ color: "white" }}>{rec.name}</strong>: {rec.reason}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
