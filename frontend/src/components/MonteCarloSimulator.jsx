import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid
} from "recharts";
import {
  Play, Download, History, Calculator, HelpCircle, AlertCircle, CheckCircle, Clock, Info, ShieldCheck, Globe, TrendingUp
} from "lucide-react";

export default function MonteCarloSimulator() {
  // Inputs
  const [pair, setPair] = useState("USD/BRL");
  const [operation, setOperation] = useState("send");
  const [amountUsd, setAmountUsd] = useState(1000);
  const [horizon, setHorizon] = useState(30);
  const [simulations, setSimulations] = useState(10000);
  const [riskProfile, setRiskProfile] = useState("moderate");
  const [targetSavingPct, setTargetSavingPct] = useState(0.5);
  const [windowDays, setWindowDays] = useState(90);
  const [seed, setSeed] = useState(42);

  // Loading & Data States
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState(null);
  const [simError, setSimError] = useState("");
  const [history, setHistory] = useState([]);

  // Sub Tab
  const [subTab, setSubTab] = useState("univariate");

  // Multivariate Optimization States
  const [optSource, setOptSource] = useState("BRL");
  const [optTarget, setOptTarget] = useState("COP");
  const [optAmount, setOptAmount] = useState(10000);
  const [optHorizon, setOptHorizon] = useState(30);
  const [optRiskProfile, setOptRiskProfile] = useState("moderate");
  const [optTargetSaving, setOptTargetSaving] = useState(0.5);
  const [optLoading, setOptLoading] = useState(false);
  const [optResult, setOptResult] = useState(null);
  const [optError, setOptError] = useState("");
  const [includeOilSentiment, setIncludeOilSentiment] = useState(false);

  // Load stats on pair or window change
  useEffect(() => {
    fetchStats();
  }, [pair, windowDays]);

  // Load history on mount
  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchStats = async () => {
    setStatsLoading(true);
    try {
      const data = await api.getPairStats(pair, windowDays);
      setStats(data);
    } catch (err) {
      console.error("Error fetching pair stats:", err);
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchHistory = async () => {
    try {
      const data = await api.getSimulationHistory();
      setHistory(data);
    } catch (err) {
      console.error("Error fetching history:", err);
    }
  };

  const handleSimulate = async (e) => {
    e.preventDefault();
    setSimLoading(true);
    setSimError("");
    setSimResult(null);
    try {
      const res = await api.runSimulation({
        pair,
        horizon: parseInt(horizon),
        simulations: parseInt(simulations),
        operation,
        amount_usd: parseFloat(amountUsd),
        risk_profile: riskProfile,
        target_saving_pct: parseFloat(targetSavingPct),
        seed: parseInt(seed),
        window_days: parseInt(windowDays)
      });
      setSimResult(res);
      fetchHistory(); // Refresh history logs
    } catch (err) {
      setSimError(err.message || "La simulación falló");
    } finally {
      setSimLoading(false);
    }
  };

  const handleOptimize = async (e) => {
    e.preventDefault();
    setOptLoading(true);
    setOptError("");
    setOptResult(null);
    try {
      const res = await api.optimizeConversion({
        source: optSource,
        target: optTarget,
        amount: parseFloat(optAmount),
        horizon: parseInt(optHorizon),
        risk_profile: optRiskProfile,
        target_saving_pct: parseFloat(optTargetSaving),
        seed: parseInt(seed),
        include_oil_sentiment: includeOilSentiment
      });
      setOptResult(res);
    } catch (err) {
      setOptError(err.message || "La optimización de conversión falló");
    } finally {
      setOptLoading(false);
    }
  };

  const handleExport = async (id, filename) => {
    try {
      await api.exportSimulationCsv(id, filename);
    } catch (err) {
      alert("Error al exportar reporte: " + err.message);
    }
  };

  // Prepares the 50 sample paths for Recharts LineChart
  const getPathsChartData = () => {
    if (!simResult || !simResult.sampled_rates) return [];
    const h = simResult.horizon;
    const paths = simResult.sampled_rates; // Array of 50 lists of length h+1
    const summary = simResult.daily_summary;

    const data = [];
    for (let t = 0; t <= h; t++) {
      const row = { day: t };
      
      // Add a subset of paths (e.g. 10 paths for cleaner visualization)
      for (let p = 0; p < Math.min(10, paths.length); p++) {
        row[`path_${p}`] = paths[p][t];
      }

      // Add statistical bands
      row.mean = summary[t].rate_mean;
      row.p5 = summary[t].rate_p5;
      row.p95 = summary[t].rate_p95;

      data.push(row);
    }
    return data;
  };

  const pathsData = getPathsChartData();

  // Prepares the 25 sample paths for multivariate simulation charts
  const getOptPathsChartData = () => {
    if (!optResult) return [];
    const bestRoute = optResult.best_route;
    const routeData = optResult.routes[bestRoute];
    const paths = routeData.sample_paths; // Array of 25 lists
    const summary = routeData.daily_summary;
    const h = optResult.amount_usd_initial ? paths[0].length - 1 : 30;
    
    const data = [];
    for (let t = 0; t <= h; t++) {
      if (t >= summary.length) break;
      const row = { day: t };
      for (let p = 0; p < Math.min(10, paths.length); p++) {
        row[`path_${p}`] = paths[p][t];
      }
      row.mean = summary[t].cost_mean;
      row.p5 = summary[t].cost_p5;
      row.p95 = summary[t].cost_p95;
      data.push(row);
    }
    return data;
  };

  const optPathsData = getOptPathsChartData();

  const getOilPathsChartData = () => {
    if (!optResult || !optResult.oil_paths) return { data: [], minDay: 0, maxDay: 0, minVal: 0, maxVal: 0 };
    const paths = optResult.oil_paths;
    const h = paths[0].length - 1;
    const data = [];
    const dailyMeans = [];
    
    for (let t = 0; t <= h; t++) {
      let sum = 0;
      for (let p = 0; p < paths.length; p++) {
        sum += paths[p][t];
      }
      dailyMeans.push(sum / paths.length);
    }
    
    let minDay = 0;
    let maxDay = 0;
    let minVal = dailyMeans[0];
    let maxVal = dailyMeans[0];
    for (let t = 0; t < dailyMeans.length; t++) {
      if (dailyMeans[t] < minVal) {
        minVal = dailyMeans[t];
        minDay = t;
      }
      if (dailyMeans[t] > maxVal) {
        maxVal = dailyMeans[t];
        maxDay = t;
      }
    }
    
    for (let t = 0; t <= h; t++) {
      const row = { 
        day: t,
        mean: dailyMeans[t]
      };
      for (let p = 0; p < Math.min(10, paths.length); p++) {
        row[`path_${p}`] = paths[p][t];
      }
      data.push(row);
    }
    
    return { data, minDay, maxDay, minVal, maxVal };
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      
      {/* Sub Tabs Selection */}
      <div style={{ display: "flex", gap: "1rem", borderBottom: "1px solid var(--border-glass)", paddingBottom: "1rem" }}>
        <button 
          className={`tab-btn ${subTab === "univariate" ? "active" : ""}`}
          onClick={() => setSubTab("univariate")}
          style={{ background: subTab === "univariate" ? "rgba(255,255,255,0.05)" : "transparent", padding: "0.5rem 1rem", borderRadius: "8px", border: "none", cursor: "pointer", color: subTab === "univariate" ? "white" : "var(--text-muted)" }}
        >
          GBM Univariante
        </button>
        <button 
          className={`tab-btn ${subTab === "multivariate" ? "active" : ""}`}
          onClick={() => setSubTab("multivariate")}
          style={{ background: subTab === "multivariate" ? "rgba(255,255,255,0.05)" : "transparent", padding: "0.5rem 1rem", borderRadius: "8px", border: "none", cursor: "pointer", color: subTab === "multivariate" ? "white" : "var(--text-muted)" }}
        >
          Optimizar Conversión Multiactivo
        </button>
      </div>

      {subTab === "univariate" ? (
        <>
          {/* Configuration and Historical Stats Panel */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
            
            {/* Sim Config Form */}
            <div className="glass-panel">
              <h2 style={{ fontSize: "1.3rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
                <Calculator style={{ color: "var(--accent-blue)" }} />
                Simulador Monte Carlo Univariante
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
                Simula las trayectorias de tipos de cambio usando el modelo Brownian Motion Geométrico.
              </p>

              <form onSubmit={handleSimulate} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Par de Divisas
                    </label>
                    <select 
                      className="input-glass" 
                      value={pair} 
                      onChange={(e) => setPair(e.target.value)}
                      id="select-pair"
                    >
                      <option value="USD/BRL">USD / BRL (Brasil)</option>
                      <option value="USD/COP">USD / COP (Colombia)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Operación
                    </label>
                    <select 
                      className="input-glass" 
                      value={operation} 
                      onChange={(e) => setOperation(e.target.value)}
                      id="select-operation"
                    >
                      <option value="send">Enviar (Comprar divisa)</option>
                      <option value="receive">Recibir (Vender divisa)</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Monto Operado (USD)
                    </label>
                    <input 
                      type="number" 
                      className="input-glass" 
                      value={amountUsd}
                      onChange={(e) => setAmountUsd(Math.max(1, parseFloat(e.target.value) || 0))}
                      id="input-amount-usd"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Perfil de Riesgo
                    </label>
                    <select 
                      className="input-glass" 
                      value={riskProfile} 
                      onChange={(e) => setRiskProfile(e.target.value)}
                      id="select-risk-profile"
                    >
                      <option value="conservative">Conservador (Percentil 95)</option>
                      <option value="moderate">Moderado (Promedio esperado)</option>
                      <option value="aggressive">Agresivo (Percentil 5)</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Horizonte H (Días)
                    </label>
                    <input 
                      type="number" 
                      className="input-glass" 
                      value={horizon}
                      onChange={(e) => setHorizon(Math.min(90, Math.max(1, parseInt(e.target.value) || 0)))}
                      id="input-horizon"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Simulaciones (N)
                    </label>
                    <input 
                      type="number" 
                      className="input-glass" 
                      value={simulations}
                      onChange={(e) => setSimulations(Math.min(20000, Math.max(100, parseInt(e.target.value) || 0)))}
                      id="input-simulations"
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Ventana de Volatilidad
                    </label>
                    <select 
                      className="input-glass" 
                      value={windowDays}
                      onChange={(e) => setWindowDays(parseInt(e.target.value))}
                      id="select-window-days"
                    >
                      <option value="30">Últimos 30 días</option>
                      <option value="90">Últimos 90 días</option>
                      <option value="180">Últimos 180 días</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Semilla Aleatoria (Seed)
                    </label>
                    <input 
                      type="number" 
                      className="input-glass" 
                      value={seed}
                      onChange={(e) => setSeed(parseInt(e.target.value) || 42)}
                      id="input-seed"
                    />
                  </div>
                </div>

                <button 
                  type="submit" 
                  className="glow-btn"
                  disabled={simLoading}
                  style={{ marginTop: "0.5rem" }}
                  id="btn-run-simulation"
                >
                  <Play size={16} />
                  {simLoading ? "Simulando..." : "Ejecutar Simulación"}
                </button>
              </form>
            </div>

            {/* Stats Panel */}
            <div className="glass-panel" style={{ display: "flex", flexDirection: "column", justifySelf: "stretch" }}>
              <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
                <Info style={{ color: "var(--accent-cyan)" }} />
                Parámetros Estadísticos Históricos
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
                Estadísticas calculadas a partir de datos reales sincronizados de Yahoo Finance ({windowDays} días).
              </p>

              {statsLoading ? (
                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", flexGrow: 1, color: "var(--text-muted)" }}>
                  Cargando estadísticas...
                </div>
              ) : stats ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem", flexGrow: 1, justifyContent: "center" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.6rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Tipo de cambio Spot:</span>
                    <span style={{ fontSize: "1.6rem", fontWeight: "700", color: "white" }}>
                      {stats.spot.toFixed(4)}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.6rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Drift Diario (mu):</span>
                    <span style={{ color: "white", fontWeight: "600" }}>
                      {(stats.daily_drift * 100).toFixed(5)}%
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.6rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Volatilidad Diaria (sigma):</span>
                    <span style={{ color: "white", fontWeight: "600" }}>
                      {(stats.daily_volatility * 100).toFixed(3)}%
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.6rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Volatilidad Anualizada:</span>
                    <span style={{ color: "var(--accent-purple)", fontWeight: "700" }}>
                      {(stats.annual_volatility * 100).toFixed(2)}%
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Puntos de Datos (Caché):</span>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
                      {stats.data_points} días hábiles
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", flexGrow: 1, color: "var(--text-muted)" }}>
                  No se pudieron cargar estadísticas
                </div>
              )}
            </div>
          </div>

          {simError && (
            <div className="glass-panel" style={{ color: "var(--danger)", border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.08)", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <AlertCircle size={20} />
              <span>{simError}</span>
            </div>
          )}

          {/* Simulation Results and Charts */}
          {simResult && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              
              {/* Recommendation & Confidence Panel */}
              <div className="glass-panel" style={{ background: "linear-gradient(135deg, rgba(18, 22, 45, 0.9) 0%, rgba(30, 41, 59, 0.4) 100%)", borderLeft: simResult.optimal_day > 0 ? "4px solid var(--warning)" : "4px solid var(--success)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", alignItems: "center", gap: "1rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    {simResult.optimal_day > 0 ? (
                      <Clock size={40} style={{ color: "var(--warning)" }} />
                    ) : (
                      <CheckCircle size={40} style={{ color: "var(--success)" }} />
                    )}
                    <div>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                        Decisión Recomendada ({riskProfile})
                      </span>
                      <h3 style={{ fontSize: "2rem", color: "white", marginTop: "0.1rem" }}>
                        {simResult.recommendation}
                      </h3>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "2rem" }}>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Ahorro Estimado</span>
                      <div style={{ fontSize: "1.8rem", fontWeight: "800", color: "var(--success)" }}>
                        ${simResult.expected_saving.toFixed(2)} USD
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Nivel de Confianza</span>
                      <div style={{ fontSize: "1.8rem", fontWeight: "800", color: "var(--accent-cyan)" }}>
                        {riskProfile === "conservative" ? "95%" : riskProfile === "aggressive" ? "5%" : "50%"}
                      </div>
                    </div>
                  </div>

                  <button 
                    className="glow-btn"
                    style={{ background: "linear-gradient(135deg, var(--success) 0%, #065f46 100%)", boxShadow: "0 4px 14px 0 rgba(16, 185, 129, 0.3)" }}
                    onClick={() => handleExport(simResult.id, `montecarlo_report_${pair.replace("/", "_")}.csv`)}
                    id="btn-export-csv"
                  >
                    <Download size={16} />
                    Exportar Reporte
                  </button>
                </div>
              </div>

              {/* Graphics Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: "1.5rem" }}>
                
                {/* Simulation Path Chart */}
                <div className="glass-panel">
                  <h3 style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>
                    Trayectorias de Tasa de Cambio Simuladas
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", marginBottom: "1rem" }}>
                    Muestra 10 trayectorias aleatorias y las bandas de confianza (p5 - p95) sobre el horizonte.
                  </p>
                  
                  <div style={{ width: "100%", height: "280px" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={pathsData} margin={{ left: -15, right: 10, top: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="day" stroke="var(--text-muted)" fontSize={11} label={{ value: 'Días', position: 'insideBottom', offset: -5, fill: 'var(--text-muted)', fontSize: 10 }} />
                        <YAxis stroke="var(--text-muted)" fontSize={11} domain={["auto", "auto"]} />
                        <Tooltip
                          contentStyle={{ backgroundColor: "rgba(18, 22, 45, 0.95)", borderColor: "rgba(255, 255, 255, 0.15)", color: "white", borderRadius: "8px" }}
                          labelFormatter={(label) => `Día: ${label}`}
                          formatter={(val, name) => [Number(val).toFixed(4), name.toUpperCase()]}
                        />
                        
                        {Array.from({ length: 10 }).map((_, idx) => (
                          <Line
                            key={idx}
                            type="monotone"
                            dataKey={`path_${idx}`}
                            stroke="rgba(59, 130, 246, 0.18)"
                            dot={false}
                            strokeWidth={1}
                          />
                        ))}

                        <Line type="monotone" dataKey="p5" stroke="var(--accent-pink)" strokeDasharray="5 5" dot={false} strokeWidth={1.2} name="Percentil 5" />
                        <Line type="monotone" dataKey="p95" stroke="var(--accent-pink)" strokeDasharray="5 5" dot={false} strokeWidth={1.2} name="Percentil 95" />
                        <Line type="monotone" dataKey="mean" stroke="white" dot={false} strokeWidth={2.5} name="Promedio Esperado" />
                        
                        {simResult.optimal_day > 0 && (
                          <ReferenceLine 
                            x={simResult.optimal_day} 
                            stroke="var(--warning)" 
                            strokeDasharray="3 3"
                            label={{ value: `Día Óptimo: ${simResult.optimal_day}`, position: "top", fill: "var(--warning)", fontSize: 10 }}
                          />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Histogram cost distribution */}
                <div className="glass-panel">
                  <h3 style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>
                    Distribución de Costo en USD (Día Óptimo)
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", marginBottom: "1rem" }}>
                    Frecuencia del costo final en USD basado en las {simulations.toLocaleString()} simulaciones.
                  </p>
                  
                  <div style={{ width: "100%", height: "280px" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simResult.histogram} margin={{ left: -15, right: 10, top: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis 
                          dataKey="bin_start" 
                          stroke="var(--text-muted)" 
                          fontSize={9} 
                          tickFormatter={(val) => `$${Number(val).toFixed(0)}`}
                        />
                        <YAxis stroke="var(--text-muted)" fontSize={11} />
                        <Tooltip
                          contentStyle={{ backgroundColor: "rgba(18, 22, 45, 0.95)", borderColor: "rgba(255, 255, 255, 0.15)", color: "white", borderRadius: "8px" }}
                          formatter={(value, name, props) => [value, "Simulaciones"]}
                          labelFormatter={(label, items) => {
                            if (!items || items.length === 0) return "";
                            const payload = items[0].payload;
                            return `Rango: $${payload.bin_start.toFixed(2)} a $${payload.bin_end.toFixed(2)} USD`;
                          }}
                        />
                        <Bar 
                          dataKey="count" 
                          fill="var(--accent-purple)" 
                          radius={[4, 4, 0, 0]}
                          fillOpacity={0.75}
                        />
                        <ReferenceLine 
                          x={amountUsd}
                          stroke="var(--accent-pink)" 
                          strokeWidth={1.5}
                          label={{ value: `Spot: $${amountUsd}`, position: "top", fill: "var(--accent-pink)", fontSize: 10 }}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

              </div>
            </div>
          )}
        </>
      ) : (
        /* MULTIVARIATE OPTIMIZATION TAB */
        <>
          {/* Optimization Form and Context */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
            
            <div className="glass-panel">
              <h2 style={{ fontSize: "1.3rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
                <Calculator style={{ color: "var(--success)" }} />
                Optimizar Conversión Fiat/Cripto (BRL ↔ COP)
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
                Compara y optimiza rutas de envío entre Reales Brasileños y Pesos Colombianos, simulando correlaciones con criptoactivos en tiempo real.
              </p>

              <form onSubmit={handleOptimize} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Moneda Origen
                    </label>
                    <select 
                      className="input-glass" 
                      value={optSource} 
                      onChange={(e) => {
                        const val = e.target.value;
                        setOptSource(val);
                        setOptTarget(val === "BRL" ? "COP" : "BRL");
                      }}
                    >
                      <option value="BRL">BRL (Real Brasileño)</option>
                      <option value="COP">COP (Peso Colombiano)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Moneda Destino
                    </label>
                    <select 
                      className="input-glass" 
                      value={optTarget} 
                      onChange={(e) => {
                        const val = e.target.value;
                        setOptTarget(val);
                        setOptSource(val === "BRL" ? "COP" : "BRL");
                      }}
                    >
                      <option value="COP">COP (Peso Colombiano)</option>
                      <option value="BRL">BRL (Real Brasileño)</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Monto (Moneda Origen)
                    </label>
                    <input 
                      type="number" 
                      className="input-glass" 
                      value={optAmount}
                      onChange={(e) => setOptAmount(Math.max(1, parseFloat(e.target.value) || 0))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Perfil de Riesgo
                    </label>
                    <select 
                      className="input-glass" 
                      value={optRiskProfile} 
                      onChange={(e) => setOptRiskProfile(e.target.value)}
                    >
                      <option value="conservative">Conservador (Minimizar Costo Esperado)</option>
                      <option value="moderate">Moderado (Maximizar Prob. Ahorro)</option>
                      <option value="aggressive">Agresivo (Minimizar Percentil 5)</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Horizonte H (Días)
                    </label>
                    <input 
                      type="number" 
                      className="input-glass" 
                      value={optHorizon}
                      onChange={(e) => setOptHorizon(Math.min(60, Math.max(1, parseInt(e.target.value) || 0)))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                      Ahorro Objetivo (%)
                    </label>
                    <input 
                      type="number" 
                      step="0.1"
                      className="input-glass" 
                      value={optTargetSaving}
                      onChange={(e) => setOptTargetSaving(Math.max(0.1, parseFloat(e.target.value) || 0))}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", margin: "0.5rem 0" }}>
                  <input 
                    type="checkbox" 
                    id="checkbox-oil-sentiment" 
                    checked={includeOilSentiment}
                    onChange={(e) => setIncludeOilSentiment(e.target.checked)}
                    style={{ cursor: "pointer", width: "16px", height: "16px" }}
                  />
                  <label htmlFor="checkbox-oil-sentiment" style={{ fontSize: "0.85rem", color: "white", cursor: "pointer", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                    Incluir análisis y trayectorias de USDOIL
                    <HelpCircle size={14} style={{ color: "var(--accent-cyan)", cursor: "help" }} title="Activa la proyección simulada del petróleo WTI y su influencia en el COP en los gráficos de resultados." />
                  </label>
                </div>

                <button 
                  type="submit" 
                  className="glow-btn"
                  disabled={optLoading}
                  style={{ marginTop: "0.5rem", background: "linear-gradient(135deg, var(--success) 0%, #047857 100%)", boxShadow: "0 4px 14px 0 rgba(16, 185, 129, 0.3)" }}
                >
                  <Play size={16} />
                  {optLoading ? "Optimizando..." : "Optimizar Ruta y Tiempos"}
                </button>
              </form>
            </div>

            <div className="glass-panel" style={{ display: "flex", flexDirection: "column" }}>
              <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
                <Info style={{ color: "var(--accent-cyan)" }} />
                Matriz de Correlación y Canales
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.2rem" }}>
                Las rutas consideran la conversión directa fiat y swaps rápidos a través de USDT y BNB.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem", fontSize: "0.85rem" }}>
                <div style={{ padding: "0.6rem", background: "rgba(255,255,255,0.02)", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.05)" }}>
                  <span style={{ fontWeight: "700", color: "white" }}>1. Ruta Directa (Fiat Bank Transfer)</span>
                  <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem", marginTop: "0.2rem" }}>Spread Estimado: 0.5% | Canal bancario tradicional e SWIFT.</div>
                </div>
                <div style={{ padding: "0.6rem", background: "rgba(255,255,255,0.02)", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.05)" }}>
                  <span style={{ fontWeight: "700", color: "white" }}>2. Ruta Stablecoin (USDT)</span>
                  <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem", marginTop: "0.2rem" }}>Spread Estimado: 0.3% | Conversión fiat/cripto via P2P y liquidación local.</div>
                </div>
                <div style={{ padding: "0.6rem", background: "rgba(255,255,255,0.02)", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.05)" }}>
                  <span style={{ fontWeight: "700", color: "white" }}>3. Ruta Cripto Volátil (BNB)</span>
                  <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem", marginTop: "0.2rem" }}>Spread Estimado: 0.5% | Expuesto a la volatilidad diaria de BNB para buscar mejores retornos.</div>
                </div>
              </div>

              <div style={{ borderTop: "1px solid var(--border-glass)", marginTop: "1rem", paddingTop: "1rem" }}>
                <h4 style={{ fontSize: "0.95rem", color: "white", display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.5rem" }}>
                  <Globe size={14} style={{ color: "var(--accent-blue)" }} />
                  Factores Macroeconómicos e Influencia Fx
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  <div>
                    <strong style={{ color: "var(--accent-cyan)" }}>Petróleo WTI (USDOIL):</strong> El COP está altamente correlacionado con el crudo. Un petróleo al alza fortalece al COP (reduciendo USDCOP), encareciendo las compras de pesos colombianos.
                  </div>
                  <div>
                    <strong style={{ color: "var(--accent-pink)" }}>Desviación EURC/USDC:</strong> Una prima alcista en EURC (&gt; 1.005) refleja mayor apetito de riesgo y flujos globales, lo cual fortalece indirectamente al Real Brasileño (BRL).
                  </div>
                </div>
              </div>
            </div>

          </div>

          {optError && (
            <div className="glass-panel" style={{ color: "var(--danger)", border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.08)", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <AlertCircle size={20} />
              <span>{optError}</span>
            </div>
          )}

          {/* Optimization Results */}
          {optResult && (
            <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
              
              {/* Highlight Recommendation */}
              <div 
                className="glass-panel" 
                style={{ 
                  background: "linear-gradient(135deg, rgba(6, 95, 70, 0.4) 0%, rgba(15, 23, 42, 0.8) 100%)", 
                  border: "2px stroke var(--success)",
                  boxShadow: "0 8px 32px 0 rgba(16, 185, 129, 0.15)"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", alignItems: "center", gap: "1.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                    <ShieldCheck size={48} className="text-emerald animate-pulse" />
                    <div>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                        Ruta Óptima Sugerida
                      </span>
                      <h2 style={{ fontSize: "2rem", color: "white", margin: "0.1rem 0" }}>
                        {optResult.routes[optResult.best_route].name}
                      </h2>
                      <span className="badge badge-success" style={{ fontSize: "0.8rem" }}>
                        Recomendación: {optResult.routes[optResult.best_route].recommendation}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "2.5rem" }}>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Ahorro Esperado en USD</span>
                      <div style={{ fontSize: "2.2rem", fontWeight: "900", color: "var(--success)" }}>
                        ${optResult.routes[optResult.best_route].expected_saving.toFixed(2)} USD
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Día de Ejecución</span>
                      <div style={{ fontSize: "2.2rem", fontWeight: "900", color: "var(--accent-cyan)" }}>
                        {optResult.routes[optResult.best_route].optimal_day === 0 ? "¡Hoy!" : `Día ${optResult.routes[optResult.best_route].optimal_day}`}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Grid of the 3 evaluated routes */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.5rem" }}>
                {Object.entries(optResult.routes).map(([key, r]) => {
                  const isBest = optResult.best_route === key;
                  return (
                    <div 
                      key={key} 
                      className="glass-panel"
                      style={{ 
                        border: isBest ? "2.5px solid var(--success)" : "1px solid var(--border-glass)", 
                        background: isBest ? "rgba(16,185,129,0.03)" : "rgba(255,255,255,0.01)",
                        transform: isBest ? "scale(1.02)" : "scale(1.0)",
                        transition: "all 0.3s ease",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between"
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                          <span style={{ fontWeight: "700", color: "white", fontSize: "1.1rem" }}>{r.name}</span>
                          {isBest && <span className="badge badge-success" style={{ fontSize: "0.6rem" }}>MEJOR RUTA</span>}
                        </div>
                        
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Costo Inicial:</span>
                            <span style={{ color: "white" }}>${r.current_cost.toFixed(2)} USD</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Costo Esperado:</span>
                            <span style={{ color: "white", fontWeight: "700" }}>${r.expected_cost.toFixed(2)} USD</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Ahorro Esperado:</span>
                            <span style={{ color: "var(--success)", fontWeight: "700" }}>${r.expected_saving.toFixed(2)} USD</span>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Día Óptimo:</span>
                            <span style={{ color: "var(--accent-cyan)", fontWeight: "700" }}>Día {r.optimal_day}</span>
                          </div>
                        </div>
                      </div>
                      
                      <div style={{ borderTop: "1px solid var(--border-glass)", marginTop: "1rem", paddingTop: "0.75rem", fontSize: "0.8rem", color: "white" }}>
                        <strong>Recomendación:</strong> {r.recommendation}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Comparative Charts */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: "1.5rem" }}>
                
                {/* Simulated costs trajectory chart */}
                <div className="glass-panel">
                  <h3 style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>
                    Trayectorias de Costo Simulado en USD ({optResult.routes[optResult.best_route].name})
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                    Evolución del costo estimado de transacción a lo largo del horizonte (H = {optHorizon} días).
                  </p>
                  
                  <div style={{ width: "100%", height: "280px" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={optPathsData} margin={{ left: -15, right: 10, top: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="day" stroke="var(--text-muted)" fontSize={11} />
                        <YAxis stroke="var(--text-muted)" fontSize={11} domain={["auto", "auto"]} tickFormatter={(val) => `$${val}`} />
                        <Tooltip
                          contentStyle={{ backgroundColor: "rgba(18, 22, 45, 0.95)", borderColor: "rgba(255, 255, 255, 0.15)", color: "white", borderRadius: "8px" }}
                          labelFormatter={(label) => `Día: ${label}`}
                          formatter={(val, name) => [Number(val).toFixed(2) + " USD", name.toUpperCase()]}
                        />
                        
                        {Array.from({ length: 10 }).map((_, idx) => (
                          <Line
                            key={idx}
                            type="monotone"
                            dataKey={`path_${idx}`}
                            stroke="rgba(16, 185, 129, 0.15)"
                            dot={false}
                            strokeWidth={1}
                          />
                        ))}

                        <Line type="monotone" dataKey="p5" stroke="var(--accent-pink)" strokeDasharray="5 5" dot={false} strokeWidth={1.2} name="Percentil 5" />
                        <Line type="monotone" dataKey="p95" stroke="var(--accent-pink)" strokeDasharray="5 5" dot={false} strokeWidth={1.2} name="Percentil 95" />
                        <Line type="monotone" dataKey="mean" stroke="white" dot={false} strokeWidth={2.5} name="Costo Medio" />
                        
                        <ReferenceLine 
                          x={optResult.routes[optResult.best_route].optimal_day} 
                          stroke="var(--warning)" 
                          strokeDasharray="3 3"
                          label={{ value: `Día Óptimo: ${optResult.routes[optResult.best_route].optimal_day}`, position: "top", fill: "var(--warning)", fontSize: 10 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Cost Distribution Histogram */}
                <div className="glass-panel">
                  <h3 style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>
                    Distribución de Costo Final en USD (Día Óptimo)
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                    Muestra el espectro de costos calculados para la mejor ruta en su día de ejecución recomendado.
                  </p>
                  
                  <div style={{ width: "100%", height: "280px" }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={optResult.routes[optResult.best_route].histogram} margin={{ left: -15, right: 10, top: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis 
                          dataKey="bin_start" 
                          stroke="var(--text-muted)" 
                          fontSize={9} 
                          tickFormatter={(val) => `$${Number(val).toFixed(0)}`}
                        />
                        <YAxis stroke="var(--text-muted)" fontSize={11} />
                        <Tooltip
                          contentStyle={{ backgroundColor: "rgba(18, 22, 45, 0.95)", borderColor: "rgba(255, 255, 255, 0.15)", color: "white", borderRadius: "8px" }}
                          formatter={(value, name, props) => [value, "Simulaciones"]}
                          labelFormatter={(label, items) => {
                            if (!items || items.length === 0) return "";
                            const payload = items[0].payload;
                            return `Rango: $${payload.bin_start.toFixed(2)} a $${payload.bin_end.toFixed(2)} USD`;
                          }}
                        />
                        <Bar 
                          dataKey="count" 
                          fill="var(--success)" 
                          radius={[4, 4, 0, 0]}
                          fillOpacity={0.75}
                        />
                        <ReferenceLine 
                          x={optResult.routes[optResult.best_route].current_cost}
                          stroke="var(--accent-pink)" 
                          strokeWidth={1.5}
                          label={{ value: `Spot: $${optResult.routes[optResult.best_route].current_cost.toFixed(0)}`, position: "top", fill: "var(--accent-pink)", fontSize: 10 }}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Oil Trajectory Chart */}
                {optResult.include_oil_sentiment && (
                  <div className="glass-panel" style={{ gridColumn: "span 2" }}>
                    <h3 style={{ fontSize: "1.1rem", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <TrendingUp style={{ color: "var(--warning)" }} />
                      Proyección Simulada de Petróleo WTI (USDOIL) y Relación COP
                    </h3>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", marginBottom: "1rem" }}>
                      Trayectorias del precio del crudo correlacionadas. La línea blanca representa el precio medio.
                      Se destacan los días estimados con mayor impacto en la fortaleza del COP.
                    </p>
                    
                    {(() => {
                      const { data, minDay, maxDay, minVal, maxVal } = getOilPathsChartData();
                      return (
                        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                            <div style={{ padding: "0.5rem 1rem", background: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.2)", borderRadius: "8px", fontSize: "0.8rem" }}>
                              <span style={{ color: "var(--text-secondary)" }}>COP más Fuerte (Petróleo Máx):</span>{" "}
                              <strong>Día {maxDay}</strong> (crudo estimado en <strong>${maxVal.toFixed(2)} USD</strong>). Comprar COP es más costoso.
                            </div>
                            <div style={{ padding: "0.5rem 1rem", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.2)", borderRadius: "8px", fontSize: "0.8rem" }}>
                              <span style={{ color: "var(--text-secondary)" }}>COP más Débil (Petróleo Mín):</span>{" "}
                              <strong>Día {minDay}</strong> (crudo estimado en <strong>${minVal.toFixed(2)} USD</strong>). Oportunidad de compra.
                            </div>
                          </div>
                          
                          <div style={{ width: "100%", height: "260px" }}>
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={data} margin={{ left: -15, right: 10, top: 10, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                                <XAxis dataKey="day" stroke="var(--text-muted)" fontSize={11} />
                                <YAxis stroke="var(--text-muted)" fontSize={11} domain={["auto", "auto"]} tickFormatter={(val) => `$${val}`} />
                                <Tooltip
                                  contentStyle={{ backgroundColor: "rgba(18, 22, 45, 0.95)", borderColor: "rgba(255, 255, 255, 0.15)", color: "white", borderRadius: "8px" }}
                                  labelFormatter={(label) => `Día: ${label}`}
                                  formatter={(val, name) => [Number(val).toFixed(2) + " USD", name.toUpperCase()]}
                                />
                                
                                {Array.from({ length: 10 }).map((_, idx) => (
                                  <Line
                                    key={idx}
                                    type="monotone"
                                    dataKey={`path_${idx}`}
                                    stroke="rgba(245, 158, 11, 0.12)"
                                    dot={false}
                                    strokeWidth={1}
                                  />
                                ))}

                                <Line type="monotone" dataKey="mean" stroke="var(--warning)" dot={false} strokeWidth={2.5} name="Precio Medio WTI" />
                                
                                <ReferenceLine 
                                  x={maxDay} 
                                  stroke="var(--success)" 
                                  strokeDasharray="3 3"
                                  label={{ value: "COP Fuerte", position: "top", fill: "var(--success)", fontSize: 10 }}
                                />
                                <ReferenceLine 
                                  x={minDay} 
                                  stroke="var(--danger)" 
                                  strokeDasharray="3 3"
                                  label={{ value: "COP Débil", position: "top", fill: "var(--danger)", fontSize: 10 }}
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

              </div>

            </div>
          )}
        </>
      )}

      {/* History log panel (Common to both tabs) */}
      <div className="glass-panel">
        <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
          <History style={{ color: "var(--text-secondary)" }} />
          Historial de Simulaciones Ejecutadas
        </h3>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
          Historial de corridas de simulación almacenadas en la base de datos para auditoría y backtesting.
        </p>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--border-glass)", color: "var(--text-muted)" }}>
                <th style={{ padding: "0.75rem 1rem" }}>Fecha/Hora</th>
                <th style={{ padding: "0.75rem 1rem" }}>Par</th>
                <th style={{ padding: "0.75rem 1rem" }}>Horizonte</th>
                <th style={{ padding: "0.75rem 1rem" }}>Vol. Anual</th>
                <th style={{ padding: "0.75rem 1rem" }}>Tasa Spot</th>
                <th style={{ padding: "0.75rem 1rem" }}>Recomendación</th>
                <th style={{ padding: "0.75rem 1rem" }}>Ahorro Est.</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "center" }}>Reporte</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "2rem", color: "var(--text-muted)" }}>
                    No hay simulaciones previas en la base de datos.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr 
                    key={h.id} 
                    style={{ borderBottom: "1px solid var(--border-glass)", transition: "background 0.2s ease" }}
                    className="hover-row"
                  >
                    <td style={{ padding: "0.75rem 1rem", color: "var(--text-secondary)" }}>
                      {new Date(h.timestamp).toLocaleString()}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", fontWeight: "600", color: "white" }}>
                      {h.pair}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      {h.horizon} días
                    </td>
                    <td style={{ padding: "0.75rem 1rem", color: "var(--accent-purple)" }}>
                      {(h.volatility * 100).toFixed(2)}%
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      {h.current_rate.toFixed(4)}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <span className={`badge ${h.optimal_day > 0 ? "badge-warning" : "badge-success"}`}>
                        {h.recommendation}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", fontWeight: "700", color: "var(--success)" }}>
                      ${h.expected_saving ? h.expected_saving.toFixed(2) : "0.00"}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", textAlign: "center" }}>
                      <button 
                        onClick={() => handleExport(h.id, `montecarlo_simulation_${h.pair.replace("/", "_")}_${h.id}.csv`)}
                        style={{ background: "transparent", border: "none", color: "var(--accent-blue)", cursor: "pointer" }}
                        title="Descargar CSV"
                        id={`btn-export-history-${h.id}`}
                      >
                        <Download size={16} />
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
