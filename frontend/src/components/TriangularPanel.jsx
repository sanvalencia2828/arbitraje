import React, { useState, useEffect, useRef } from "react";
import { api } from "../services/api";
import { TrendingUp, DollarSign, Play, Activity, RefreshCw, Layers, ShieldAlert, Award, Zap } from "lucide-react";

export default function TriangularPanel() {
  const [amount, setAmount] = useState(1000);
  const [threshold, setThreshold] = useState(0.3);
  const [dexFilter, setDexFilter] = useState("all");
  const [opportunities, setOpportunities] = useState([]);
  const [history, setHistory] = useState([]);
  const [marketPairs, setMarketPairs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [executingRoute, setExecutingRoute] = useState(null);
  const [executionResult, setExecutionResult] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const timerRef = useRef(null);

  useEffect(() => {
    fetchData();
    fetchHistory();
    fetchMarketStatus();
    
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (autoRefresh) {
      timerRef.current = setInterval(() => {
        fetchData(true);
        fetchMarketStatus();
      }, 5000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [autoRefresh, amount, threshold, dexFilter]);

  const fetchData = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const data = await api.getTriangularOpportunities(amount, threshold, dexFilter);
      setOpportunities(data);
    } catch (e) {
      console.error("Error fetching opportunities:", e);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  const fetchHistory = async () => {
    try {
      const data = await api.getTriangularHistory();
      setHistory(data);
    } catch (e) {
      console.error("Error fetching triangular history:", e);
    }
  };

  const fetchMarketStatus = async () => {
    try {
      const data = await api.getMarketPairs();
      setMarketPairs(data);
    } catch (e) {
      console.error("Error fetching market pairs status:", e);
    }
  };

  const executeRoute = async (opp) => {
    setExecutingRoute(opp.route_key);
    setExecutionResult(null);
    try {
      const res = await api.executeTriangularRoute({
        opportunity_id: opp.id,
        route_key: opp.route_key,
        reference_amount: amount
      });
      setExecutionResult(res);
      fetchHistory(); // Reload logs
    } catch (e) {
      setExecutionResult({
        status: "error",
        message: e.message || "Simulated execution failed"
      });
    } finally {
      setExecutingRoute(null);
    }
  };

  // Node locations in SVG (Pentagon Layout supporting SOL node)
  const nodes = {
    USDC: { x: 200, y: 50, color: "#0ea5e9", name: "USDC (Stable)", logo: "🪐" },
    BNB: { x: 340, y: 150, color: "#eab308", name: "BNB (Crypto)", logo: "🥞" },
    SOL: { x: 290, y: 320, color: "#a855f7", name: "SOL (Crypto)", logo: "🐳" },
    USDT: { x: 110, y: 320, color: "#22c55e", name: "USDT (Stable)", logo: "🥞" },
    EURC: { x: 60, y: 150, color: "#10b981", name: "EURC (Stable)", logo: "🦄" }
  };

  // Check if a connection is active based on opportunities
  const getActiveEdges = () => {
    const active = [];
    if (opportunities.length > 0) {
      const best = opportunities[0]; // Highlight the most profitable path
      const key = best.route_key;
      
      if (key === "usdt_usdc_eurc_usdt" || key === "usdt_usdc_eurc_usdt_binance") {
        active.push("USDT-USDC", "USDC-EURC", "EURC-USDT");
      } else if (key === "solana_orca_jupiter") {
        active.push("USDT-SOL", "SOL-USDC", "USDC-USDT");
      } else if (key === "bsc_pancakeswap") {
        active.push("USDT-BNB", "BNB-USDC", "USDC-USDT");
      } else if (key === "crosschain_jup_pancake") {
        active.push("USDT-USDC", "USDC-USDT");
      }
    }
    return active;
  };

  const activeEdges = getActiveEdges();

  const getActiveColor = () => {
    if (opportunities.length > 0) {
      const best = opportunities[0];
      const sources = best.legs.map(l => l.source).filter(s => s !== "bridge");
      const uniqueSources = new Set(sources);
      if (uniqueSources.size > 1) {
        return "#f43f5e"; // Rose pink for crossDEX routes
      }
    }
    return "#06b6d4"; // Cyan for singleDEX routes
  };

  const activeColor = getActiveColor();

  const renderArrow = (fromNode, toNode, label, isActive) => {
    const from = nodes[fromNode];
    const to = nodes[toNode];
    if (!from || !to) return null;
    const edgeId = `${fromNode}-${toNode}`;
    
    // Calculate control point for curve so bidirectional lines don't overlap
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.sqrt(dx*dx + dy*dy);
    
    // Normal vector
    const nx = -dy / len;
    const ny = dx / len;
    
    // Offset for bidirectionality
    const offset = 12;
    const fromX = from.x + nx * offset;
    const fromY = from.y + ny * offset;
    const toX = to.x + nx * offset;
    const toY = to.y + ny * offset;
    
    // Retrieve DEX source if active
    let legSource = "";
    if (opportunities[0] && opportunities[0].legs && isActive) {
      const leg = opportunities[0].legs.find(l => {
        const actionLower = l.action.toLowerCase();
        const fromLower = fromNode.toLowerCase();
        const toLower = toNode.toLowerCase();
        return (actionLower.includes(fromLower) && actionLower.includes(toLower)) ||
               (l.pair.toLowerCase().includes(fromLower) && l.pair.toLowerCase().includes(toLower));
      });
      if (leg) legSource = leg.source;
    }

    const sourceLogos = {
      uniswap_v3: "🦄 UniV3",
      pancakeswap_v2: "🥞 Pancake",
      orca: "🐳 Orca",
      jupiter: "🪐 Jupiter",
      binance: "🟡 Binance",
      bridge: "🌉 Bridge"
    };

    const sourceText = sourceLogos[legSource] || "";
    const displayLabel = sourceText ? `${label} (${sourceText})` : label;
    const hasSource = sourceText !== "";
    const rectWidth = hasSource ? 100 : 60;
    const rectX = hasSource ? -50 : -30;
    
    // Arrow marker
    const markerId = isActive ? (activeColor === "#f43f5e" ? "arrow-active-cross" : "arrow-active") : "arrow-inactive";

    return (
      <g key={edgeId}>
        <path
          d={`M ${fromX} ${fromY} L ${toX} ${toY}`}
          stroke={isActive ? activeColor : "rgba(255,255,255,0.15)"}
          strokeWidth={isActive ? 3.5 : 1.5}
          fill="none"
          markerEnd={`url(#${markerId})`}
          className={isActive ? "glowing-path" : ""}
          style={{ strokeDasharray: isActive ? "8, 5" : "none", animation: isActive ? "dash 20s linear infinite" : "none" }}
        />
        {/* Connection pricing tooltip */}
        <g transform={`translate(${(fromX + toX)/2 + nx*15}, ${(fromY + toY)/2 + ny*15})`}>
          <rect
            x={rectX}
            y="-10"
            width={rectWidth}
            height="20"
            rx="4"
            fill="rgba(15,23,42,0.9)"
            stroke={isActive ? activeColor : "rgba(255,255,255,0.1)"}
            strokeWidth="1"
          />
          <text
            fill={isActive ? activeColor : "#94a3b8"}
            fontSize="9"
            fontWeight="bold"
            textAnchor="middle"
            alignmentBaseline="middle"
            y="2"
          >
            {displayLabel}
          </text>
        </g>
      </g>
    );
  };

  // Extract prices for labels
  const getPairPrice = (pair) => {
    const p = marketPairs.find(m => m.pair === pair);
    return p ? p.price.toFixed(4) : "1.000";
  };

  return (
    <div className="triangular-container">
      {/* Top Controls Grid */}
      <div className="glass-panel" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
        <h3 className="section-title" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Layers size={18} className="text-cyan" />
          Filtros de Arbitraje Triangular
        </h3>
        
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1.25rem", marginTop: "1rem" }}>
          <div>
            <label className="input-label">Monto de Referencia (USD)</label>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: "0.75rem", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }}>$</span>
              <input
                type="number"
                className="input-field"
                style={{ paddingLeft: "1.75rem" }}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
          </div>
          
          <div>
            <label className="input-label">Umbral de Ganancia Mínima (%)</label>
            <input
              type="number"
              step="0.05"
              className="input-field"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="input-label">Filtrar por DEX / Cadena</label>
            <select
              className="input-field"
              value={dexFilter}
              onChange={(e) => setDexFilter(e.target.value)}
              id="select-dex-filter"
            >
              <option value="all">Todos los DEXs</option>
              <option value="uniswap_v3">Uniswap V3 (Ethereum)</option>
              <option value="pancakeswap_v2">PancakeSwap V2 (BSC)</option>
              <option value="orca">Orca (Solana)</option>
              <option value="jupiter">Jupiter (Solana)</option>
              <option value="binance">Binance (CEX)</option>
            </select>
          </div>
          
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <button 
                className="btn btn-primary"
                onClick={() => fetchData()}
                disabled={loading}
                style={{ flex: 1 }}
              >
                {loading ? <RefreshCw className="spin-animation" size={16} /> : <RefreshCw size={16} />}
                Actualizar
              </button>
              
              <button 
                className={`btn ${autoRefresh ? 'btn-success' : 'btn-secondary'}`}
                onClick={() => setAutoRefresh(!autoRefresh)}
                title="Actualización Automática cada 5s"
              >
                <Activity size={16} className={autoRefresh ? "pulse-animation" : ""} />
                {autoRefresh ? "Auto On" : "Auto Off"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Graph & Live Prices Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(350px, 1fr))", gap: "1.5rem", marginBottom: "1.5rem" }}>
        
        {/* Network Diagram */}
        <div className="glass-panel" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <h4 style={{ alignSelf: "flex-start", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Zap size={16} className="text-cyan animate-pulse" />
            Mapa de Conectividad & Arbitraje
          </h4>
          
          <svg width="400" height="400" viewBox="0 0 400 400" style={{ background: "rgba(15, 23, 42, 0.3)", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.05)" }}>
            <defs>
              <marker id="arrow-inactive" viewBox="0 0 10 10" refX="20" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(255,255,255,0.3)" />
              </marker>
              <marker id="arrow-active" viewBox="0 0 10 10" refX="20" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#06b6d4" />
              </marker>
              <marker id="arrow-active-cross" viewBox="0 0 10 10" refX="20" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#f43f5e" />
              </marker>
              <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="6" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Arrows */}
            {renderArrow("USDT", "USDC", getPairPrice("USDC/USDT"), activeEdges.includes("USDT-USDC"))}
            {renderArrow("USDC", "USDT", getPairPrice("USDC/USDT"), activeEdges.includes("USDC-USDT"))}

            {renderArrow("USDT", "BNB", getPairPrice("BNB/USDT"), activeEdges.includes("USDT-BNB"))}
            {renderArrow("BNB", "USDT", getPairPrice("BNB/USDT"), activeEdges.includes("BNB-USDT"))}

            {renderArrow("USDC", "EURC", getPairPrice("EURC/USDC"), activeEdges.includes("USDC-EURC"))}
            {renderArrow("EURC", "USDC", getPairPrice("EURC/USDC"), activeEdges.includes("EURC-USDC"))}

            {renderArrow("USDT", "EURC", getPairPrice("EURC/USDT"), activeEdges.includes("USDT-EURC"))}
            {renderArrow("EURC", "USDT", getPairPrice("EURC/USDT"), activeEdges.includes("EURC-USDT"))}

            {renderArrow("BNB", "USDC", getPairPrice("BNB/USDT"), activeEdges.includes("BNB-USDC"))}
            {renderArrow("USDC", "BNB", getPairPrice("BNB/USDT"), activeEdges.includes("USDC-BNB"))}

            {renderArrow("USDT", "SOL", "MOCK", activeEdges.includes("USDT-SOL"))}
            {renderArrow("SOL", "USDC", "MOCK", activeEdges.includes("SOL-USDC"))}

            {/* Nodes */}
            {Object.entries(nodes).map(([key, n]) => (
              <g key={key} transform={`translate(${n.x}, ${n.y})`}>
                <circle
                  r="26"
                  fill="rgba(15,23,42,0.9)"
                  stroke={n.color}
                  strokeWidth="2.5"
                  filter="url(#glow)"
                />
                <circle
                  r="22"
                  fill="rgba(30,41,59,0.5)"
                  stroke={n.color}
                  strokeWidth="1"
                />
                <text
                  fill="white"
                  fontSize="10"
                  fontWeight="bold"
                  textAnchor="middle"
                  alignmentBaseline="middle"
                  y="-2"
                >
                  {key}
                </text>
                <text
                  fill="white"
                  fontSize="8"
                  textAnchor="middle"
                  alignmentBaseline="middle"
                  y="10"
                >
                  {n.logo}
                </text>
              </g>
            ))}
          </svg>
          
          <div style={{ display: "flex", gap: "1rem", marginTop: "1rem", fontSize: "0.72rem", color: "var(--text-muted)", flexWrap: "wrap", justifyContent: "center" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
              <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", background: "rgba(255,255,255,0.15)" }}></span>
              Conexión Inactiva
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
              <span className="pulse-animation" style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", background: "#06b6d4" }}></span>
              Arbitraje Nativo Activo
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
              <span className="pulse-animation" style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", background: "#f43f5e" }}></span>
              Arbitraje Cross-DEX Activo (Rose)
            </span>
          </div>
        </div>

        {/* Live Market Prices */}
        <div className="glass-panel" style={{ padding: "1.5rem" }}>
          <h4 style={{ marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Activity size={16} className="text-emerald" />
            Tasas de Mercado en Tiempo Real
          </h4>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {marketPairs.map((pair, idx) => (
              <div 
                key={idx}
                className="market-pair-row"
                style={{ 
                  display: "flex", 
                  justifyContent: "space-between", 
                  alignItems: "center", 
                  padding: "0.75rem 1rem", 
                  background: "rgba(255,255,255,0.02)", 
                  borderRadius: "8px",
                  border: "1px solid rgba(255,255,255,0.05)" 
                }}
              >
                <div>
                  <div style={{ fontWeight: "700", color: "white", fontSize: "0.95rem" }}>{pair.pair}</div>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Origen: {pair.source}</div>
                </div>
                
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: "monospace", fontSize: "1.1rem", fontWeight: "700", color: "var(--accent-cyan)" }}>
                    {pair.price.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 6 })}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "var(--success)" }}>
                    Spread: {pair.spread_pct.toFixed(3)}%
                  </div>
                </div>
              </div>
            ))}
            {marketPairs.length === 0 && (
              <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "2rem" }}>
                Comprobando conexión con Binance y Uniswap...
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Active Opportunities Section */}
      <div className="glass-panel" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
        <h3 className="section-title" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <TrendingUp size={18} className="text-yellow" />
          Oportunidades de Arbitraje Triangular Activas
        </h3>

        <div style={{ overflowX: "auto", marginTop: "1rem" }}>
          <table className="pool-table">
            <thead>
              <tr>
                <th>Ruta del Triángulo</th>
                <th>Ganancia Esperada (%)</th>
                <th>Profit Estimado (USD)</th>
                <th>Secuencia del Ciclo</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {opportunities.map((opp, idx) => (
                <tr key={idx} style={{ background: idx === 0 ? "rgba(6,182,212,0.05)" : "none" }}>
                  <td style={{ fontWeight: "bold", color: "white" }}>
                    {idx === 0 && <Award size={14} className="text-yellow" style={{ marginRight: "0.25rem", display: "inline" }} />}
                    {opp.route_name}
                  </td>
                  <td style={{ color: "var(--success)", fontWeight: "bold" }}>
                    +{opp.net_profit_percent.toFixed(3)}%
                  </td>
                  <td style={{ color: "white", fontWeight: "bold" }}>
                    ${opp.profit_usd.toFixed(2)} USD
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.25rem", flexWrap: "wrap" }}>
                      {opp.legs.map((leg, legIdx) => (
                        <span key={legIdx} style={{ fontSize: "0.75rem" }}>
                          <span className="badge badge-info">{leg.action} ({leg.rate.toFixed(3)})</span>
                          {legIdx < opp.legs.length - 1 && <span style={{ color: "var(--text-muted)", margin: "0 0.15rem" }}>→</span>}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => executeRoute(opp)}
                      disabled={executingRoute === opp.route_key}
                    >
                      {executingRoute === opp.route_key ? (
                        <>
                          <RefreshCw className="spin-animation" size={12} />
                          Ejecutando...
                        </>
                      ) : (
                        <>
                          <Play size={12} />
                          Simular Ejecución
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
              {opportunities.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", color: "var(--text-muted)", padding: "2rem" }}>
                    {loading ? "Buscando oportunidades en Binance y Uniswap..." : "No se encontraron oportunidades que superen el umbral especificado."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Execution Results Notification */}
        {executionResult && (
          <div 
            className={`alert ${executionResult.status === "success" ? "alert-success" : "alert-danger"}`}
            style={{ 
              marginTop: "1rem", 
              padding: "1rem", 
              borderRadius: "8px", 
              display: "flex", 
              justifyContent: "space-between", 
              alignItems: "center" 
            }}
          >
            <div>
              <h5 style={{ fontWeight: "700", marginBottom: "0.25rem" }}>
                {executionResult.status === "success" ? "¡Simulación de Arbitraje Exitosa!" : "Error en la Ejecución"}
              </h5>
              <p style={{ fontSize: "0.85rem", margin: 0 }}>
                {executionResult.message} 
                {executionResult.status === "success" && ` | Retorno Estimado: $${executionResult.estimated_net_profit_usd.toFixed(2)} USD`}
              </p>
            </div>
            <button 
              className="btn btn-secondary btn-sm"
              onClick={() => setExecutionResult(null)}
            >
              Cerrar
            </button>
          </div>
        )}
      </div>

      {/* History Log Table */}
      <div className="glass-panel" style={{ padding: "1.5rem" }}>
        <h3 className="section-title">Historial de Oportunidades Registradas</h3>
        
        <div style={{ overflowX: "auto", marginTop: "1rem" }}>
          <table className="pool-table" style={{ fontSize: "0.85rem" }}>
            <thead>
              <tr>
                <th>Fecha/Hora</th>
                <th>Ruta</th>
                <th>Spread (%)</th>
                <th>Ganancia Estimada</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {history.map((log) => {
                const routeName = log.route.map(r => r.pair.split(" ")[0]).join(" → ");
                return (
                  <tr key={log.id}>
                    <td style={{ color: "var(--text-muted)" }}>{log.timestamp}</td>
                    <td style={{ color: "white", fontWeight: "600" }}>{routeName}</td>
                    <td style={{ color: "var(--success)" }}>+{log.net_profit_percent.toFixed(3)}%</td>
                    <td>${log.profit_usd.toFixed(2)} USD</td>
                    <td>
                      {log.executed ? (
                        <span className="badge badge-success">Simulada</span>
                      ) : (
                        <span className="badge badge-info">Detectada</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {history.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", color: "var(--text-muted)", padding: "1.5rem" }}>
                    Aún no hay registros en la base de datos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
