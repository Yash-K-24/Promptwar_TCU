import type {
  AiExplanationRequest,
  AiExplanationResult,
  DashboardResponse,
  DecisionAudit,
  DisruptionPreset,
  ExpiryRiskItem,
  Facility,
  InventoryResponse,
  Medicine,
  NetworkResponse,
  ProcurementRecommendation,
  RedistributionRecommendation,
  SimulationComparison,
  SimulationInput,
  StockoutForecast,
  SystemHealth,
} from '../types/api';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
    },
    ...options,
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody.error) errorMessage = errBody.error;
    } catch {
      // Ignore parse failure on error body
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as T;
}

function toQueryString(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const apiClient = {
  getDashboard(filters: {
    facilityId?: string;
    medicineId?: string;
    riskLevel?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<DashboardResponse> {
    return requestJson<DashboardResponse>(`/api/dashboard${toQueryString(filters)}`);
  },

  getFacilities(): Promise<{ items: Facility[] }> {
    return requestJson<{ items: Facility[] }>('/api/facilities');
  },

  getMedicines(): Promise<{ items: Medicine[] }> {
    return requestJson<{ items: Medicine[] }>('/api/medicines');
  },

  getInventory(query: {
    search?: string;
    facilityId?: string;
    medicineId?: string;
    riskLevel?: string;
    expiryStatus?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }): Promise<InventoryResponse> {
    return requestJson<InventoryResponse>(`/api/inventory${toQueryString(query)}`);
  },

  getStockouts(): Promise<{
    items: StockoutForecast[];
    scenarioName: string;
    referenceDate: string;
  }> {
    return requestJson('/api/forecast/stockouts');
  },

  getExpiryRisks(): Promise<{
    items: ExpiryRiskItem[];
    scenarioName: string;
    referenceDate: string;
  }> {
    return requestJson('/api/expiry/risks');
  },

  getRedistributions(): Promise<{ items: RedistributionRecommendation[] }> {
    return requestJson('/api/redistribution/recommendations');
  },

  getProcurements(): Promise<{ items: ProcurementRecommendation[] }> {
    return requestJson('/api/procurement/recommendations');
  },

  getNetwork(): Promise<NetworkResponse> {
    return requestJson('/api/network');
  },

  getSimulationPresets(): Promise<{ items: DisruptionPreset[] }> {
    return requestJson('/api/simulation/presets');
  },

  runSimulation(input: SimulationInput): Promise<SimulationComparison> {
    return requestJson('/api/simulation/run', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  loadDemoScenario(scenario: 'default' | 'critical-supply'): Promise<{
    message: string;
    scenarioName: string;
  }> {
    return requestJson('/api/demo/load', {
      method: 'POST',
      body: JSON.stringify({ scenario }),
    });
  },

  explainDecision(payload: AiExplanationRequest): Promise<AiExplanationResult> {
    return requestJson('/api/ai/explain', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAuditTrail(): Promise<{ items: DecisionAudit[] }> {
    return requestJson('/api/audit');
  },

  getHealth(): Promise<SystemHealth> {
    return requestJson('/api/health');
  },
};
