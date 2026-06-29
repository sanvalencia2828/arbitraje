import React, { useState, useEffect } from "react";
import { api } from "./services/api";
import "./App.css";
import ArbitragePanel from "./components/ArbitragePanel";
import MonteCarloSimulator from "./components/MonteCarloSimulator";
import AlertConfig from "./components/AlertConfig";
import TriangularPanel from "./components/TriangularPanel";
import BacktestingPanel from "./components/BacktestingPanel";
import CapitalAllocationPanel from "./components/CapitalAllocationPanel";
import ConversionOptimizer from "./components/ConversionOptimizer";
import MarketOverview from "./components/MarketOverview";
import ChainSelectorPanel from "./components/ChainSelectorPanel";
import SentimentPanel from "./components/SentimentPanel";
import ManualPoolsPanel from "./components/ManualPoolsPanel";
import StrategyDocsPanel from "./components/StrategyDocsPanel";
import LendingOptimizer from "./components/LendingOptimizer";
import SavingsPlanPanel from "./components/SavingsPlanPanel";
import PoolComparatorPanel from "./components/PoolComparatorPanel";
import {
  TrendingUp, BarChart2, Bell, LayoutDashboard, Globe, ArrowRight, RefreshCw, AlertTriangle, ShieldCheck, DollarSign, Layers, Zap, Database, PieChart, Activity, BookOpen, Plus, Landmark, PiggyBank, GitCompare
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid
} from "recharts";

export default function App() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [connectionStatus, setConnectionStatus] = useState("checking");

  // Dashboard states
  const [eurcData, setEurcData] = useState(null);
  const [brlData, setBrlData] = useState(null);
  const [copData, setCopData] = useState(null);
  const [alertCount, setAlertCount] = useState(0);
  const [recentLogs, setRecentLogs] = useState([]);
  const [bestTriangular, setBestTriangular] = useState(null);
  const [conversionRec, setConversionRec] = useState(null);
  const [allocationData, setAllocationData] = useState(null);
  const [latestBacktest, setLatestBacktest] = useState(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [sentimentData, setSentimentData] = useState(null);
  const [activeOpps, setActiveOpps] = useState([]);
  const [brlRecommendation, setBrlRecommendation] = useState(null);
  const [copRecommendation, setCopRecommendation] = useState(null);


  useEffect(() => {
    checkBackendConnection();
    loadDashboardData();
  }, []);

  const checkBackendConnection = async () => {
    try {
      const res = await fetch("http://127.0.0.1:8000/");
      if (res.ok) {
        setConnectionStatus("online");
      } else {
        setConnectionStatus("offline");
      }
    } catch (e) {
      setConnectionStatus("offline");
    }
  };

  const loadDashboardData = async () => {
    setLoadingDashboard(true);
    try {
      // Fetch EURC/USDC
      const eurc = await api.getArbitrageSpot();
      setEurcData(eurc);

      // Fetch active opportunities
      try {
        const opps = await api.getActiveOpportunities();
        setActiveOpps(opps);
      } catch (err) {
        console.error("Error loading active opportunities:", err);
      }

      // Fetch simulation recommendations
      try {
        const sims = await api.getSimulationHistory();
        const latestBrl = sims.find(s => s.pair === "USD/BRL");
        const latestCop = sims.find(s => s.pair === "USD/COP");
        setBrlRecommendation(latestBrl);
        setCopRecommendation(latestCop);
      } catch (err) {
        console.error("Error loading simulation history for dashboard:", err);
      }

      // Fetch USD/BRL
      const brl = await api.getPairStats("USD/BRL");
      setBrlData(brl);


      // Fetch USD/COP
      const cop = await api.getPairStats("USD/COP");
      setCopData(cop);

      // Fetch active configs and logs
      const alerts = await api.getAlertConfigs();
      setAlertCount(alerts.length);

      const logs = await api.getAlertLogs();
      setRecentLogs(logs.slice(0, 3)); // show top 3 recent logs

      // Fetch best active triangular opportunity
      try {
        const triOpps = await api.getTriangularOpportunities(1000, 0.1);
        if (triOpps && triOpps.length > 0) {
          setBestTriangular(triOpps[0]);
        } else {
          setBestTriangular(null);
        }
      } catch (err) {
        console.error("Error loading best triangular opportunity:", err);
      }

      // Fetch conversion recommendation
      try {
        const conv = await api.optimizeConversion({
          source: "BRL",
          target: "COP",
          amount: 10000,
          horizon: 30,
          risk_profile: "moderate"
        });
        if (conv) {
          setConversionRec(conv);
        }
      } catch (err) {
        console.error("Error loading conversion recommendation:", err);
      }

      // Fetch capital allocation recommendation
      try {
        const alloc = await api.getCapitalAllocation(10000.0, 2.0, 0.4);
        setAllocationData(alloc);
      } catch (err) {
        console.error("Error loading capital allocation:", err);
      }

      // Fetch latest backtest result
      try {
        const backtests = await api.getBacktestResults();
        if (backtests && backtests.length > 0) {
          setLatestBacktest(backtests[0]);
        }
      } catch (err) {
        console.error("Error loading latest backtest:", err);
      }

      // Fetch market sentiment
      try {
        const sentiment = await api.getMarketSentiment();
        setSentimentData(sentiment);
      } catch (err) {
        console.error("Error loading market sentiment:", err);
      }
    } catch (e) {
      console.error("Error loading dashboard summaries:", e);
    } finally {
      setLoadingDashboard(false);
    }
  };



  return (
    <div className="app-container">
      {/* Top Header Navbar */}
      <header className="app-header">
        <div className="brand">
          <div className="brand-logo">Ω</div>
          <div>
            <h1 className="brand-title">Antigravity Finance</h1>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "block", marginTop: "-0.2rem" }}>
              EURC Arbitrage & FX Monte Carlo Sim
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          {connectionStatus === "online" ? (
            <span className="badge badge-success" style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
              <ShieldCheck size={12} />
              API Servidor Online
            </span>
          ) : connectionStatus === "offline" ? (
            <span className="badge badge-danger" style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
              <AlertTriangle size={12} />
              API Servidor Desconectado
            </span>
          ) : (
            <span className="badge badge-warning" style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
              Comprobando...
            </span>
          )}
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="tabs-container">
        <button
          className={`tab-btn ${activeTab === "dashboard" ? "active" : ""}`}
          onClick={() => { setActiveTab("dashboard"); loadDashboardData(); }}
          id="tab-dashboard"
        >
          <LayoutDashboard size={16} />
          Panel General
        </button>
        <button
          className={`tab-btn ${activeTab === "arbitrage" ? "active" : ""}`}
          onClick={() => setActiveTab("arbitrage")}
          id="tab-arbitrage"
        >
          <TrendingUp size={16} />
          EURC/USDC Arbitraje
        </button>
        <button
          className={`tab-btn ${activeTab === "montecarlo" ? "active" : ""}`}
          onClick={() => setActiveTab("montecarlo")}
          id="tab-montecarlo"
        >
          <BarChart2 size={16} />
          Simulador Monte Carlo
        </button>
        <button
          className={`tab-btn ${activeTab === "triangular" ? "active" : ""}`}
          onClick={() => setActiveTab("triangular")}
          id="tab-triangular"
        >
          <Layers size={16} />
          Arbitraje Triangular
        </button>
        <button
          className={`tab-btn ${activeTab === "backtesting" ? "active" : ""}`}
          onClick={() => setActiveTab("backtesting")}
          id="tab-backtesting"
        >
          <RefreshCw size={16} />
          Backtesting
        </button>
        <button
          className={`tab-btn ${activeTab === "alerts" ? "active" : ""}`}
          onClick={() => setActiveTab("alerts")}
          id="tab-alerts"
        >
          <Bell size={16} />
          Alertas
        </button>
        <button
          className={`tab-btn ${activeTab === "allocation" ? "active" : ""}`}
          onClick={() => setActiveTab("allocation")}
          id="tab-allocation"
        >
          <PieChart size={16} />
          Capital
        </button>
        <button
          className={`tab-btn ${activeTab === "conversion" ? "active" : ""}`}
          onClick={() => setActiveTab("conversion")}
          id="tab-conversion"
        >
          <Globe size={16} />
          Conversión BRL/COP
        </button>
        <button
          className={`tab-btn ${activeTab === "markets" ? "active" : ""}`}
          onClick={() => setActiveTab("markets")}
          id="tab-markets"
        >
          <Activity size={16} />
          Mercados
        </button>
        <button
          className={`tab-btn ${activeTab === "chains" ? "active" : ""}`}
          onClick={() => setActiveTab("chains")}
          id="tab-chains"
        >
          <Layers size={16} />
          Chain Selector
        </button>
        <button
          className={`tab-btn ${activeTab === "sentiment" ? "active" : ""}`}
          onClick={() => setActiveTab("sentiment")}
          id="tab-sentiment"
        >
          <Activity size={16} />
          Sentimiento
        </button>
        <button
          className={`tab-btn ${activeTab === "pools" ? "active" : ""}`}
          onClick={() => setActiveTab("pools")}
          id="tab-pools"
        >
          <Database size={16} />
          Pools Manuales
        </button>
        <button
          className={`tab-btn ${activeTab === "poolcompare" ? "active" : ""}`}
          onClick={() => setActiveTab("poolcompare")}
          id="tab-poolcompare"
        >
          <GitCompare size={16} />
          Comparar Pools
        </button>
        <button
          className={`tab-btn ${activeTab === "strategy" ? "active" : ""}`}
          onClick={() => setActiveTab("strategy")}
          id="tab-strategy"
        >
          <BookOpen size={16} />
          Estrategia
        </button>
        <button
          className={`tab-btn ${activeTab === "lending" ? "active" : ""}`}
          onClick={() => setActiveTab("lending")}
          id="tab-lending"
        >
          <Landmark size={16} />
          Préstamos BRL/COP
        </button>
        <button
          className={`tab-btn ${activeTab === "savings" ? "active" : ""}`}
          onClick={() => setActiveTab("savings")}
          id="tab-savings"
        >
          <PiggyBank size={16} />
          Plan Ahorro
        </button>
      </div>

      {/* Tab Pages rendering */}
      <main>
        {activeTab === "dashboard" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>

            {/* Loading summary indicator */}
            {loadingDashboard && (
              <div style={{ display: "flex", alignItems: "center", justifySelf: "center", gap: "0.5rem", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                <RefreshCw size={14} className="spin-animation" />
                Actualizando resúmenes del dashboard...
              </div>
            )}

            {/* Indicadores de Contexto de Mercado (Commodities & Stablecoins) */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h3 style={{ fontSize: "1.2rem", color: "white", margin: "0 0 0.25rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Globe size={18} style={{ color: "var(--accent-cyan)" }} />
                Indicadores de Contexto Macroeconómico
              </h3>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>

                {/* Petróleo WTI (USDOIL) Card */}
                <div
                  className="glass-panel"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.5rem",
                    borderLeft: "4px solid var(--warning)",
                    background: "rgba(245, 158, 11, 0.02)"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Precio del Petróleo WTI (USDOIL)</span>
                    <Globe size={16} style={{ color: "var(--warning)" }} />
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
                    <span style={{ fontSize: "1.8rem", fontWeight: "800", color: "white" }}>
                      {sentimentData ? `$${sentimentData.cop.price.toFixed(2)}` : "$75.00"} <span style={{ fontSize: "1rem", fontWeight: "normal", color: "var(--text-muted)" }}>USD/bbl</span>
                    </span>
                    <span style={{ fontSize: "0.8rem", color: sentimentData?.cop.slope === "positive" ? "var(--success)" : "var(--danger)", display: "inline-flex", alignItems: "center", gap: "0.1rem", fontWeight: "600" }}>
                      {sentimentData?.cop.slope === "positive" ? "▲" : "▼"} Tendencia
                    </span>
                  </div>
                  {sentimentData && (
                    <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
                      <span className={`badge ${sentimentData.cop.status === "strong" ? "badge-danger" : sentimentData.cop.status === "weak" ? "badge-success" : "badge-warning"}`} style={{ marginRight: "0.5rem", fontSize: "0.65rem" }}>
                        {sentimentData.cop.badge}
                      </span>
                      <div style={{ marginTop: "0.4rem", color: "var(--text-secondary)", lineHeight: "1.3" }}>
                        {sentimentData.cop.message}
                      </div>
                    </div>
                  )}
                </div>

                {/* EURC / USDC Deviation Card */}
                <div
                  className="glass-panel"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.5rem",
                    borderLeft: "4px solid var(--accent-cyan)",
                    background: "rgba(0, 242, 254, 0.02)"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Paridad EURC/USDC (Premium)</span>
                    <TrendingUp size={16} style={{ color: "var(--accent-cyan)" }} />
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
                    <span style={{ fontSize: "1.8rem", fontWeight: "800", color: "white" }}>
                      {sentimentData ? `${sentimentData.brl.deviation_pips >= 0 ? "+" : ""}${sentimentData.brl.deviation_pips} pips` : "+25 pips"}
                    </span>
                    <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                      Precio Spot: {sentimentData ? sentimentData.brl.price.toFixed(4) : "1.0025"}
                    </span>
                  </div>
                  {sentimentData && (
                    <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.5rem" }}>
                      <span className={`badge ${sentimentData.brl.status === "opportunity" ? "badge-success" : sentimentData.brl.status === "risk" ? "badge-danger" : "badge-info"}`} style={{ marginRight: "0.5rem", fontSize: "0.65rem" }}>
                        {sentimentData.brl.badge}
                      </span>
                      <div style={{ marginTop: "0.4rem", color: "var(--text-secondary)", lineHeight: "1.3" }}>
                        {sentimentData.brl.message}
                      </div>
                    </div>
                  )}
                </div>

              </div>
            </div>

            {/* Dashboard Summary Widgets Grid */}
            <div className="dashboard-grid">

              {/* EURC / USDC Card */}
              <div
                className="glass-panel dashboard-card arbitrage-card"
                onClick={() => setActiveTab("arbitrage")}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Par EURC/USDC (Live)</span>
                  <TrendingUp size={18} style={{ color: "var(--accent-cyan)" }} />
                </div>
                <div style={{ fontSize: "1.8rem", fontWeight: "800", color: "white" }}>
                  {eurcData ? eurcData.price.toFixed(6) : "1.0000"}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    Spread: {eurcData ? eurcData.spread_pct.toFixed(4) : "0.00"}%
                  </span>
                  {eurcData?.arbitrage_opportunity ? (
                    <span className="badge badge-danger" style={{ fontSize: "0.65rem" }}>Activo</span>
                  ) : (
                    <span className="badge badge-success" style={{ fontSize: "0.65rem" }}>Equilibrado</span>
                  )}
                </div>
              </div>

              {/* USD / BRL Card */}
              <div
                className="glass-panel dashboard-card brl-card"
                onClick={() => setActiveTab("montecarlo")}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Par USD/BRL</span>
                  <Globe size={18} style={{ color: "var(--success)" }} />
                </div>
                <div style={{ fontSize: "1.8rem", fontWeight: "800", color: "white" }}>
                  {brlData ? brlData.spot.toFixed(4) : "5.1500"}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    Vol. Anual: {brlData ? (brlData.annual_volatility * 100).toFixed(2) : "12.0"}%
                  </span>
                  <span className={`badge ${brlRecommendation?.recommendation === "Ejecutar ahora" ? "badge-success" : brlRecommendation ? "badge-warning" : "badge-info"}`} style={{ fontSize: "0.65rem" }}>
                    {brlRecommendation ? brlRecommendation.recommendation : "Monte Carlo"}
                  </span>
                </div>
              </div>

              {/* USD / COP Card */}
              <div
                className="glass-panel dashboard-card cop-card"
                onClick={() => setActiveTab("montecarlo")}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Par USD/COP</span>
                  <Globe size={18} style={{ color: "var(--accent-purple)" }} />
                </div>
                <div style={{ fontSize: "1.8rem", fontWeight: "800", color: "white" }}>
                  {copData ? copData.spot.toFixed(2) : "3850.00"}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    Vol. Anual: {copData ? (copData.annual_volatility * 100).toFixed(2) : "15.0"}%
                  </span>
                  <span className={`badge ${copRecommendation?.recommendation === "Ejecutar ahora" ? "badge-success" : copRecommendation ? "badge-warning" : "badge-info"}`} style={{ fontSize: "0.65rem" }}>
                    {copRecommendation ? copRecommendation.recommendation : "Monte Carlo"}
                  </span>
                </div>
              </div>


              {/* Alert Config Card */}
              <div
                className="glass-panel dashboard-card alerts-card"
                onClick={() => setActiveTab("alerts")}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Alertas Configuradas</span>
                  <Bell size={18} style={{ color: "var(--accent-pink)" }} />
                </div>
                <div style={{ fontSize: "1.8rem", fontWeight: "800", color: "white" }}>
                  {alertCount}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    Infracciones de umbral
                  </span>
                  <span className="badge badge-warning" style={{ fontSize: "0.65rem" }}>Activas</span>
                </div>
              </div>

              {/* Triangular Arbitrage Card */}
              <div
                className="glass-panel dashboard-card triangular-card"
                onClick={() => setActiveTab("triangular")}
                style={{ cursor: "pointer" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Arbitraje Triangular (Mejor)</span>
                  <Layers size={18} style={{ color: "var(--warning)" }} />
                </div>
                <div style={{ fontSize: "1.5rem", fontWeight: "800", color: "white" }}>
                  {bestTriangular ? `+${bestTriangular.net_profit_percent.toFixed(3)}%` : "0.000%"}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.2rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {bestTriangular ? bestTriangular.route_name : "Sin Oportunidades"}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.8rem" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Retorno: {bestTriangular ? `$${bestTriangular.profit_usd.toFixed(2)}` : "$0.00"} USD
                  </span>
                  {bestTriangular ? (
                    <span className="badge badge-success" style={{ fontSize: "0.65rem" }}>Profit</span>
                  ) : (
                    <span className="badge badge-secondary" style={{ fontSize: "0.65rem" }}>Neutro</span>
                  )}
                </div>
              </div>

              {/* Conversion Rec Card */}
              <div
                className="glass-panel dashboard-card conversion-card"
                onClick={() => setActiveTab("montecarlo")}
                style={{ cursor: "pointer" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Conversión Óptima BRL/COP</span>
                  <Globe size={18} style={{ color: "var(--success)" }} />
                </div>
                <div style={{ fontSize: "1.3rem", fontWeight: "800", color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {conversionRec ? conversionRec.routes[conversionRec.best_route].recommendation : "Ejecutar ahora"}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
                  Ruta: {conversionRec ? conversionRec.routes[conversionRec.best_route].name : "Ruta Directa Fiat"}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.8rem" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Ahorro: {conversionRec ? `$${conversionRec.routes[conversionRec.best_route].expected_saving.toFixed(2)}` : "$0.00"} USD
                  </span>
                  <span className="badge badge-info" style={{ fontSize: "0.65rem" }}>Multiactivo</span>
                </div>
              </div>

              {/* Capital Allocation Card */}
              <div
                className="glass-panel dashboard-card allocation-card"
                onClick={() => setActiveTab("dashboard")}
                style={{ cursor: "pointer" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Asignación de Capital (Total)</span>
                  <DollarSign size={18} style={{ color: "var(--accent-pink)" }} />
                </div>
                <div style={{ fontSize: "1.5rem", fontWeight: "800", color: "white" }}>
                  {allocationData ? `$${allocationData.allocated_capital.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "$0.00"} USD
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
                  Portfolio CVaR: {allocationData ? `${allocationData.portfolio_cvar_95.toFixed(2)}%` : "0.00%"}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.8rem" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    Reservado Cash: {allocationData ? `$${allocationData.cash_reserved.toFixed(2)}` : "$0.00"} USD
                  </span>
                  <span className="badge badge-warning" style={{ fontSize: "0.65rem" }}>Optimizado</span>
                </div>
              </div>

            </div>

            {/* Main Dashboard Rows */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(450px, 1fr))", gap: "1.5rem" }}>
              
              {/* Left Column: Active On-Chain Opportunities & Liquidity distribution */}
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                
                {/* Active Opportunities */}
                <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h3 style={{ fontSize: "1.1rem", color: "white", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <TrendingUp size={18} style={{ color: "var(--accent-pink)" }} />
                      Oportunidades de Arbitraje Activas
                    </h3>
                    <span className="badge badge-success" style={{ fontSize: "0.65rem" }}>
                      {activeOpps.length} detectadas
                    </span>
                  </div>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", marginTop: "-0.5rem" }}>
                    Monitoreo en tiempo real (monto de simulación: $1000 USD).
                  </p>
                  
                  <div style={{ maxHeight: "250px", overflowY: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid var(--border-glass)", color: "var(--text-muted)" }}>
                          <th style={{ padding: "0.5rem" }}>Par</th>
                          <th style={{ padding: "0.5rem" }}>Spread</th>
                          <th style={{ padding: "0.5rem" }}>Ganancia Neta</th>
                          <th style={{ padding: "0.5rem" }}>Riesgo</th>
                          <th style={{ padding: "0.5rem" }}>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeOpps.length === 0 ? (
                          <tr>
                            <td colSpan="5" style={{ padding: "1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
                              No hay oportunidades de arbitraje rentables activas.
                            </td>
                          </tr>
                        ) : (
                          activeOpps.map((opp) => (
                            <tr key={opp.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.02)" }}>
                              <td style={{ padding: "0.5rem", fontWeight: "600", color: "white" }}>{opp.pair_name}</td>
                              <td style={{ padding: "0.5rem", color: "var(--accent-pink)" }}>{opp.spread_pct.toFixed(3)}%</td>
                              <td style={{ padding: "0.5rem", color: "var(--success)", fontWeight: "600" }}>${opp.net_profit_usd.toFixed(2)}</td>
                              <td style={{ padding: "0.5rem" }}>
                                <span className={`badge ${opp.risk_score >= 60 ? "badge-danger" : opp.risk_score >= 30 ? "badge-warning" : "badge-success"}`} style={{ fontSize: "0.65rem", padding: "0.1rem 0.3rem" }}>
                                  {opp.risk_score.toFixed(0)}
                                </span>
                              </td>
                              <td style={{ padding: "0.5rem" }}>
                                <button
                                  className="glow-btn"
                                  style={{ padding: "0.2rem 0.4rem", fontSize: "0.7rem", minWidth: "auto", boxShadow: "none" }}
                                  onClick={() => setActiveTab("arbitrage")}
                                >
                                  Detalle
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Liquidity Chart Card (Simplified for dashboard) */}
                <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <h3 style={{ fontSize: "1.1rem", color: "white", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Database size={18} style={{ color: "var(--accent-purple)" }} />
                    Distribución de Liquidez Concentrada
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", marginTop: "-0.5rem" }}>
                    Ticks de profundidad del pool de referencia EURC/USDC.
                  </p>
                  
                  <div style={{ width: "100%", height: 180 }}>
                    {eurcData && eurcData.ticks ? (
                      <ResponsiveContainer>
                        <AreaChart
                          data={[...eurcData.ticks].sort((a,b)=>a.tickIdx-b.tickIdx).filter((t,i)=>i%5===0).slice(10,50)}
                          margin={{ top: 5, right: 5, left: -25, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="colorDashLiquidity" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="var(--accent-purple)" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="var(--accent-purple)" stopOpacity={0.0} />
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="price" stroke="var(--text-muted)" fontSize={9} tickFormatter={(v)=>Number(v).toFixed(4)} />
                          <YAxis stroke="var(--text-muted)" fontSize={9} tickFormatter={(v)=>(v/1e15).toFixed(0)+"T"} />
                          <Tooltip contentStyle={{ background: "rgba(10,15,30,0.95)", border: "1px solid var(--border-glass)", borderRadius: "8px", fontSize: "0.75rem" }} />
                          <Area type="step" dataKey="liquidityNet" stroke="var(--accent-purple)" strokeWidth={1.5} fillOpacity={1} fill="url(#colorDashLiquidity)" name="Liquidez" />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "2rem" }}>
                        Cargando profundidad del pool...
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Right Column: Forex Remittances Details & Capital Allocation */}
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                
                {/* Forex Remittance Details */}
                <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <h3 style={{ fontSize: "1.1rem", color: "white", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Globe size={18} style={{ color: "var(--success)" }} />
                    Gestión de Remesas Forex (USD/BRL & USD/COP)
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", marginTop: "-0.5rem" }}>
                    Análisis estadístico Monte Carlo para envío/recepción de USD.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    
                    {/* BRL Remittance */}
                    <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.01)", border: "1px solid var(--border-glass)", borderRadius: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: "600", color: "white" }}>
                        <span>USD / BRL</span>
                        <span className={`badge ${brlRecommendation?.recommendation === "Ejecutar ahora" ? "badge-success" : brlRecommendation ? "badge-warning" : "badge-info"}`}>
                          {brlRecommendation ? brlRecommendation.recommendation : "Cargando..."}
                        </span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.25rem" }}>
                        <span>Tipo de cambio: {brlData ? brlData.spot.toFixed(4) : "5.1500"}</span>
                        <span>Vol. Anual: {brlData ? (brlData.annual_volatility * 100).toFixed(2) : "12.0"}%</span>
                      </div>
                      {brlRecommendation && (
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.4rem" }}>
                          Intervalo Conf. (95%): {(brlRecommendation.current_rate * 0.95).toFixed(4)} - {(brlRecommendation.current_rate * 1.05).toFixed(4)} BRL
                        </div>
                      )}
                    </div>

                    {/* COP Remittance */}
                    <div style={{ padding: "0.75rem", background: "rgba(255,255,255,0.01)", border: "1px solid var(--border-glass)", borderRadius: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: "600", color: "white" }}>
                        <span>USD / COP</span>
                        <span className={`badge ${copRecommendation?.recommendation === "Ejecutar ahora" ? "badge-success" : copRecommendation ? "badge-warning" : "badge-info"}`}>
                          {copRecommendation ? copRecommendation.recommendation : "Cargando..."}
                        </span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--text-secondary)", marginTop: "0.25rem" }}>
                        <span>Tipo de cambio: {copData ? copData.spot.toFixed(2) : "3850.00"}</span>
                        <span>Vol. Anual: {copData ? (copData.annual_volatility * 100).toFixed(2) : "15.0"}%</span>
                      </div>
                      {copRecommendation && (
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.4rem" }}>
                          Intervalo Conf. (95%): {(copRecommendation.current_rate * 0.95).toFixed(2)} - {(copRecommendation.current_rate * 1.05).toFixed(2)} COP
                        </div>
                      )}
                    </div>

                  </div>
                </div>

                {/* Capital Allocation & Kelly Criterion */}
                <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <h3 style={{ fontSize: "1.1rem", color: "white", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <DollarSign size={18} style={{ color: "var(--accent-pink)" }} />
                    Kelly Asignación & Markowitz
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    {allocationData?.recommendations?.map((rec, index) => (
                      <div key={index} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", padding: "0.25rem 0" }}>
                        <span style={{ color: "white" }}>{rec.name}</span>
                        <span style={{ color: "var(--accent-cyan)", fontWeight: "600" }}>${rec.allocated_amount.toFixed(2)} USD</span>
                      </div>
                    ))}
                    <div style={{ height: "1px", background: "rgba(255,255,255,0.05)", margin: "0.3rem 0" }}></div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      <span>Portfolio CVaR (95%): {allocationData ? `${allocationData.portfolio_cvar_95.toFixed(2)}%` : "0.00%"}</span>
                      <span>Reserved: ${allocationData ? allocationData.cash_reserved.toFixed(2) : "0.00"} USD</span>
                    </div>
                  </div>
                </div>

              </div>

            </div>
          </div>
        )}

        {activeTab === "arbitrage" && <ArbitragePanel />}
        {activeTab === "montecarlo" && <MonteCarloSimulator />}
        {activeTab === "triangular" && <TriangularPanel />}
        {activeTab === "backtesting" && <BacktestingPanel />}
        {activeTab === "alerts" && <AlertConfig />}
        {activeTab === "allocation" && <CapitalAllocationPanel />}
        {activeTab === "conversion" && <ConversionOptimizer />}
        {activeTab === "markets" && <MarketOverview />}
        {activeTab === "chains" && <ChainSelectorPanel />}
        {activeTab === "sentiment" && <SentimentPanel />}
        {activeTab === "pools" && <ManualPoolsPanel />}
        {activeTab === "poolcompare" && <PoolComparatorPanel />}
        {activeTab === "strategy" && <StrategyDocsPanel />}
        {activeTab === "lending" && <LendingOptimizer />}
        {activeTab === "savings" && <SavingsPlanPanel />}
      </main>
    </div>
  );
}

