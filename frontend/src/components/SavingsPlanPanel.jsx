import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import {
  PiggyBank, RefreshCw, TrendingUp, Globe, AlertCircle,
  CheckCircle, Landmark, ArrowRight, Database, Shield,
  DollarSign, Percent, BarChart3
} from "lucide-react";

export default function SavingsPlanPanel() {
  const [savingsBrl, setSavingsBrl] = useState(0);
  const [savingsCop, setSavingsCop] = useState(5000000);
  const [incomeBrl, setIncomeBrl] = useState(5000);
  const [expensesBrl, setExpensesBrl] = useState(3500);
  const [needLoan, setNeedLoan] = useState(false);
  const [loanAmount, setLoanAmount] = useState(10000000);
  const [loanTerm, setLoanTerm] = useState(30);
  const [riskProfile, setRiskProfile] = useState("moderate");
  const [useGuarantee, setUseGuarantee] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const runOptimization = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.optimizeSavingsPlan({
        savings_brl: savingsBrl,
        savings_cop: savingsCop,
        monthly_income_brl: incomeBrl,
        monthly_expenses_brl: expensesBrl,
        need_loan: needLoan,
        loan_amount_cop: needLoan ? loanAmount : 0,
        loan_term_days: loanTerm,
        risk_profile: riskProfile,
        use_savings_as_guarantee: useGuarantee,
      });
      setResult(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const formatCOP = (v) => `$${Number(v).toLocaleString("es-CO")} COP`;
  const formatBRL = (v) => `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <PiggyBank size={20} style={{ color: "var(--warning)" }} />
              Plan de Ahorro Inteligente
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
              Decide si ahorrar, convertir, prestar o usar tus ahorros como garantía según tasas reales y conversión BRL/COP.
            </p>
          </div>
          <button className="glow-btn btn-sm" onClick={runOptimization} disabled={loading}
            style={{ background: "linear-gradient(135deg, var(--success), var(--accent-cyan))" }}>
            <BarChart3 size={14} className={loading ? "spin-animation" : ""} />
            {loading ? "Optimizando..." : "Optimizar Plan"}
          </button>
        </div>

        {result && (
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", fontSize: "0.75rem", color: "var(--text-muted)", padding: "0.5rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
              <Database size={12} style={{ color: "var(--success)" }} />
              BRL: <strong style={{ color: "var(--success)" }}>{result.interest_rates.brl_pct}%</strong>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
              <Database size={12} style={{ color: "var(--accent-cyan)" }} />
              COP: <strong style={{ color: "var(--accent-cyan)" }}>{result.interest_rates.cop_pct}%</strong>
            </span>
            <span>
              USD/BRL: <strong>{result.spot_rates.usd_brl}</strong>
            </span>
            <span>
              USD/COP: <strong>{result.spot_rates.usd_cop.toLocaleString("es-CO")}</strong>
            </span>
            <span>
              Cross: <strong>1 BRL = {result.spot_rates.cross_cop_per_brl.toLocaleString("es-CO")} COP</strong>
            </span>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem" }}>
          <div>
            <label className="input-label">Ahorros en BRL</label>
            <input className="input-glass" type="number" value={savingsBrl} onChange={e => setSavingsBrl(Number(e.target.value))} min={0} />
          </div>
          <div>
            <label className="input-label">Ahorros en COP</label>
            <input className="input-glass" type="number" value={savingsCop} onChange={e => setSavingsCop(Number(e.target.value))} min={0} />
          </div>
          <div>
            <label className="input-label">Ingreso Mensual (BRL)</label>
            <input className="input-glass" type="number" value={incomeBrl} onChange={e => setIncomeBrl(Number(e.target.value))} min={0} />
          </div>
          <div>
            <label className="input-label">Gastos Mensuales (BRL)</label>
            <input className="input-glass" type="number" value={expensesBrl} onChange={e => setExpensesBrl(Number(e.target.value))} min={0} />
          </div>
          <div>
            <label className="input-label">Perfil de Riesgo</label>
            <select className="input-glass" value={riskProfile} onChange={e => setRiskProfile(e.target.value)}>
              <option value="conservative">Conservador</option>
              <option value="moderate">Moderado</option>
              <option value="aggressive">Agresivo</option>
            </select>
          </div>
        </div>

        <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--text-secondary)", cursor: "pointer" }}>
            <input type="checkbox" checked={needLoan} onChange={e => setNeedLoan(e.target.checked)} />
            Necesito un préstamo
          </label>
          {needLoan && (
            <>
              <div style={{ minWidth: 160 }}>
                <label className="input-label">Monto Préstamo (COP)</label>
                <input className="input-glass" type="number" value={loanAmount} onChange={e => setLoanAmount(Number(e.target.value))} min={0} />
              </div>
              <div style={{ minWidth: 120 }}>
                <label className="input-label">Plazo (días)</label>
                <input className="input-glass" type="number" value={loanTerm} onChange={e => setLoanTerm(Number(e.target.value))} min={1} max={365} />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--text-secondary)", cursor: "pointer" }}>
                <input type="checkbox" checked={useGuarantee} onChange={e => setUseGuarantee(e.target.checked)} />
                <Shield size={14} /> Usar ahorros como garantía
              </label>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {result && (
        <>
          <div className="glass-panel" style={{ borderLeft: `4px solid var(--success)` }}>
            <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <CheckCircle size={18} style={{ color: "var(--success)" }} />
              Recomendación General
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>{result.net_recommendation}</p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
            <div className="glass-panel">
              <h4 style={{ fontSize: "0.95rem", color: "white", margin: "0 0 0.75rem 0", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <PiggyBank size={16} style={{ color: "var(--warning)" }} />
                Resumen de Ahorros
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontSize: "0.85rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-muted)" }}>Ahorros BRL</span>
                  <strong style={{ color: "var(--success)" }}>{formatBRL(result.savings.savings_brl)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-muted)" }}>Ahorros COP</span>
                  <strong style={{ color: "var(--accent-cyan)" }}>{formatCOP(result.savings.savings_cop)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-muted)" }}>Total (BRL equiv.)</span>
                  <strong style={{ color: "white" }}>{formatBRL(result.savings.savings_total_brl)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-muted)" }}>Superávit Mensual</span>
                  <strong style={{ color: result.savings.monthly_surplus_brl >= 0 ? "var(--success)" : "var(--danger)" }}>
                    {formatBRL(result.savings.monthly_surplus_brl)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="glass-panel">
              <h4 style={{ fontSize: "0.95rem", color: "white", margin: "0 0 0.75rem 0", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <TrendingUp size={16} style={{ color: "var(--success)" }} />
                Dónde Mantener Ahorros
              </h4>
              <div style={{ textAlign: "center", padding: "0.5rem 0" }}>
                <div style={{ fontSize: "1.6rem", fontWeight: 800, color: result.hold_recommendation.currency === "BRL" ? "var(--success)" : "var(--accent-cyan)" }}>
                  {result.hold_recommendation.currency === "BRL" ? "BRL" : "COP"}
                </div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                  {result.hold_recommendation.reason}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "space-around", marginTop: "0.5rem", fontSize: "0.8rem" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ color: "var(--text-muted)" }}>Rendimiento BRL</div>
                  <div style={{ color: "var(--success)", fontWeight: 700 }}>{formatBRL(result.hold_recommendation.annual_return_brl)}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ color: "var(--text-muted)" }}>Rendimiento COP</div>
                  <div style={{ color: "var(--accent-cyan)", fontWeight: 700 }}>{formatCOP(result.hold_recommendation.annual_return_cop)}</div>
                </div>
              </div>
            </div>

            {result.loan_recommendation && (
              <div className="glass-panel">
                <h4 style={{ fontSize: "0.95rem", color: "white", margin: "0 0 0.75rem 0", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  <Landmark size={16} style={{ color: "var(--accent-pink)" }} />
                  Préstamo Recomendado
                </h4>
                <div style={{ textAlign: "center", padding: "0.5rem 0" }}>
                  <div style={{ fontSize: "1.6rem", fontWeight: 800, color: result.loan_recommendation.borrow_currency === "BRL" ? "var(--success)" : "var(--accent-cyan)" }}>
                    {result.loan_recommendation.borrow_currency === "BRL" ? "BRL" : "COP"}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                    {result.loan_recommendation.reason}
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginTop: "0.3rem" }}>
                  <span style={{ color: "var(--text-muted)" }}>Costo Total:</span>
                  <strong style={{ color: "white" }}>{formatCOP(result.loan_recommendation.total_cost_cop)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem" }}>
                  <span style={{ color: "var(--text-muted)" }}>Ahorro vs alterna:</span>
                  <strong style={{ color: "var(--success)" }}>{formatCOP(result.loan_recommendation.saving_vs_alternative_cop)}</strong>
                </div>
                {result.loan_recommendation.use_guarantee && result.loan_recommendation.guarantee_benefit && (
                  <div style={{ marginTop: "0.75rem", padding: "0.5rem", background: "rgba(255,255,255,0.03)", borderRadius: "8px", fontSize: "0.8rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", color: "var(--warning)", marginBottom: "0.4rem" }}>
                      <Shield size={14} /> Garantía activa
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-muted)" }}>LGD reducido:</span>
                      <strong style={{ color: "var(--success)" }}>-{result.loan_recommendation.guarantee_benefit.lgd_reduction_pct}%</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-muted)" }}>Tasa garantizada:</span>
                      <strong style={{ color: "var(--accent-cyan)" }}>{result.loan_recommendation.guarantee_benefit.guaranteed_rate_pct}%</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-muted)" }}>Costo con garantía:</span>
                      <strong style={{ color: "var(--success)" }}>{formatCOP(result.loan_recommendation.guarantee_benefit.guaranteed_cost_cop)}</strong>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {result.conversion_recommendation && (
            <div className="glass-panel">
              <h4 style={{ fontSize: "0.95rem", color: "white", margin: "0 0 0.5rem 0", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <Globe size={16} style={{ color: "var(--accent-purple)" }} />
                Recomendación de Conversión
              </h4>
              <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                Ruta óptima: <strong>{result.conversion_recommendation.best_route === "direct" ? "Directa Fiat" : result.conversion_recommendation.best_route === "usdt" ? "Stablecoin (USDT)" : "Crypto Volátil (BNB)"}</strong>
                {" — "}{result.conversion_recommendation.recommendation}
                {result.conversion_recommendation.optimal_day > 0 && (
                  <span> (esperar {result.conversion_recommendation.optimal_day} días)</span>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
