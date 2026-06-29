import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, BarChart, Bar } from "recharts";
import { DollarSign, RefreshCw, TrendingUp, Globe, AlertCircle, CheckCircle, Landmark, ArrowRight, Database } from "lucide-react";

export default function LendingOptimizer() {
  const [loanAmount, setLoanAmount] = useState(10000000);
  const [loanTerm, setLoanTerm] = useState(30);
  const [brlRate, setBrlRate] = useState(14.25);
  const [copRate, setCopRate] = useState(9.50);
  const [riskProfile, setRiskProfile] = useState("moderate");
  const [horizon, setHorizon] = useState(60);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [realRates, setRealRates] = useState(null);
  const [ratesLoading, setRatesLoading] = useState(true);

  useEffect(() => {
    fetchRealRates();
  }, []);

  const fetchRealRates = async () => {
    setRatesLoading(true);
    try {
      const rates = await api.getInterestRates();
      setRealRates(rates);
      if (rates.BRL) setBrlRate(rates.BRL.rate);
      if (rates.COP) setCopRate(rates.COP.rate);
    } catch (e) {
      console.error("Error fetching real interest rates:", e);
    } finally {
      setRatesLoading(false);
    }
  };

  const runOptimization = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.optimizeLending({
        loan_amount_cop: loanAmount,
        loan_term_days: loanTerm,
        brl_interest_rate: brlRate / 100,
        cop_interest_rate: copRate / 100,
        risk_profile: riskProfile,
        horizon: horizon
      });
      setResult(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const formatCOP = (v) => `$${Number(v).toLocaleString("es-CO")} COP`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Landmark size={20} style={{ color: "var(--warning)" }} />
              Optimizador de Préstamos BRL vs COP
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
              Simulación Monte Carlo para determinar la moneda y el momento óptimo para solicitar un préstamo entre BRL y COP.
            </p>
          </div>
          <button className="glow-btn btn-sm" onClick={fetchRealRates} disabled={ratesLoading}
            style={{ background: "linear-gradient(135deg, var(--success), var(--accent-cyan))" }}>
            <RefreshCw size={14} className={ratesLoading ? "spin-animation" : ""} />
            {ratesLoading ? "Cargando..." : "Tasas Reales"}
          </button>
        </div>

        {realRates && (
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", fontSize: "0.75rem", color: "var(--text-muted)", padding: "0.5rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
              <Database size={12} style={{ color: "var(--success)" }} />
              BRL Selic: <strong style={{ color: "var(--success)" }}>{realRates.BRL?.rate.toFixed(2)}%</strong>
              <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>({realRates.BRL?.source})</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
              <Database size={12} style={{ color: "var(--accent-cyan)" }} />
              COP Tasa: <strong style={{ color: "var(--accent-cyan)" }}>{realRates.COP?.rate.toFixed(2)}%</strong>
              <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>({realRates.COP?.source})</span>
            </span>
            {realRates.BRL?.age_hours > 0 && (
              <span style={{ color: realRates.BRL.age_hours > 12 ? "var(--warning)" : "var(--text-muted)" }}>
                Actualizado hace {realRates.BRL.age_hours}h
              </span>
            )}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem" }}>
          <div>
            <label className="input-label">Monto del Préstamo (COP)</label>
            <input className="input-glass" type="number" value={loanAmount} onChange={e => setLoanAmount(Number(e.target.value))} min={100000} step={100000} />
          </div>
          <div>
            <label className="input-label">Plazo (días)</label>
            <input className="input-glass" type="number" value={loanTerm} onChange={e => setLoanTerm(Number(e.target.value))} min={1} max={365} />
          </div>
          <div>
            <label className="input-label">Tasa BRL (% anual)</label>
            <input className="input-glass" type="number" value={brlRate} onChange={e => setBrlRate(Number(e.target.value))} min={0} max={50} step={0.25} />
          </div>
          <div>
            <label className="input-label">Tasa COP (% anual)</label>
            <input className="input-glass" type="number" value={copRate} onChange={e => setCopRate(Number(e.target.value))} min={0} max={50} step={0.25} />
          </div>
          <div>
            <label className="input-label">Horizonte Simulación (días)</label>
            <input className="input-glass" type="number" value={horizon} onChange={e => setHorizon(Number(e.target.value))} min={10} max={180} />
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
          <div className="glass-panel" style={{ borderLeft: `4px solid ${result.best_currency === "BRL" ? "var(--success)" : "var(--accent-cyan)"}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: "1.5rem", flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <Globe size={28} style={{ color: result.best_currency === "BRL" ? "var(--success)" : "var(--accent-cyan)" }} />
                <div>
                  <div style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>Moneda Recomendada</div>
                  <div style={{ fontSize: "2rem", fontWeight: 800, color: "white" }}>
                    {result.best_currency === "BRL" ? "Real Brasileño (BRL)" : "Peso Colombiano (COP)"}
                  </div>
                </div>
              </div>
              <div style={{ flex: 1 }} />
              <div style={{ textAlign: "center", padding: "0.75rem 1.5rem", background: "rgba(255,255,255,0.03)", borderRadius: "12px" }}>
                <div style={{ color: result.expected_saving_cop > 0 ? "var(--success)" : "var(--text-muted)", fontSize: "1.4rem", fontWeight: 800 }}>
                  {result.expected_saving_cop > 0 ? `${result.expected_saving_cop.toLocaleString("es-CO")} COP` : "—"}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Ahorro Esperado</div>
              </div>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <CheckCircle size={18} style={{ color: "var(--success)" }} />
              Recomendación
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Recomendación</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "white" }}>{result.recommendation}</div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "0.3rem" }}>{result.rec_detail}</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Día Óptimo</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--warning)" }}>{result.optimal_day}</div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>Prob. BRL Mejor Hoy</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: result.prob_brl_better_today > 0.5 ? "var(--success)" : "var(--accent-cyan)" }}>
                  {(result.prob_brl_better_today * 100).toFixed(0)}%
                </div>
              </div>
              <div className="glass-panel" style={{ padding: "1rem", textAlign: "center" }}>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.3rem" }}>CVaR 95%</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "var(--accent-pink)" }}>{result.cvar_95.toFixed(2)}%</div>
              </div>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <TrendingUp size={18} style={{ color: "var(--accent-cyan)" }} />
              Ahorro Proyectado — {result.best_currency === "BRL" ? "BRL vs COP" : "COP vs BRL"}
            </h3>
            <div style={{ width: "100%", height: 300 }}>
              <ResponsiveContainer>
                <LineChart data={result.daily_summary} margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="day" stroke="var(--text-muted)" fontSize={12} />
                  <YAxis stroke="var(--text-muted)" fontSize={12} tickFormatter={v => `$${(v / 1000000).toFixed(1)}M`} />
                  <Tooltip
                    contentStyle={{ background: "rgba(10,15,30,0.95)", border: "1px solid var(--border-glass)", borderRadius: "8px", fontSize: "0.75rem" }}
                    formatter={(value) => [`${Number(value).toLocaleString("es-CO")} COP`, ""]}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="saving_mean" stroke="var(--accent-cyan)" strokeWidth={2} dot={false} name="Ahorro Promedio" />
                  <Line type="monotone" dataKey="saving_p5" stroke="var(--danger)" strokeWidth={1.5} strokeDasharray="5 5" dot={false} name="P5 (Peor Caso)" />
                  <Line type="monotone" dataKey="saving_p95" stroke="var(--success)" strokeWidth={1.5} strokeDasharray="5 5" dot={false} name="P95 (Mejor Caso)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <DollarSign size={18} style={{ color: "var(--accent-purple)" }} />
              Probabilidad de que BRL sea mejor
            </h3>
            <div style={{ width: "100%", height: 200 }}>
              <ResponsiveContainer>
                <BarChart data={result.daily_summary} margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="day" stroke="var(--text-muted)" fontSize={12} />
                  <YAxis stroke="var(--text-muted)" fontSize={12} tickFormatter={v => `${(v * 100).toFixed(0)}%`} domain={[0, 1]} />
                  <Tooltip
                    contentStyle={{ background: "rgba(10,15,30,0.95)", border: "1px solid var(--border-glass)", borderRadius: "8px", fontSize: "0.75rem" }}
                    formatter={(value) => [`${(Number(value) * 100).toFixed(1)}%`, "Prob. BRL mejor"]}
                  />
                  <Bar dataKey="prob_brl_better" fill="var(--accent-purple)" radius={[2, 2, 0, 0]} name="Prob. BRL mejor" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel">
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Globe size={18} style={{ color: "var(--info)" }} />
              Resumen de Tasas y Paridad
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem" }}>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>USD/BRL Spot</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--success)" }}>{result.spot_brl.toFixed(4)}</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>USD/COP Spot</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent-purple)" }}>{result.spot_cop.toFixed(2)}</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Tasa COP/BRL</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent-cyan)" }}>{result.cross_rate_cop_per_brl.toFixed(2)}</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Tasa Interés BRL</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--success)" }}>{(result.brl_interest_rate * 100).toFixed(2)}%</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Tasa Interés COP</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent-cyan)" }}>{(result.cop_interest_rate * 100).toFixed(2)}%</div>
              </div>
              <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", textAlign: "center" }}>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Principal BRL</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--warning)" }}>R$ {result.principal_brl.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
