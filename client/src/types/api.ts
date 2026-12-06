import type {
  AiExplanationRequest,
  AiExplanationResult,
  DashboardMetrics,
  DecisionAudit,
  DemandTrendPoint,
  ExpiryRiskItem,
  ExpiryStatus,
  Facility,
  FacilityHealthSummary,
  Medicine,
  ProcurementRecommendation,
  RedistributionRecommendation,
  RiskLevel,
  SimulationComparison,
  SimulationInput,
  StockoutForecast,
  SystemHealth,
} from '../../../server/src/types/domain';

export type {
  AiExplanationRequest,
  AiExplanationResult,
  DashboardMetrics,
  DecisionAudit,
  DemandTrendPoint,
  ExpiryRiskItem,
  ExpiryStatus,
  Facility,
  FacilityHealthSummary,
  Medicine,
  ProcurementRecommendation,
  RedistributionRecommendation,
  RiskLevel,
  SimulationComparison,
  SimulationInput,
  StockoutForecast,
  SystemHealth,
};

export interface DashboardResponse {
  engineVersion: string;
  generatedAt: string;
  referenceDate: string;
  scenarioName: string;
  computationTimeMs: number;
  metrics: DashboardMetrics;
  criticalAlerts: StockoutForecast[];
  stockoutForecasts: StockoutForecast[];
  expiryRisks: ExpiryRiskItem[];
  redistributionRecommendations: RedistributionRecommendation[];
  procurementRecommendations: ProcurementRecommendation[];
  demandTrends: DemandTrendPoint[];
  facilityHealth: FacilityHealthSummary[];
  recentDecisions: DecisionAudit[];
}

export interface InventoryRow {
  batchId: string;
  batchNumber: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineCategory: string;
  unit: string;
  quantity: number;
  expiryDate: string;
  receivedDate: string;
  daysToExpiry: number;
  expiryStatus: ExpiryStatus;
  potentialWastageQuantity: number;
  avgDailyConsumption: number;
  daysOfStockRemaining: number | null;
  riskLevel: RiskLevel;
  riskScore: number;
  supplierName: string;
  incomingQuantity: number;
}

export interface InventoryResponse {
  items: InventoryRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface NetworkFacilityNode {
  id: string;
  nodeType: 'facility';
  name: string;
  facilityType: string;
  location: string;
  latitude: number;
  longitude: number;
  healthStatus: 'CRITICAL' | 'HIGH_RISK' | 'SURPLUS' | 'HEALTHY';
  healthScore: number;
  criticalCount: number;
  highCount: number;
  nearExpiryCount: number;
  surplusCount: number;
  criticalMedicines: Array<{
    medicineId: string;
    medicineName: string;
    daysToStockout: number | null;
    riskCategory: RiskLevel;
    riskScore: number;
  }>;
  expiryRisks: ExpiryRiskItem[];
  pendingTransfers: RedistributionRecommendation[];
  procurementRecommendations: ProcurementRecommendation[];
}

export interface NetworkSupplierNode {
  id: string;
  nodeType: 'supplier';
  name: string;
  location: string;
  leadTimeDays: number;
  reliability: number;
  medicineCount: number;
  latitude: number;
  longitude: number;
}

export interface NetworkEdge {
  id: string;
  edgeType: 'existing_transfer' | 'recommended_transfer' | 'supply_route';
  sourceId: string;
  targetId: string;
  label: string;
  quantity: number;
  transportDays: number;
  priority: RiskLevel;
}

export interface NetworkResponse {
  facilityNodes: NetworkFacilityNode[];
  supplierNodes: NetworkSupplierNode[];
  edges: NetworkEdge[];
}

export interface DisruptionPreset {
  id: string;
  name: string;
  description: string;
  input: SimulationInput;
}
