import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { 
  Bell, Trash2, Mail, Send, CheckSquare, ShieldAlert, RefreshCw, AlertTriangle, AlertCircle 
} from "lucide-react";

export default function AlertConfig() {
  // Config form states
  const [type, setType] = useState("spread");
  const [target, setTarget] = useState("EURC/USDC");
  const [threshold, setThreshold] = useState(0.002); // 0.2% for spread by default
  const [direction, setDirection] = useState("above");
  const [email, setEmail] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [capitalAllocated, setCapitalAllocated] = useState(1000.0);
  const [dailyStopLoss, setDailyStopLoss] = useState(100.0);
  const [riskCvarLimit, setRiskCvarLimit] = useState(5.0);
  const [formLoading, setFormLoading] = useState(false);

  // Data lists
  const [configs, setConfigs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [checkLoading, setCheckLoading] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [pairs, setPairs] = useState([]);

  useEffect(() => {
    fetchConfigs();
    fetchLogs();
    fetchPairs();
  }, []);

  // Sync default target based on type
  useEffect(() => {
    if (type === "spread") {
      setTarget(pairs.length > 0 ? `${pairs[0].base}/${pairs[0].quote}` : "EURC/USDC");
      setThreshold(0.002);
      setDirection("above");
    } else if (type === "montecarlo") {
      setTarget("USD/BRL");
      setThreshold(10.0); // $10 USD savings threshold by default
      setDirection("above");
    } else if (type === "triangular") {
      setTarget("ALL");
      setThreshold(0.3); // 0.3% profit
      setDirection("above");
    } else if (type === "conversion") {
      setTarget("BRL/COP");
      setThreshold(0.5); // 0.5% profit or saving
      setDirection("change"); // Executed today recommendation
    }
  }, [type, pairs]);


  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const data = await api.getAlertConfigs();
      setConfigs(data);
    } catch (err) {
      console.error("Error fetching alert configs:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPairs = async () => {
    try {
      const list = await api.getArbitragePairs();
      setPairs(list);
    } catch (err) {
      console.error("Error fetching arbitrage pairs for alerts configuration:", err);
    }
  };

  const fetchLogs = async () => {
    try {
      const data = await api.getAlertLogs();
      setLogs(data);
    } catch (err) {
      console.error("Error fetching alert logs:", err);
    }
  };


  const handleCreate = async (e) => {
    e.preventDefault();
    setFormLoading(true);
    try {
      await api.createAlertConfig({
        type,
        target,
        threshold: parseFloat(threshold),
        direction,
        is_active: true,
        email: email || null,
        telegram_chat_id: telegramChatId || null,
        capital_allocated: parseFloat(capitalAllocated),
        daily_stop_loss: parseFloat(dailyStopLoss),
        risk_cvar_limit: parseFloat(riskCvarLimit)
      });
      fetchConfigs();
      // Reset delivery fields
      setEmail("");
      setTelegramChatId("");
    } catch (err) {
      alert("Error al crear alerta: " + err.message);
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("¿Eliminar esta alerta?")) return;
    try {
      await api.deleteAlertConfig(id);
      fetchConfigs();
    } catch (err) {
      alert("Error al eliminar alerta: " + err.message);
    }
  };

  const handleCheckNow = async () => {
    setCheckLoading(true);
    setCheckResult(null);
    try {
      const result = await api.checkAlerts();
      setCheckResult(result);
      fetchLogs(); // Reload logs to display any new triggers
    } catch (err) {
      alert("Error al comprobar alertas: " + err.message);
    } finally {
      setCheckLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      
      {/* Alert config form & Active alerts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
        
        {/* Form panel */}
        <div className="glass-panel">
          <h2 style={{ fontSize: "1.3rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
            <Bell style={{ color: "var(--accent-pink)" }} />
            Configurar Alertas
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
            Establezca alertas para recibir notificaciones cuando el spread de arbitraje o el ahorro de Monte Carlo superen un umbral.
          </p>

          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Tipo de Alerta
                </label>
                <select 
                  className="input-glass" 
                  value={type} 
                  onChange={(e) => setType(e.target.value)}
                  id="select-alert-type"
                >
                  <option value="spread">Spread EURC/USDC</option>
                  <option value="montecarlo">Ahorro Monte Carlo</option>
                  <option value="triangular">Arbitraje Triangular</option>
                  <option value="conversion">Optimización Conversión (BRL/COP)</option>
                </select>
              </div>
              
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Activo / Par
                </label>
                {type === "spread" ? (
                  <select 
                    className="input-glass" 
                    value={target} 
                    onChange={(e) => setTarget(e.target.value)} 
                    id="select-alert-target"
                  >
                    {pairs.map((p) => (
                      <option key={p.id} value={`${p.base}/${p.quote}`}>
                        {p.base} / {p.quote}
                      </option>
                    ))}
                  </select>

                ) : type === "triangular" ? (
                  <select 
                    className="input-glass" 
                    value={target} 
                    onChange={(e) => setTarget(e.target.value)}
                    id="select-alert-target"
                  >
                    <option value="ALL">Todas las rutas</option>
                    <option value="USDT/USDC/EURC/USDT">Ruta EURC/USDC/USDT</option>
                    <option value="USDT/BNB/USDC/USDT">Ruta BNB/USDC/USDT</option>
                  </select>
                ) : type === "conversion" ? (
                  <select 
                    className="input-glass" 
                    value={target} 
                    onChange={(e) => setTarget(e.target.value)}
                    id="select-alert-target"
                  >
                    <option value="BRL/COP">BRL → COP</option>
                    <option value="COP/BRL">COP → BRL</option>
                  </select>
                ) : (
                  <select 
                    className="input-glass" 
                    value={target} 
                    onChange={(e) => setTarget(e.target.value)}
                    id="select-alert-target"
                  >
                    <option value="USD/BRL">USD / BRL</option>
                    <option value="USD/COP">USD / COP</option>
                  </select>
                )}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Condición (Dirección)
                </label>
                <select 
                  className="input-glass" 
                  value={direction} 
                  onChange={(e) => setDirection(e.target.value)}
                  id="select-alert-direction"
                >
                  <option value="above">Mayor que (&gt;)</option>
                  {type === "spread" && <option value="below">Menor que (&lt;)</option>}
                  {(type === "montecarlo" || type === "conversion") && <option value="change">Ejecutar hoy (Día 0)</option>}
                </select>
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  {type === "spread" 
                    ? "Umbral de Spread (ej: 0.002 = 0.2%)" 
                    : type === "triangular" 
                    ? "Ganancia Mínima (%)" 
                    : type === "conversion" 
                    ? "Ahorro Objetivo (%)" 
                    : "Umbral de Ahorro (USD)"}
                </label>
                <input 
                  type="number" 
                  step="any"
                  className="input-glass"
                  value={threshold}
                  onChange={(e) => setThreshold(parseFloat(e.target.value) || 0)}
                  disabled={direction === "change"}
                  id="input-alert-threshold"
                />
              </div>
            </div>

            <h4 style={{ fontSize: "0.85rem", color: "white", marginTop: "0.5rem", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.3rem" }}>
              Gestión de Riesgo y Exposición
            </h4>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Capital Asignado (USD)
                </label>
                <input 
                  type="number" 
                  className="input-glass"
                  value={capitalAllocated}
                  onChange={(e) => setCapitalAllocated(parseFloat(e.target.value) || 0)}
                  id="input-alert-capital"
                />
              </div>
              
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Stop Loss Diario (USD)
                </label>
                <input 
                  type="number" 
                  className="input-glass"
                  value={dailyStopLoss}
                  onChange={(e) => setDailyStopLoss(parseFloat(e.target.value) || 0)}
                  id="input-alert-stoploss"
                />
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  Límite CVaR 95% (%)
                </label>
                <input 
                  type="number" 
                  className="input-glass"
                  value={riskCvarLimit}
                  onChange={(e) => setRiskCvarLimit(parseFloat(e.target.value) || 0)}
                  id="input-alert-cvar"
                />
              </div>
            </div>

            <h4 style={{ fontSize: "0.85rem", color: "white", marginTop: "0.5rem", borderBottom: "1px solid var(--border-glass)", paddingBottom: "0.3rem" }}>
              Canales de Envío (Opcional)

            </h4>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  <Mail size={12} style={{ marginRight: "0.25rem", verticalAlign: "middle" }} />
                  Correo Electrónico
                </label>
                <input 
                  type="email" 
                  className="input-glass" 
                  placeholder="ejemplo@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  id="input-alert-email"
                />
              </div>
              
              <div>
                <label style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "block", marginBottom: "0.4rem" }}>
                  <Send size={12} style={{ marginRight: "0.25rem", verticalAlign: "middle" }} />
                  Telegram Chat ID
                </label>
                <input 
                  type="text" 
                  className="input-glass" 
                  placeholder="-100123456789"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  id="input-alert-telegram"
                />
              </div>
            </div>

            <button 
              type="submit" 
              className="glow-btn"
              disabled={formLoading}
              style={{ marginTop: "0.5rem" }}
              id="btn-create-alert"
            >
              Crear Configuración
            </button>
          </form>
        </div>

        {/* Active Configurations Panel */}
        <div className="glass-panel" style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <CheckSquare style={{ color: "var(--success)" }} />
              Alertas Activas
            </h3>
            
            <button 
              className="glow-btn"
              style={{ padding: "0.4rem 0.8rem", fontSize: "0.8rem", background: "rgba(255,255,255,0.05)", boxShadow: "none" }}
              onClick={handleCheckNow}
              disabled={checkLoading}
              id="btn-check-alerts"
            >
              <RefreshCw size={12} className={checkLoading ? "spin-animation" : ""} />
              {checkLoading ? "Comprobando..." : "Comprobar Ahora"}
            </button>
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
            Estas reglas de alerta son evaluadas por el motor. Puede forzar la comprobación inmediata en el servidor.
          </p>

          {checkResult && (
            <div style={{ marginBottom: "1rem", background: "rgba(6, 182, 212, 0.1)", border: "1px solid rgba(6, 182, 212, 0.3)", borderRadius: "8px", padding: "0.75rem", fontSize: "0.85rem" }}>
              <div style={{ fontWeight: "600", color: "white" }}>Comprobación Finalizada:</div>
              <div>Se detectaron <strong>{checkResult.triggered_count}</strong> nuevas infracciones.</div>
            </div>
          )}

          <div style={{ flexGrow: 1, overflowY: "auto", maxHeight: "300px" }}>
            {loading ? (
              <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "2rem" }}>
                Cargando configuraciones...
              </div>
            ) : configs.length === 0 ? (
              <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "2rem", fontSize: "0.85rem" }}>
                No hay alertas activas creadas.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {configs.map((c) => (
                  <div 
                    key={c.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "0.75rem 1rem",
                      background: "rgba(255,255,255,0.02)",
                      border: "1px solid var(--border-glass)",
                      borderRadius: "10px",
                      fontSize: "0.85rem"
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span className="badge badge-info">{c.type}</span>
                        <strong style={{ color: "white" }}>{c.target}</strong>
                      </div>
                      <div style={{ color: "var(--text-secondary)", fontSize: "0.8rem", marginTop: "0.3rem" }}>
                        Condición: {c.direction} {c.type === "spread" 
                          ? `${(c.threshold * 100).toFixed(2)}%` 
                          : c.type === "triangular" 
                          ? `${c.threshold}%` 
                          : c.type === "conversion" 
                          ? `${c.threshold}%` 
                          : `$${c.threshold} USD`}
                      </div>
                      <div style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "0.2rem" }}>
                        Riesgo: Cap. ${c.capital_allocated || 1000} | SL Diario ${c.daily_stop_loss || 100} | CVaR {c.risk_cvar_limit || 5}%
                      </div>
                      {(c.email || c.telegram_chat_id) && (
                        <div style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "0.2rem" }}>
                          Canales: {c.email ? "Email " : ""}{c.telegram_chat_id ? "Telegram" : ""}
                        </div>
                      )}
                    </div>
                    
                    <button 
                      onClick={() => handleDelete(c.id)}
                      style={{ background: "transparent", border: "none", color: "var(--danger)", cursor: "pointer", padding: "0.4rem" }}
                      title="Eliminar regla"
                      id={`btn-delete-alert-${c.id}`}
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

      {/* Logs section */}
      <div className="glass-panel">
        <h3 style={{ fontSize: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
          <ShieldAlert style={{ color: "var(--accent-pink)" }} />
          Historial de Alertas Disparadas (Logs)
        </h3>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
          Registros de auditoría histórica para todas las infracciones de umbral detectadas en el sistema.
        </p>

        <div style={{ maxHeight: "250px", overflowY: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--border-glass)", color: "var(--text-muted)" }}>
                <th style={{ padding: "0.75rem 1rem" }}>Timestamp</th>
                <th style={{ padding: "0.75rem 1rem" }}>Tipo</th>
                <th style={{ padding: "0.75rem 1rem" }}>Par / Activo</th>
                <th style={{ padding: "0.75rem 1rem" }}>Mensaje / Alerta</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Valor Registrado</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", padding: "2rem", color: "var(--text-muted)" }}>
                    No se han disparado alertas en el sistema.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr 
                    key={l.id} 
                    style={{ borderBottom: "1px solid var(--border-glass)" }}
                  >
                    <td style={{ padding: "0.75rem 1rem", color: "var(--text-secondary)" }}>
                      {l.timestamp}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <span className="badge badge-danger">{l.type}</span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", fontWeight: "600", color: "white" }}>
                      {l.target}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", color: "var(--text-primary)" }}>
                      {l.message}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", textAlign: "right", fontWeight: "700", color: "var(--accent-pink)" }}>
                      {l.type === "spread" ? `${(l.triggered_value * 100).toFixed(4)}%` : `$${l.triggered_value.toFixed(2)}`}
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
