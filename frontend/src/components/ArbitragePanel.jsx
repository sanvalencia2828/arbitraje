import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine 
} from "recharts";
import { 
  RefreshCw, TrendingUp, DollarSign, Database, Plus, Trash2, ShieldAlert, AlertTriangle, ArrowRightLeft, Info, ToggleLeft, ToggleRight, Settings
} from "lucide-react";

export default function ArbitragePanel() {
  // Configured pairs
  const [pairs, setPairs] = useState([]);
  const [selectedPairId, setSelectedPairId] = useState("");
  const [loadingPairs, setLoadingPairs] = useState(false);

  // New Pair Form
  const [newBase, setNewBase] = useState("");
  const [newQuote, setNewQuote] = useState("");
  const [newPoolAddr, setNewPoolAddr] = useState("");
  const [newNetwork, setNewNetwork] = useState("ethereum");
  const [newFee, setNewFee] = useState(500);
  const [newDecBase, setNewDecBase] = useState(18);
  const [newDecQuote, setNewDecQuote] = useState(18);
  const [newFeedBase, setNewFeedBase] = useState("");
  const [newFeedQuote, setNewFeedQuote] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);

  // Active Spot / Pool state
  const [rpcUrl, setRpcUrl] = useState("");
  const [poolAddressOverride, setPoolAddressOverride] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [poolData, setPoolData] = useState(null);

  // Swap simulator states
  const [swapAmount, setSwapAmount] = useState(1000);
  const [swapDirection, setSwapDirection] = useState("EURC_to_USDC");
  const [swapLoading, setSwapLoading] = useState(false);
  const [swapResult, setSwapResult] = useState(null);
  const [swapError, setSwapError] = useState("");

  // Manual pool states
  const [manualLower, setManualLower] = useState(-50);
  const [manualUpper, setManualUpper] = useState(50);
  const [manualLiq, setManualLiq] = useState(100000000000000);
  const [manualList, setManualList] = useState([]);
  const [manualLoading, setManualLoading] = useState(false);

  // Active Opportunities list
  const [activeOpps, setActiveOpps] = useState([]);
  const [loadingOpps, setLoadingOpps] = useState(false);

  // Load pairs on mount
  useEffect(() => {
    loadPairs();
    loadActiveOpps();
  }, []);

  // When selected pair changes, reload spot data
  useEffect(() => {
    if (selectedPairId) {
      const activePair = pairs.find(p => p.id === parseInt(selectedPairId));
      if (activePair) {
        // Update swap direction based on base/quote
        setSwapDirection(`${activePair.base}_to_${activePair.quote}`);
        fetchSpotData(selectedPairId);
      }
    }
  }, [selectedPairId, pairs]);

  const loadPairs = async () => {
    setLoadingPairs(true);
    try {
      const list = await api.getArbitragePairs();
      setPairs(list);
      if (list.length > 0 && !selectedPairId) {
        setSelectedPairId(list[0].id.toString());
      }
    } catch (err) {
      console.error("Error loading pairs:", err);
    } finally {
      setLoadingPairs(false);
    }
  };

  const loadActiveOpps = async () => {
    setLoadingOpps(true);
    try {
      const list = await api.getActiveOpportunities();
      setActiveOpps(list);
    } catch (err) {
      console.error("Error loading active opportunities:", err);
    } finally {
      setLoadingOpps(false);
    }
  };

  const fetchSpotData = async (pairId = selectedPairId) => {
    if (!pairId) return;
    setLoading(true);
    setError("");
    try {
      const data = await api.getArbitrageSpot(rpcUrl, poolAddressOverride, pairId);
      setPoolData(data);
      fetchManualPools();
    } catch (err) {
      setError(err.message || "Error al obtener datos de la pool");
    } finally {
      setLoading(false);
    }
  };

  const fetchManualPools = async () => {
    try {
      const list = await api.getManualPools();
      // Filter list for current pool address
      const activePair = pairs.find(p => p.id === parseInt(selectedPairId));
      if (activePair) {
        const poolAddr = poolAddressOverride || activePair.pool_address;
        const filtered = list.filter(item => item.pool_address.toLowerCase() === poolAddr.toLowerCase());
        setManualList(filtered);
      }
    } catch (err) {
      console.error("Error fetching manual pools:", err);
    }
  };

  const handleCreatePair = async (e) => {
    e.preventDefault();
    try {
      await api.addArbitragePair({
        base: newBase,
        quote: newQuote,
        pool_address: newPoolAddr,
        network: newNetwork,
        fee: parseInt(newFee),
        decimals_base: parseInt(newDecBase),
        decimals_quote: parseInt(newDecQuote),
        chainlink_feed_base: newFeedBase || null,
        chainlink_feed_quote: newFeedQuote || null
      });
      // Reset form
      setNewBase("");
      setNewQuote("");
      setNewPoolAddr("");
      setNewFeedBase("");
      setNewFeedQuote("");
      setShowAddForm(false);
      
      // Reload
      loadPairs();
    } catch (err) {
      alert("Error al crear par: " + err.message);
    }
  };

  const handleTogglePair = async (id, currentStatus) => {
    try {
      await api.updateArbitragePair(id, { is_active: !currentStatus });
      loadPairs();
    } catch (err) {
      alert("Error al actualizar estado: " + err.message);
    }
  };

  const handleDeletePair = async (id) => {
    if (!confirm("¿Eliminar este par de arbitraje? Se borrará su configuración.")) return;
    try {
      await api.deleteArbitragePair(id);
      if (selectedPairId === id.toString()) {
        setSelectedPairId("");
        setPoolData(null);
      }
      loadPairs();
    } catch (err) {
      alert("Error al eliminar par: " + err.message);
    }
  };

  const handleSimulateSwap = async (e) => {
    e.preventDefault();
    setSwapLoading(true);
    setSwapError("");
    setSwapResult(null);
    try {
      const res = await api.simulateSwap(swapAmount, swapDirection, rpcUrl, poolAddressOverride, selectedPairId);
      setSwapResult(res);
    } catch (err) {
      setSwapError(err.message || "Error al simular swap");
    } finally {
      setSwapLoading(false);
    }
  };

  const handleAddManualPool = async (e) => {
    e.preventDefault();
    setManualLoading(true);
    try {
      const activePair = pairs.find(p => p.id === parseInt(selectedPairId));
      const activeAddress = poolAddressOverride || activePair?.pool_address || "0x7279c8821941655979c50c5512b9d3b145a366fb";
      await api.addManualPool({
        pool_address: activeAddress,
        tick_lower: parseInt(manualLower),
        tick_upper: parseInt(manualUpper),
        liquidity: parseFloat(manualLiq),
        network: activePair?.network || "mainnet"
      });
      fetchManualPools();
      fetchSpotData(); // Reload spot to update graph
    } catch (err) {
      alert("Error al agregar rango: " + err.message);
    } finally {
      setManualLoading(false);
    }
  };

  const handleDeleteManualPool = async (id) => {
    if (!confirm("¿Eliminar este rango de pool?")) return;
    try {
      await api.deleteManualPool(id);
      fetchManualPools();
      fetchSpotData(); // Reload spot to update graph
    } catch (err) {
      alert("Error al eliminar rango: " + err.message);
    }
  };

  // Helper to calculate pricing from ticks
  const tick_to_price = (tick) => {
    return 1.0001 ** tick;
  };

  // Process ticks for the Recharts Area Chart
  const getChartData = () => {
    if (!poolData || !poolData.ticks) return [];
    
    const sorted = [...poolData.ticks].sort((a, b) => a.tickIdx - b.tickIdx);
    
    let cumulative = 0;
    const items = [];
    
    sorted.forEach((t) => {
      cumulative += Number(t.liquidityNet);
      items.push({
        tick: t.tickIdx,
        price: Number(t.price),
        liquidity: Math.max(0, cumulative)
      });
    });

    const currentTick = poolData.current_tick;
    const filtered = items.filter(
      item => item.tick >= currentTick - 600 && item.tick <= currentTick + 600
    );

    return filtered.length > 0 ? filtered : items;
  };

  const chartData = getChartData();
  const spotPrice = poolData ? poolData.price : null;
  const activePair = pairs.find(p => p.id === parseInt(selectedPairId));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      
      {/* Top Selector Panel */}
      <div className="glass-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div className="brand-logo" style={{ fontSize: "1.2rem", width: "35px", height: "35px" }}>Ω</div>
          <div>
            <span style={{ fontSize: "0.85rem", color: "var(--text-muted)", display: "block" }}>Monitoreando Par de Arbitraje:</span>
            <select
              className="input-glass"
              value={selectedPairId}
              onChange={(e) => setSelectedPairId(e.target.value)}
              style={{ fontSize: "1.1rem", fontWeight: "700", border: "none", background: "none", color: "white", padding: "0 1.5rem 0 0", cursor: "pointer", width: "auto" }}
            >
              {pairs.map((p) => (
                <option key={p.id} value={p.id} style={{ background: "rgba(10,15,30,0.95)", color: "white" }}>
                  {p.base} / {p.quote} ({p.network.toUpperCase()})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button 
            className="glow-btn" 
            onClick={() => fetchSpotData()} 
            disabled={loading || !selectedPairId}
            style={{ padding: "0.5rem 1rem", fontSize: "0.9rem" }}
          >
            <RefreshCw size={14} className={loading ? "spin-animation" : ""} />
            Actualizar Spot
          </button>
          
          <button 
            className="glow-btn"
            style={{ padding: "0.5rem 1rem", fontSize: "0.9rem", background: "rgba(255,255,255,0.05)", boxShadow: "none" }}
            onClick={() => setShowAddForm(!showAddForm)}
          >
            <Settings size={14} />
            Gestionar Pares
          </button>
        </div>
      </div>

      {/* Add & Manage Pairs Form Drawer (Conditional) */}
      {showAddForm && (
        <div className="glass-panel" style={{ animation: "fadeIn 0.3s ease" }}>
          <h3 style={{ fontSize: "1.2rem", color: "white", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Settings size={18} style={{ color: "var(--accent-pink)" }} />
            Configuración de Pares de Arbitraje
          </h3>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
            
            {/* Create Pair Form */}
            <form onSubmit={handleCreatePair} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h4 style={{ color: "white", fontSize: "0.95rem", fontWeight: "600" }}>Registrar Nuevo Par</h4>
              
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <div>
                  <input type="text" className="input-glass" placeholder="Token Base (e.g. EURC)" value={newBase} onChange={e => setNewBase(e.target.value)} required />
                </div>
                <div>
                  <input type="text" className="input-glass" placeholder="Token Quote (e.g. USDC)" value={newQuote} onChange={e => setNewQuote(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <div>
                  <input type="number" className="input-glass" placeholder="Decs Base (e.g. 6)" value={newDecBase} onChange={e => setNewDecBase(e.target.value)} required />
                </div>
                <div>
                  <input type="number" className="input-glass" placeholder="Decs Quote (e.g. 6)" value={newDecQuote} onChange={e => setNewDecQuote(e.target.value)} required />
                </div>
              </div>

              <input type="text" className="input-glass" placeholder="Pool Contract Address (0x...)" value={newPoolAddr} onChange={e => setNewPoolAddr(e.target.value)} required />
              
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <select className="input-glass" value={newNetwork} onChange={e => setNewNetwork(e.target.value)}>
                  <option value="ethereum">Ethereum</option>
                  <option value="arbitrum">Arbitrum</option>
                  <option value="optimism">Optimism</option>
                </select>
                <input type="number" className="input-glass" placeholder="Fee Pool (e.g. 500, 3000)" value={newFee} onChange={e => setNewFee(e.target.value)} required />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <input type="text" className="input-glass" placeholder="Chainlink Base (e.g. EUR/USD)" value={newFeedBase} onChange={e => setNewFeedBase(e.target.value)} />
                <input type="text" className="input-glass" placeholder="Chainlink Quote (e.g. BTC/USD)" value={newFeedQuote} onChange={e => setNewFeedQuote(e.target.value)} />
              </div>

              <button type="submit" className="glow-btn" style={{ background: "var(--accent-pink)", boxShadow: "0 0 10px rgba(244,63,94,0.4)" }}>
                Añadir Par On-Chain
              </button>
            </form>

            {/* List & CRUD */}
            <div>
              <h4 style={{ color: "white", fontSize: "0.95rem", fontWeight: "600", marginBottom: "0.75rem" }}>Pares Existentes</h4>
              <div style={{ maxHeight: "250px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {pairs.map((p) => (
                  <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0.75rem", background: "rgba(255,255,255,0.02)", border: "1px solid var(--border-glass)", borderRadius: "8px", fontSize: "0.85rem" }}>
                    <div>
                      <strong style={{ color: "white" }}>{p.base}/{p.quote}</strong>
                      <span style={{ color: "var(--text-muted)", marginLeft: "0.5rem" }}>({p.network.toUpperCase()})</span>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "200px" }}>
                        Pool: {p.pool_address}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <button 
                        onClick={() => handleTogglePair(p.id, p.is_active)} 
                        style={{ background: "transparent", border: "none", color: p.is_active ? "var(--success)" : "var(--text-muted)", cursor: "pointer", display: "inline-flex" }}
                        title={p.is_active ? "Desactivar" : "Activar"}
                      >
                        {p.is_active ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
                      </button>
                      <button 
                        onClick={() => handleDeletePair(p.id)} 
                        style={{ background: "transparent", border: "none", color: "var(--danger)", cursor: "pointer" }}
                        title="Eliminar par"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Main KPI metrics */}
      {poolData && activePair && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1.5rem" }}>
          
          <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Precio Spot en Pool ({activePair.base}/{activePair.quote})</span>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
              <span style={{ fontSize: "2rem", fontWeight: "800", color: "white" }}>
                {poolData.price.toFixed(activePair.decimals_quote > 8 ? 6 : activePair.decimals_quote)}
              </span>
              <span style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>{activePair.quote}</span>
            </div>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {poolData.connected ? "Conectado vía RPC" : "Generación Fallback"}
            </span>
          </div>

          <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Precio Referencia Chainlink</span>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
              <span style={{ fontSize: "2rem", fontWeight: "800", color: "var(--success)" }}>
                {poolData.reference_price.toFixed(activePair.decimals_quote > 8 ? 6 : activePair.decimals_quote)}
              </span>
              <span style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>{activePair.quote}</span>
            </div>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              Basado en feeds Chainlink
            </span>
          </div>

          <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Spread vs Referencia</span>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
              <span style={{ fontSize: "2rem", fontWeight: "800", color: poolData.spread_pct > 0.1 ? "var(--accent-pink)" : "var(--success)" }}>
                {poolData.spread_pct.toFixed(4)}%
              </span>
              <span style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>spread</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
              {poolData.arbitrage_opportunity ? (
                <span className="badge badge-danger" style={{ fontSize: "0.7rem" }}>
                  Arbitraje Detectado
                </span>
              ) : (
                <span className="badge badge-success" style={{ fontSize: "0.7rem" }}>
                  Equilibrado
                </span>
              )}
            </div>
          </div>

          <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Liquidez Activa Pool</span>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
              <span style={{ fontSize: "1.8rem", fontWeight: "800", color: "var(--accent-cyan)" }}>
                {(Number(poolData.liquidity) / 1e18).toFixed(4)}B
              </span>
              <span style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>raw L</span>
            </div>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              Comisión de Pool: {(poolData.fee / 10000).toFixed(2)}%
            </span>
          </div>

        </div>
      )}

      {/* Override inputs block */}
      <div className="glass-panel">
        <h4 style={{ fontSize: "0.95rem", color: "white", marginBottom: "0.8rem" }}>Ajustes Ad-hoc del Proveedor RPC</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.0rem" }}>
          <div>
            <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
              RPC URL Personalizado (Ethereum / L2)
            </label>
            <input 
              type="text" 
              className="input-glass" 
              placeholder="e.g. https://cloudflare-eth.com"
              value={rpcUrl}
              onChange={(e) => setRpcUrl(e.target.value)}
              id="input-rpc-url"
            />
          </div>
          <div>
            <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
              Dirección de Pool de Reemplazo
            </label>
            <input 
              type="text" 
              className="input-glass" 
              placeholder="Dirección Uniswap V3 del pool"
              value={poolAddressOverride}
              onChange={(e) => setPoolAddressOverride(e.target.value)}
              id="input-pool-override"
            />
          </div>
        </div>
        {error && (
          <div style={{ marginTop: "1rem", display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--danger)", background: "rgba(239, 68, 68, 0.1)", padding: "0.75rem", borderRadius: "8px", border: "1px solid rgba(239, 68, 68, 0.2)" }}>
            <AlertTriangle size={18} />
            <span style={{ fontSize: "0.9rem" }}>{error}</span>
          </div>
        )}
      </div>

      {/* Grid containing swap simulator and liquidity chart */}
      {poolData && activePair && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: "1.5rem" }}>
          
          {/* Swap Simulator */}
          <div className="glass-panel">
            <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
              <ArrowRightLeft size={20} style={{ color: "var(--accent-cyan)" }} />
              Simulador de Swap e Impacto en Precio
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
              Calcula el slippage neto y la tasa efectiva al cambiar tokens en la pool de Uniswap.
            </p>

            <form onSubmit={handleSimulateSwap} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                    Monto de Entrada (Tokens)
                  </label>
                  <input 
                    type="number" 
                    className="input-glass"
                    value={swapAmount}
                    onChange={(e) => setSwapAmount(Math.max(0.0001, parseFloat(e.target.value) || 0))}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                    Dirección
                  </label>
                  <select
                    className="input-glass"
                    value={swapDirection}
                    onChange={(e) => setSwapDirection(e.target.value)}
                    style={{ appearance: "none", cursor: "pointer" }}
                  >
                    <option value={`${activePair.base}_to_${activePair.quote}`}>Vender {activePair.base} → {activePair.quote}</option>
                    <option value={`${activePair.quote}_to_${activePair.base}`}>Vender {activePair.quote} → {activePair.base}</option>
                  </select>
                </div>
              </div>

              <button 
                type="submit" 
                className="glow-btn" 
                style={{ width: "100%", marginTop: "0.5rem" }}
                disabled={swapLoading}
              >
                {swapLoading ? "Simulando..." : "Simular Operación"}
              </button>
            </form>

            {swapError && (
              <div style={{ marginTop: "1rem", color: "var(--danger)", fontSize: "0.9rem", background: "rgba(239, 68, 68, 0.08)", padding: "0.5rem", borderRadius: "6px" }}>
                {swapError}
              </div>
            )}

            {swapResult && (
              <div style={{ marginTop: "1.5rem", background: "rgba(255, 255, 255, 0.03)", padding: "1rem", borderRadius: "10px", border: "1px solid rgba(255, 255, 255, 0.05)" }}>
                <h4 style={{ fontSize: "0.95rem", color: "white", marginBottom: "0.8rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  <Info size={14} style={{ color: "var(--primary)" }} />
                  Resultado de Simulación
                </h4>
                
                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Monto Recibido Estimado:</span>
                    <span style={{ color: "white", fontWeight: "600" }}>
                      {swapResult.amount_out.toFixed(6)} {swapDirection === `${activePair.base}_to_${activePair.quote}` ? activePair.quote : activePair.base}
                    </span>
                  </div>
                  
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Tasa de Cambio Efectiva:</span>
                    <span style={{ color: "white", fontWeight: "600" }}>
                      1 {swapDirection === `${activePair.base}_to_${activePair.quote}` ? activePair.base : activePair.quote} = {swapResult.effective_price.toFixed(6)} {swapDirection === `${activePair.base}_to_${activePair.quote}` ? activePair.quote : activePair.base}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Impacto en Precio (Slippage):</span>
                    <span style={{ color: swapResult.slippage_pct > 0.5 ? "var(--warning)" : "var(--success)", fontWeight: "600" }}>
                      {swapResult.slippage_pct.toFixed(4)}%
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Comisión de Pool (Fee):</span>
                    <span style={{ color: "var(--text-muted)" }}>
                      {swapResult.fee_paid.toFixed(6)} {swapDirection === `${activePair.base}_to_${activePair.quote}` ? activePair.base : activePair.quote} ({swapResult.pool_fee_pct.toFixed(3)}%)
                    </span>
                  </div>

                  <div style={{ height: "1px", background: "rgba(255, 255, 255, 0.08)", margin: "0.3rem 0" }}></div>

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem", alignItems: "center" }}>
                    <span style={{ color: "var(--text-primary)", fontWeight: "500" }}>Beneficio Arbitraje Neto:</span>
                    {swapResult.is_profitable ? (
                      <span className="badge badge-success">
                        Rentable (+{swapResult.net_spread_pct.toFixed(3)}%)
                      </span>
                    ) : (
                      <span className="badge badge-danger">
                        No rentable ({swapResult.net_spread_pct.toFixed(3)}%)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Liquidity Chart Panel */}
          <div className="glass-panel" style={{ display: "flex", flexDirection: "column" }}>
            <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.2rem" }}>
              <Database size={20} style={{ color: "var(--accent-purple)" }} />
              Distribución de Liquidez (Uniswap v3 Depth)
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
              Gráfico interactivo de ticks de liquidez concentrada alrededor del precio de mercado.
            </p>

            <div style={{ width: "100%", height: "250px", flexGrow: 1, marginTop: "auto" }}>
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorLiquidity" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent-purple)" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="var(--accent-purple)" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <XAxis 
                      dataKey="price" 
                      type="number"
                      domain={["auto", "auto"]}
                      scale="linear"
                      stroke="var(--text-muted)"
                      fontSize={11}
                      tickFormatter={(val) => val.toFixed(activePair.decimals_quote > 8 ? 6 : 4)}
                    />
                    <YAxis 
                      stroke="var(--text-muted)"
                      fontSize={11}
                      tickFormatter={(val) => (val / 1e15).toFixed(0) + "T"}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgba(18, 22, 45, 0.95)",
                        borderColor: "rgba(255, 255, 255, 0.15)",
                        borderRadius: "8px",
                        color: "white"
                      }}
                      labelFormatter={(label) => `Precio: ${Number(label).toFixed(6)}`}
                      formatter={(value) => [`Liquidez: ${(Number(value) / 1e18).toFixed(4)}B raw`, "L"]}
                    />
                    <Area 
                      type="step" 
                      dataKey="liquidity" 
                      stroke="var(--accent-purple)" 
                      fillOpacity={1} 
                      fill="url(#colorLiquidity)" 
                    />
                    {spotPrice && (
                      <ReferenceLine 
                        x={spotPrice} 
                        stroke="var(--accent-pink)" 
                        strokeDasharray="3 3"
                        label={{ 
                          value: `Spot: ${spotPrice.toFixed(activePair.decimals_quote > 8 ? 6 : 4)}`, 
                          position: 'top', 
                          fill: 'var(--accent-pink)',
                          fontSize: 10
                        }} 
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%", color: "var(--text-muted)" }}>
                  No hay datos de distribución cargados para el par actual.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual ranges & positions management */}
      {poolData && activePair && (
        <div className="glass-panel">
          <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
            <Plus size={20} style={{ color: "var(--success)" }} />
            Añadir Rangos Manuales de Liquidez (Ticks)
          </h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
            Configure ticks de soporte/resistencia personalizados e inyecte liquidez al simulador local.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.5rem" }}>
            
            {/* Add Form */}
            <form onSubmit={handleAddManualPool} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                    Tick Inferior (Lower)
                  </label>
                  <input 
                    type="number" 
                    className="input-glass"
                    value={manualLower}
                    onChange={(e) => setManualLower(parseInt(e.target.value) || 0)}
                  />
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                    Precio: {tick_to_price(manualLower).toFixed(6)}
                  </span>
                </div>
                <div>
                  <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                    Tick Superior (Upper)
                  </label>
                  <input 
                    type="number" 
                    className="input-glass"
                    value={manualUpper}
                    onChange={(e) => setManualUpper(parseInt(e.target.value) || 0)}
                  />
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                    Precio: {tick_to_price(manualUpper).toFixed(6)}
                  </span>
                </div>
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Liquidez a Inyectar (L Raw)
                </label>
                <input 
                  type="number" 
                  className="input-glass"
                  value={manualLiq}
                  onChange={(e) => setManualLiq(parseFloat(e.target.value) || 0)}
                />
              </div>

              <button 
                type="submit" 
                className="glow-btn"
                disabled={manualLoading}
              >
                {manualLoading ? "Guardando..." : "Inyectar Rango en Pool"}
              </button>
            </form>

            {/* List of Manual Positions */}
            <div style={{ maxHeight: "250px", overflowY: "auto", border: "1px solid var(--border-glass)", borderRadius: "8px", padding: "0.75rem" }}>
              <h4 style={{ fontSize: "0.9rem", color: "white", marginBottom: "0.75rem", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.4rem" }}>
                Rangos Personalizados Inyectados
              </h4>
              
              {manualList.length === 0 ? (
                <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "1.5rem", fontSize: "0.85rem" }}>
                  No hay rangos personalizados agregados para este pool.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {manualList.map((m) => (
                    <div 
                      key={m.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "0.5rem",
                        background: "rgba(255, 255, 255, 0.02)",
                        borderRadius: "6px",
                        fontSize: "0.8rem"
                      }}
                    >
                      <div>
                        <div style={{ color: "white", fontWeight: "600" }}>
                          [{m.tick_lower} a {m.tick_upper}]
                        </div>
                        <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem" }}>
                          L: {(Number(m.liquidity) / 1e12).toFixed(2)}T raw
                        </div>
                      </div>
                      <button 
                        onClick={() => handleDeleteManualPool(m.id)}
                        style={{ background: "transparent", border: "none", color: "var(--danger)", cursor: "pointer", padding: "0.2rem" }}
                        title="Eliminar posición"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active opportunities list */}
      <div className="glass-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <ShieldAlert size={20} style={{ color: "var(--accent-pink)" }} />
            Oportunidades de Arbitraje Activas
          </h3>
          <button 
            onClick={loadActiveOpps} 
            disabled={loadingOpps} 
            style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
          >
            <RefreshCw size={12} className={loadingOpps ? "spin-animation" : ""} />
            Actualizar Lista
          </button>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-glass)", color: "var(--text-muted)" }}>
                <th style={{ padding: "0.75rem" }}>Par</th>
                <th style={{ padding: "0.75rem" }}>Precio Pool</th>
                <th style={{ padding: "0.75rem" }}>Referencia Chainlink</th>
                <th style={{ padding: "0.75rem" }}>Spread</th>
                <th style={{ padding: "0.75rem" }}>Slippage</th>
                <th style={{ padding: "0.75rem" }}>Costo Gas</th>
                <th style={{ padding: "0.75rem" }}>Ganancia Neta</th>
                <th style={{ padding: "0.75rem" }}>Score de Riesgo</th>
                <th style={{ padding: "0.75rem" }}>Hora</th>
              </tr>
            </thead>
            <tbody>
              {activeOpps.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ padding: "2rem", textAlign: "center", color: "var(--text-muted)" }}>
                    No hay oportunidades de arbitraje rentables activas en este momento (monto simulación: $1000 USD).
                  </td>
                </tr>
              ) : (
                activeOpps.map((opp) => (
                  <tr key={opp.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }} className="hover-row">
                    <td style={{ padding: "0.75rem", fontWeight: "600", color: "white" }}>{opp.pair_name}</td>
                    <td style={{ padding: "0.75rem", color: "var(--text-primary)" }}>{opp.pool_price.toFixed(6)}</td>
                    <td style={{ padding: "0.75rem", color: "var(--text-secondary)" }}>{opp.reference_price.toFixed(6)}</td>
                    <td style={{ padding: "0.75rem", color: "var(--accent-pink)", fontWeight: "600" }}>{opp.spread_pct.toFixed(4)}%</td>
                    <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>{opp.slippage_pct.toFixed(3)}%</td>
                    <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>${opp.gas_cost_usd.toFixed(2)} USD</td>
                    <td style={{ padding: "0.75rem", color: "var(--success)", fontWeight: "700" }}>${opp.net_profit_usd.toFixed(2)} USD</td>
                    <td style={{ padding: "0.75rem" }}>
                      <span className={`badge ${opp.risk_score >= 60 ? "badge-danger" : opp.risk_score >= 30 ? "badge-warning" : "badge-success"}`}>
                        {opp.risk_score.toFixed(0)} ({opp.risk_score >= 60 ? "Alto" : opp.risk_score >= 30 ? "Medio" : "Bajo"})
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem", color: "var(--text-muted)" }}>{opp.timestamp}</td>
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
