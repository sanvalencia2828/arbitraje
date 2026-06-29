import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { 
  Play, RefreshCw, BarChart2, ShieldAlert, TrendingUp, Calendar, AlertCircle, CheckCircle, Database 
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from "recharts";

export default function BacktestingPanel() {
  const [strategy, setStrategy] = useState("triangular_arb");
  
  // Dates default: start 90 days ago, end today
  const getPastDateString = (daysAgo) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().split("T")[0];
  };

  const [startDate, setStartDate] = useState(getPastDateString(90));
  const [endDate, setEndDate] = useState(getPastDateString(0));
  const [capital, setCapital] = useState(1000.0);
  const [threshold, setThreshold] = useState(0.3);
  const [horizon, setHorizon] = useState(30);
  const [riskProfile, setRiskProfile] = useState("moderate");
  const [runLoading, setRunLoading] = useState(false);
  const [resultsLoading, setResultsLoading] = useState(false);
  
  const [activeResult, setActiveResult] = useState(null);
  const [backtestList, setBacktestList] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    fetchBacktestResults();
  }, []);

  const fetchBacktestResults = async () => {
    setResultsLoading(true);
    setErrorMsg("");
    try {
      const data = await api.getBacktestResults();
      setBacktestList(data);
      if (data && data.length > 0 && !activeResult) {
        setActiveResult(data[0]);
      }
    } catch (err) {
      console.error("Error fetching backtests:", err);
      setErrorMsg("No se pudieron cargar los resultados de backtesting.");
    } finally {
      setResultsLoading(false);
    }
  };

  const handleRunBacktest = async (e) => {
    e.preventDefault();
    setRunLoading(true);
    setErrorMsg("");
    try {
      const payload = {
        strategy,
        start_date: startDate,
        end_date: endDate,
        capital: parseFloat(capital),
        threshold: strategy === "triangular_arb" ? parseFloat(threshold) : null,
        horizon: strategy === "conversion_optimal" ? parseInt(horizon) : null,
        risk_profile: strategy === "conversion_optimal" ? riskProfile : null
      };

      const result = await api.runBacktest(payload);
      setActiveResult(result);
      // Refresh list
      await fetchBacktestResults();
    } catch (err) {
      console.error("Error running backtest:", err);
      setErrorMsg("Error al ejecutar backtest: " + err.message);
    } finally {
      setRunLoading(false);
    }
  };

  // Helper to format chart data
  const getChartData = () => {
    if (!activeResult || !activeResult.details) return [];
    
    if (activeResult.strategy_name === "triangular_arb") {
      // triangular arb returns a daily equity curve
      return activeResult.details.equity_curve || [];
    } else {
      // conversion returns a log list of executions.
      // We can map this to a cumulative savings curve for visualization.
      let cumSavings = 0;
      return (activeResult.details.history || []).map((h, index) => {
        cumSavings += h.saving_usd;
        return {
          date: h.start_date,
          equity: activeResult.details.summary.net_saving_usd ? cumSavings : 0, // accumulation curve
          saving: h.saving_usd,
          passiveCop: h.passive_cop,
          activeCop: h.active_cop
        };
      });
    }
  };

  const chartData = getChartData();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      
      {/* Top Config Form & Overview Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
        
        {/* Form Panel */}
        <div className="glass-panel">
          <h2 style={{ fontSize: "1.3rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
            <Play style={{ color: "var(--accent-pink)" }} />
            Ejecutar Backtesting
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
            Simule retrospectivamente el rendimiento de las estrategias frente a datos históricos reales de tasas cambiarias y liquidez de pools.
          </p>

          <form onSubmit={handleRunBacktest} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div>
              <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                Estrategia
              </label>
              <select 
                className="input-glass"
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                id="backtest-strategy"
              >
                <option value="triangular_arb">Arbitraje Triangular MultiDEX</option>
                <option value="conversion_optimal">Conversión Óptima BRL/COP (Multiactivo)</option>
              </select>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Fecha Inicio
                </label>
                <input 
                  type="date"
                  className="input-glass"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  id="backtest-start-date"
                />
              </div>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Fecha Fin
                </label>
                <input 
                  type="date"
                  className="input-glass"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  id="backtest-end-date"
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Capital Inicial (USD)
                </label>
                <input 
                  type="number"
                  step="any"
                  className="input-glass"
                  value={capital}
                  onChange={(e) => setCapital(parseFloat(e.target.value) || 0)}
                  id="backtest-capital"
                />
              </div>
              
              {strategy === "triangular_arb" ? (
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                    Umbral Mínimo (%)
                  </label>
                  <input 
                    type="number"
                    step="0.05"
                    className="input-glass"
                    value={threshold}
                    onChange={(e) => setThreshold(parseFloat(e.target.value) || 0)}
                    id="backtest-threshold"
                  />
                </div>
              ) : (
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                    Horizonte Temporal (Días)
                  </label>
                  <input 
                    type="number"
                    className="input-glass"
                    value={horizon}
                    onChange={(e) => setHorizon(parseInt(e.target.value) || 30)}
                    id="backtest-horizon"
                  />
                </div>
              )}
            </div>

            {strategy === "conversion_optimal" && (
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Perfil de Riesgo
                </label>
                <select
                  className="input-glass"
                  value={riskProfile}
                  onChange={(e) => setRiskProfile(e.target.value)}
                  id="backtest-risk-profile"
                >
                  <option value="conservative">Conservador (Minimizar Costo Peor Caso)</option>
                  <option value="moderate">Moderado (Minimizar Costo Esperado)</option>
                  <option value="aggressive">Agresivo (Buscar Mayor Ahorro Histórico)</option>
                </select>
              </div>
            )}

            <button 
              type="submit" 
              className="glow-btn"
              disabled={runLoading}
              style={{ marginTop: "0.5rem" }}
              id="btn-run-backtest"
            >
              {runLoading ? (
                <>
                  <RefreshCw size={16} className="spin-animation" style={{ marginRight: "0.5rem" }} />
                  Simulando...
                </>
              ) : (
                <>
                  <BarChart2 size={16} style={{ marginRight: "0.5rem" }} />
                  Ejecutar Backtest
                </>
              )}
            </button>
          </form>
        </div>

        {/* Stats Summary Cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          
          {errorMsg && (
            <div style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.3)", borderRadius: "10px", padding: "1rem", color: "white", fontSize: "0.85rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <AlertCircle size={18} style={{ color: "var(--danger)" }} />
              <div>{errorMsg}</div>
            </div>
          )}

          {activeResult ? (
            <div className="glass-panel" style={{ flexGrow: 1, display: "flex", flexDirection: "column", gap: "1rem" }}>
              <h3 style={{ fontSize: "1.1rem", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.5rem", color: "white" }}>
                Resultado: {activeResult.strategy_name === "triangular_arb" ? "Arbitraje Triangular" : "Conversiones Fiat"}
              </h3>
              
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                <Calendar size={12} />
                <span>Período: {activeResult.period_start} a {activeResult.period_end}</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", border: "1px solid var(--border-glass)", borderRadius: "8px" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Retorno Total</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: "700", color: activeResult.total_return >= 0 ? "var(--success)" : "var(--danger)", marginTop: "0.2rem" }}>
                    {activeResult.total_return >= 0 ? "+" : ""}{activeResult.total_return.toFixed(2)}%
                  </div>
                </div>

                <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", border: "1px solid var(--border-glass)", borderRadius: "8px" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Sharpe Ratio</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: "700", color: "var(--accent-cyan)", marginTop: "0.2rem" }}>
                    {activeResult.sharpe_ratio.toFixed(2)}
                  </div>
                </div>

                <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", border: "1px solid var(--border-glass)", borderRadius: "8px" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Max Drawdown</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: "700", color: "var(--danger)", marginTop: "0.2rem" }}>
                    -{activeResult.max_drawdown.toFixed(2)}%
                  </div>
                </div>

                <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", border: "1px solid var(--border-glass)", borderRadius: "8px" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Operaciones</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: "700", color: "white", marginTop: "0.2rem" }}>
                    {activeResult.strategy_name === "triangular_arb" 
                      ? activeResult.details?.summary?.trades_executed || 0
                      : activeResult.details?.summary?.total_conversions || 0}
                  </div>
                </div>
              </div>

              {activeResult.strategy_name === "conversion_optimal" && activeResult.details?.summary && (
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
                  Ahorro neto generado: <strong style={{ color: "var(--success)" }}>${activeResult.details.summary.net_saving_usd.toFixed(2)} USD</strong> (frente a pasiva).
                </div>
              )}
            </div>
          ) : (
            <div className="glass-panel" style={{ flexGrow: 1, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", color: "var(--text-muted)" }}>
              <Database size={36} style={{ marginBottom: "1rem" }} />
              <div>No hay datos cargados.</div>
              <div style={{ fontSize: "0.75rem" }}>Ejecute una simulación o seleccione un resultado.</div>
            </div>
          )}

        </div>
      </div>

      {/* Interactive Chart Panel */}
      {activeResult && chartData.length > 0 && (
        <div className="glass-panel">
          <h3 style={{ fontSize: "1.1rem", color: "white", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <TrendingUp size={16} style={{ color: "var(--accent-cyan)" }} />
            {activeResult.strategy_name === "triangular_arb" 
              ? "Crecimiento de Equity Histórico (Curva de Valor)" 
              : "Ahorro Acumulado USD de Estrategia Activa"}
          </h3>
          
          <div style={{ width: "100%", height: 320, marginTop: "1rem" }}>
            <ResponsiveContainer>
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorEquity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent-cyan)" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="var(--accent-cyan)" stopOpacity={0.0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border-glass)" strokeDasharray="3 3" />
                <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={10} />
                <YAxis stroke="var(--text-muted)" fontSize={10} domain={["auto", "auto"]} />
                <Tooltip 
                  contentStyle={{ background: "rgba(10,15,30,0.9)", border: "1px solid var(--border-glass)", borderRadius: "8px" }}
                  labelStyle={{ color: "white", fontWeight: "600" }}
                />
                <Area 
                  type="monotone" 
                  dataKey="equity" 
                  stroke="var(--accent-cyan)" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorEquity)" 
                  name={activeResult.strategy_name === "triangular_arb" ? "Equity ($)" : "Ahorro Acumulado ($ USD)"}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* History table */}
      <div className="glass-panel">
        <h3 style={{ fontSize: "1.1rem", color: "white", marginBottom: "1rem" }}>
          Historial de Backtesting Ejecutados
        </h3>
        
        <div style={{ maxHeight: "250px", overflowY: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--border-glass)", color: "var(--text-muted)" }}>
                <th style={{ padding: "0.75rem 1rem" }}>Estrategia</th>
                <th style={{ padding: "0.75rem 1rem" }}>Período</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Retorno</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Sharpe</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Drawdown</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "center" }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {resultsLoading ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: "center", padding: "1.5rem", color: "var(--text-muted)" }}>
                    Cargando historial de simulaciones...
                  </td>
                </tr>
              ) : backtestList.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: "center", padding: "1.5rem", color: "var(--text-muted)" }}>
                    No hay backtests ejecutados en la base de datos.
                  </td>
                </tr>
              ) : (
                backtestList.map((item) => (
                  <tr 
                    key={item.id}
                    style={{ 
                      borderBottom: "1px solid var(--border-glass)", 
                      background: activeResult?.id === item.id ? "rgba(6, 182, 212, 0.05)" : "transparent"
                    }}
                  >
                    <td style={{ padding: "0.75rem 1rem", fontWeight: "600", color: "white" }}>
                      {item.strategy_name === "triangular_arb" ? "Arbitraje Triangular" : "Conversión Óptima BRL/COP"}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", color: "var(--text-secondary)" }}>
                      {item.period_start} → {item.period_end}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", textAlign: "right", color: item.total_return >= 0 ? "var(--success)" : "var(--danger)", fontWeight: "700" }}>
                      {item.total_return >= 0 ? "+" : ""}{item.total_return.toFixed(2)}%
                    </td>
                    <td style={{ padding: "0.75rem 1rem", textAlign: "right", color: "var(--accent-cyan)", fontWeight: "600" }}>
                      {item.sharpe_ratio.toFixed(2)}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", textAlign: "right", color: "var(--danger)" }}>
                      -{item.max_drawdown.toFixed(2)}%
                    </td>
                    <td style={{ padding: "0.75rem 1rem", textAlign: "center" }}>
                      <button 
                        className="glow-btn"
                        style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem", background: "rgba(255,255,255,0.05)", boxShadow: "none" }}
                        onClick={() => setActiveResult(item)}
                        id={`btn-load-backtest-${item.id}`}
                      >
                        Visualizar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
