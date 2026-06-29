import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { RefreshCw, BookOpen, ShieldCheck, TrendingUp, AlertTriangle, CheckCircle, Zap, Info } from "lucide-react";

export default function StrategyDocsPanel() {
  const [docs, setDocs] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [calibrating, setCalibrating] = useState(false);
  const [calibrationResult, setCalibrationResult] = useState(null);
  const [calibrationError, setCalibrationError] = useState("");

  const fetchDocs = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.getStrategyDocs();
      setDocs(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  const handleCalibrate = async () => {
    setCalibrating(true);
    setCalibrationResult(null);
    setCalibrationError("");
    try {
      const result = await api.calibrateStrategyThresholds();
      setCalibrationResult(result);
      fetchDocs();
    } catch (e) {
      setCalibrationError(e.message);
    } finally {
      setCalibrating(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <BookOpen size={20} style={{ color: "var(--accent-cyan)" }} />
            Documentación de Estrategia
          </h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
            Metodología, umbrales activos y rendimiento histórico del sistema.
          </p>
        </div>
        <button className="glow-btn btn-sm" onClick={fetchDocs} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin-animation" : ""} />
          {loading ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {!docs && !error && (
        <div className="glass-panel" style={{ textAlign: "center", padding: "3rem", color: "var(--text-muted)" }}>
          <BookOpen size={32} style={{ opacity: 0.3, marginBottom: "0.5rem" }} />
          <div>Cargando documentación de estrategia...</div>
        </div>
      )}

      {docs && (
        <>
          <div className="glass-panel" style={{ borderLeft: "4px solid var(--success)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
              <ShieldCheck size={32} style={{ color: "var(--success)" }} />
              <div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Estado</div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "white", textTransform: "uppercase" }}>
                  {docs.strategy_status}
                </div>
              </div>
              <div style={{ flex: 1 }} />
              <button className="glow-btn" onClick={handleCalibrate} disabled={calibrating}
                style={{ background: calibrating ? undefined : "linear-gradient(135deg, var(--accent-purple), var(--accent-pink))" }}>
                {calibrating ? <RefreshCw size={16} className="spin-animation" /> : <Zap size={16} />}
                {calibrating ? "Calibrando..." : "Recalibrar Umbrales"}
              </button>
            </div>
            {calibrationResult && (
              <div className="alert alert-success" style={{ marginTop: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <CheckCircle size={16} /> {calibrationResult.message}
              </div>
            )}
            {calibrationError && (
              <div className="alert alert-danger" style={{ marginTop: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <AlertTriangle size={16} /> {calibrationError}
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(350px, 1fr))", gap: "1.5rem" }}>
            <div className="glass-panel">
              <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Info size={18} style={{ color: "var(--accent-cyan)" }} />
                Metodología
              </h3>
              {docs.methodology && (
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  {Object.entries(docs.methodology).map(([key, value]) => (
                    <div key={key} style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px" }}>
                      <div style={{ color: "var(--accent-cyan)", fontWeight: 600, fontSize: "0.85rem", marginBottom: "0.3rem", textTransform: "capitalize" }}>
                        {key.replace(/_/g, " ")}
                      </div>
                      <div style={{ color: "var(--text-secondary)", fontSize: "0.8rem", lineHeight: 1.4 }}>
                        {value.description}
                      </div>
                      {value.assumptions && (
                        <div style={{ marginTop: "0.5rem", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          {Object.entries(value.assumptions).map(([ak, av]) => (
                            <div key={ak} style={{ display: "flex", justifyContent: "space-between", padding: "0.1rem 0" }}>
                              <span>{ak.replace(/_/g, " ")}</span>
                              <span style={{ fontFamily: "monospace" }}>{typeof av === "number" ? `${(av * 100).toFixed(2)}%` : av}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {value.confidence_level && (
                        <div style={{ marginTop: "0.3rem", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          Confidence Level: {value.confidence_level * 100}%
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div className="glass-panel">
                <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <TrendingUp size={18} style={{ color: "var(--success)" }} />
                  Rendimiento Histórico
                </h3>
                {docs.historical_performance ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {Object.entries(docs.historical_performance).map(([key, val]) => (
                      <div key={key} style={{ padding: "0.75rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px" }}>
                        <div style={{ color: "white", fontWeight: 600, fontSize: "0.9rem", marginBottom: "0.5rem", textTransform: "capitalize" }}>
                          {key.replace(/_/g, " ")}
                        </div>
                        {typeof val === "string" ? (
                          <div style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>{val}</div>
                        ) : (
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.3rem", fontSize: "0.8rem" }}>
                            <span style={{ color: "var(--text-muted)" }}>Periodo:</span>
                            <span style={{ color: "var(--text-secondary)", textAlign: "right" }}>{val.period}</span>
                            <span style={{ color: "var(--text-muted)" }}>Retorno:</span>
                            <span style={{ color: val.total_return_pct >= 0 ? "var(--success)" : "var(--danger)", textAlign: "right", fontWeight: 600 }}>
                              {val.total_return_pct >= 0 ? "+" : ""}{val.total_return_pct.toFixed(2)}%
                            </span>
                            <span style={{ color: "var(--text-muted)" }}>Sharpe:</span>
                            <span style={{ color: val.sharpe_ratio >= 1 ? "var(--success)" : "var(--warning)", textAlign: "right", fontWeight: 600 }}>
                              {val.sharpe_ratio.toFixed(2)}
                            </span>
                            <span style={{ color: "var(--text-muted)" }}>Max Drawdown:</span>
                            <span style={{ color: "var(--danger)", textAlign: "right", fontWeight: 600 }}>
                              {val.max_drawdown_pct.toFixed(2)}%
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No hay datos de backtesting disponibles.</div>
                )}
              </div>

              <div className="glass-panel">
                <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <ShieldCheck size={18} style={{ color: "var(--warning)" }} />
                  Umbrales Activos ({docs.active_thresholds?.length || 0})
                </h3>
                {docs.active_thresholds && docs.active_thresholds.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table className="pool-table" style={{ fontSize: "0.8rem" }}>
                      <thead>
                        <tr>
                          <th>Tipo</th>
                          <th>Target</th>
                          <th>Umbral</th>
                          <th>Stop-Loss</th>
                          <th>CVaR Lim.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {docs.active_thresholds.map((t, i) => (
                          <tr key={i}>
                            <td><span className="badge badge-info" style={{ fontSize: "0.6rem" }}>{t.type}</span></td>
                            <td style={{ color: "white", fontWeight: 600 }}>{t.target}</td>
                            <td style={{ fontFamily: "monospace" }}>{t.threshold}</td>
                            <td style={{ fontFamily: "monospace" }}>${t.daily_stop_loss?.toFixed(0)}</td>
                            <td style={{ fontFamily: "monospace" }}>{t.risk_cvar_limit}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>No hay umbrales activos configurados.</div>
                )}
                <div style={{ marginTop: "1rem", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  Capital total asignado a alertas: <strong style={{ color: "var(--accent-cyan)" }}>${docs.total_capital_allocated_alerts?.toFixed(2) || "0.00"}</strong>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
