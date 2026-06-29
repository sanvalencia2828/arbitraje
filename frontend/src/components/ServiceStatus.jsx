import React, { useState, useEffect } from "react";
import { Activity, AlertCircle, CheckCircle, RefreshCw } from "lucide-react";
import "./ServiceStatus.css";

export default function ServiceStatus() {
  const [status, setStatus] = useState({
    circuitBreakers: {},
    caches: {},
    loading: true,
    error: null
  });

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 10000); // Refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const fetchStatus = async () => {
    try {
      const [breakersRes, cachesRes] = await Promise.all([
        fetch("http://127.0.0.1:8000/api/health/circuit-breakers"),
        fetch("http://127.0.0.1:8000/api/health/caches")
      ]);

      if (!breakersRes.ok || !cachesRes.ok) {
        throw new Error("Failed to fetch status");
      }

      const breakersData = await breakersRes.json();
      const cachesData = await cachesRes.json();

      setStatus({
        circuitBreakers: breakersData.circuit_breakers || {},
        caches: cachesData.caches || {},
        loading: false,
        error: null
      });
    } catch (err) {
      setStatus(prev => ({
        ...prev,
        loading: false,
        error: err.message
      }));
    }
  };

  const getStateIcon = (state) => {
    switch (state) {
      case "closed":
        return <CheckCircle className="w-4 h-4 text-green-400" />;
      case "open":
        return <AlertCircle className="w-4 h-4 text-red-400" />;
      case "half_open":
        return <RefreshCw className="w-4 h-4 text-yellow-400 animate-spin" />;
      default:
        return <Activity className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStateColor = (state) => {
    switch (state) {
      case "closed":
        return "bg-green-500/20 border-green-500/50";
      case "open":
        return "bg-red-500/20 border-red-500/50";
      case "half_open":
        return "bg-yellow-500/20 border-yellow-500/50";
      default:
        return "bg-gray-500/20 border-gray-500/50";
    }
  };

  return (
    <div className="service-status-container">
      <div className="status-header">
        <Activity className="w-5 h-5 text-cyan-400" />
        <h3>Estado de Servicios Externos</h3>
        <button
          onClick={fetchStatus}
          className="refresh-btn"
          disabled={status.loading}
        >
          <RefreshCw className={status.loading ? "animate-spin" : ""} />
        </button>
      </div>

      {status.error && (
        <div className="error-message">
          <AlertCircle className="w-4 h-4" />
          <span>{status.error}</span>
        </div>
      )}

      {/* Circuit Breakers */}
      <div className="status-section">
        <h4>Circuit Breakers</h4>
        <div className="breaker-grid">
          {Object.entries(status.circuitBreakers).map(([service, breaker]) => (
            <div key={service} className={`breaker-card ${getStateColor(breaker.state)}`}>
              <div className="breaker-header">
                {getStateIcon(breaker.state)}
                <span className="service-name">{service}</span>
              </div>
              <div className="breaker-status">
                <span className="state-badge">{breaker.state}</span>
              </div>
              <div className="breaker-details">
                <p>Fallos: {breaker.failure_count}</p>
                {breaker.time_until_retry > 0 && (
                  <p>Reintento en: {breaker.time_until_retry}s</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Caches */}
      <div className="status-section">
        <h4>Estado de Cachés</h4>
        <div className="cache-grid">
          {Object.entries(status.caches).map(([source, cache]) => (
            <div key={source} className="cache-card">
              <div className="cache-header">
                <span className="source-name">{source}</span>
              </div>
              <div className="cache-stats">
                <p>
                  <strong>Válidas:</strong> {cache.valid_entries}/{cache.total_entries}
                </p>
                <p>
                  <strong>TTL:</strong> {cache.ttl_seconds}s
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="status-footer">
        <p className="text-xs text-gray-400">
          Actualizado: {new Date().toLocaleTimeString()}
        </p>
      </div>
    </div>
  );
}
