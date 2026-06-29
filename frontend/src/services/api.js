const BASE_URL = "http://127.0.0.1:8000/api";

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  const config = {
    ...options,
    headers,
  };

  try {
    const response = await fetch(url, config);
    if (!response.ok) {
      const errText = await response.text();
      let errMsg = `Request failed with status ${response.status}`;
      try {
        const errJson = JSON.parse(errText);
        errMsg = errJson.detail || errMsg;
      } catch (e) {
        if (errText) errMsg = errText;
      }
      throw new Error(errMsg);
    }
    
    // For binary downloads like CSV exports
    if (config.responseType === "blob") {
      return await response.blob();
    }
    
    return await response.json();
  } catch (error) {
    console.error(`API Error: ${error.message}`);
    throw error;
  }
}

export const api = {
  // Arbitrage endpoints
  getArbitragePairs: () => {
    return request("/arbitrage/pairs");
  },
  
  addArbitragePair: (data) => {
    return request("/arbitrage/pairs", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  
  updateArbitragePair: (id, data) => {
    return request(`/arbitrage/pairs/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  
  deleteArbitragePair: (id) => {
    return request(`/arbitrage/pairs/${id}`, { method: "DELETE" });
  },
  
  getActiveOpportunities: () => {
    return request("/arbitrage/opportunities");
  },
  
  getOpportunityHistory: () => {
    return request("/arbitrage/history");
  },

  getArbitrageSpot: (rpcUrl, poolAddress, pairId) => {
    let query = "";
    const params = [];
    if (rpcUrl) params.push(`rpc_url=${encodeURIComponent(rpcUrl)}`);
    if (poolAddress) params.push(`pool_address=${encodeURIComponent(poolAddress)}`);
    if (pairId) params.push(`pair_id=${pairId}`);
    if (params.length > 0) query = `?${params.join("&")}`;
    return request(`/arbitrage/spot${query}`);
  },
  
  simulateSwap: (amountIn, direction, rpcUrl, poolAddress, pairId) => {
    let query = `?amount_in=${amountIn}&direction=${direction}`;
    if (rpcUrl) query += `&rpc_url=${encodeURIComponent(rpcUrl)}`;
    if (poolAddress) query += `&pool_address=${encodeURIComponent(poolAddress)}`;
    if (pairId) query += `&pair_id=${pairId}`;
    return request(`/arbitrage/simulate-swap${query}`, { method: "POST" });
  },


  // Monte Carlo endpoints
  getPairStats: (pair, windowDays = 90) => {
    return request(`/montecarlo/stats/${encodeURIComponent(pair)}?window_days=${windowDays}`);
  },

  runSimulation: (data) => {
    return request("/montecarlo/simulate", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getSimulationHistory: () => {
    return request("/montecarlo/history");
  },

  exportSimulationCsv: async (simulationId, filename) => {
    const blob = await request(`/montecarlo/export/${simulationId}`, {
      responseType: "blob",
    });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.setAttribute("download", filename || `simulation_${simulationId}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  },

  // Manual pool endpoints
  getManualPools: () => {
    return request("/pools/manual");
  },

  addManualPool: (data) => {
    return request("/pools/manual", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  deleteManualPool: (id) => {
    return request(`/pools/manual/${id}`, { method: "DELETE" });
  },

  // Alerts endpoints
  getAlertConfigs: () => {
    return request("/alerts/config");
  },

  createAlertConfig: (data) => {
    return request("/alerts/config", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  deleteAlertConfig: (id) => {
    return request(`/alerts/config/${id}`, { method: "DELETE" });
  },

  getAlertLogs: () => {
    return request("/alerts/logs");
  },

  checkAlerts: () => {
    return request("/alerts/check", { method: "POST" });
  },

  // New Triangular Arbitrage endpoints
  getTriangularOpportunities: (amount = 1000.0, threshold = 0.3, dex = "all") => {
    return request(`/triangular/opportunities?amount=${amount}&threshold=${threshold}&dex=${encodeURIComponent(dex)}`);
  },

  executeTriangularRoute: (data) => {
    return request("/triangular/execute", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getTriangularHistory: () => {
    return request("/triangular/history");
  },

  // New Market Ticker endpoints
  getMarketPairs: () => {
    return request("/market/pairs");
  },

  getMarketPrice: (pair) => {
    return request(`/market/price?pair=${encodeURIComponent(pair)}`);
  },

  getMarketSentiment: () => {
    return request("/sentiment");
  },

  // New Multivariate Conversion Optimization endpoint
  optimizeConversion: (data) => {
    return request("/montecarlo/optimize-conversion", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  // New Backtesting endpoints
  runBacktest: (data) => {
    return request("/backtest/run", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getBacktestResults: () => {
    return request("/backtest/results");
  },

  // New Capital Allocation endpoints
  getCapitalAllocation: (capital = 10000.0, stopLossPct = 2.0, maxExposure = 0.4) => {
    return request(`/allocation/recommendation?capital=${capital}&stop_loss_pct=${stopLossPct}&max_exposure=${maxExposure}`);
  },

  // New Strategy documentation and calibration endpoints
  getStrategyDocs: () => {
    return request("/docs/strategy");
  },

  calibrateStrategyThresholds: () => {
    return request("/docs/strategy/calibrate", { method: "POST" });
  },

  // Lending optimization endpoints
  optimizeLending: (data) => {
    return request("/lending/optimize", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  // Interest rates endpoint
  getInterestRates: (forceRefresh = false) => {
    return request(`/rates/interest${forceRefresh ? "?force_refresh=true" : ""}`);
  },

  // Savings Plan endpoint
  optimizeSavingsPlan: (data) => {
    return request("/savings-plan/optimize", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  // Pool Comparator endpoint
  comparePools: (data) => {
    return request("/pools/compare", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
};

