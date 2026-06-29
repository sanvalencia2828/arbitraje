import React, { useState, useEffect } from "react";
import { api } from "../services/api";
import { RefreshCw, Plus, Trash2, Database, Globe, AlertCircle, CheckCircle } from "lucide-react";

export default function ManualPoolsPanel() {
  const [pools, setPools] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    pool_address: "",
    tick_lower: "",
    tick_upper: "",
    liquidity: "",
    network: "mainnet"
  });

  const fetchPools = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.getManualPools();
      setPools(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPools();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!form.pool_address || !form.tick_lower || !form.tick_upper || !form.liquidity) {
      setError("Todos los campos son obligatorios");
      return;
    }
    try {
      await api.addManualPool({
        pool_address: form.pool_address,
        tick_lower: parseInt(form.tick_lower),
        tick_upper: parseInt(form.tick_upper),
        liquidity: parseFloat(form.liquidity),
        network: form.network
      });
      setSuccess("Pool agregado exitosamente");
      setForm({ pool_address: "", tick_lower: "", tick_upper: "", liquidity: "", network: "mainnet" });
      fetchPools();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDelete = async (id) => {
    setError("");
    setSuccess("");
    try {
      await api.deleteManualPool(id);
      setSuccess("Pool eliminado");
      fetchPools();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="glass-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h3 style={{ fontSize: "1.2rem", color: "white", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Database size={20} style={{ color: "var(--accent-cyan)" }} />
            Pools Manuales — Rango de Ticks
          </h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "0.25rem 0 0 0" }}>
            Gestiona pools personalizados con rangos de liquidez concentrada.
          </p>
        </div>
        <button className="glow-btn btn-sm" onClick={fetchPools} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin-animation" : ""} />
          {loading ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {success && (
        <div className="alert alert-success" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <CheckCircle size={16} /> {success}
        </div>
      )}

      <div className="glass-panel">
        <h3 style={{ fontSize: "1.1rem", color: "white", margin: "0 0 1rem 0", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Plus size={18} style={{ color: "var(--success)" }} />
          Agregar Nuevo Pool
        </h3>
        <form onSubmit={handleAdd} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem" }}>
          <div>
            <label className="input-label">Pool Address</label>
            <input className="input-glass" type="text" value={form.pool_address} onChange={e => setForm({ ...form, pool_address: e.target.value })} placeholder="0x..." />
          </div>
          <div>
            <label className="input-label">Tick Lower</label>
            <input className="input-glass" type="number" value={form.tick_lower} onChange={e => setForm({ ...form, tick_lower: e.target.value })} />
          </div>
          <div>
            <label className="input-label">Tick Upper</label>
            <input className="input-glass" type="number" value={form.tick_upper} onChange={e => setForm({ ...form, tick_upper: e.target.value })} />
          </div>
          <div>
            <label className="input-label">Liquidity</label>
            <input className="input-glass" type="number" value={form.liquidity} onChange={e => setForm({ ...form, liquidity: e.target.value })} step="any" />
          </div>
          <div>
            <label className="input-label">Network</label>
            <select className="input-glass" value={form.network} onChange={e => setForm({ ...form, network: e.target.value })}>
              <option value="mainnet">Ethereum Mainnet</option>
              <option value="arbitrum">Arbitrum</option>
              <option value="optimism">Optimism</option>
              <option value="polygon">Polygon</option>
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button type="submit" className="glow-btn" style={{ width: "100%" }}>
              <Plus size={16} /> Agregar Pool
            </button>
          </div>
        </form>
      </div>

      <div className="glass-panel" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "1.5rem 1.5rem 0.5rem 1.5rem" }}>
          <h3 style={{ fontSize: "1.1rem", color: "white", margin: 0 }}>
            Pools Registrados ({pools.length})
          </h3>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="pool-table">
            <thead>
              <tr>
                <th>Pool Address</th>
                <th>Network</th>
                <th>Tick Lower</th>
                <th>Tick Upper</th>
                <th>Liquidity</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {pools.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "2rem", textAlign: "center", color: "var(--text-muted)" }}>
                    No hay pools manuales registrados.
                  </td>
                </tr>
              ) : (
                pools.map((pool) => (
                  <tr key={pool.id}>
                    <td style={{ color: "var(--accent-cyan)", fontFamily: "monospace", fontSize: "0.8rem", maxWidth: "250px", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {pool.pool_address}
                    </td>
                    <td>
                      <span className="badge badge-info" style={{ fontSize: "0.65rem" }}>{pool.network}</span>
                    </td>
                    <td style={{ fontFamily: "monospace" }}>{pool.tick_lower}</td>
                    <td style={{ fontFamily: "monospace" }}>{pool.tick_upper}</td>
                    <td style={{ fontFamily: "monospace" }}>{pool.liquidity?.toExponential(2)}</td>
                    <td>
                      <button className="btn btn-secondary btn-sm" onClick={() => handleDelete(pool.id)}
                        style={{ color: "var(--danger)", borderColor: "rgba(239,68,68,0.3)" }}>
                        <Trash2 size={14} /> Eliminar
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
