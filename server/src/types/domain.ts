export type FacilityType = 'hospital' | 'clinic' | 'health_center' | 'depot';
export type FacilityCriticality = 'critical' | 'high' | 'standard';
export type MedicineCriticality = 'vital' | 'essential' | 'standard';
export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
export type DemandTrend = 'increasing' | 'decreasing' | 'stable';
export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type ExpiryStatus =
  | 'EXPIRED'
  | 'CRITICAL_EXPIRY'
  | 'HIGH_EXPIRY_RISK'
  | 'MODERATE_EXPIRY_RISK'
  | 'SAFE';

export type ProcurementTiming =
  | 'IMMEDIATE_EMERGENCY'
  | 'ORDER_NOW'
  | 'SCHEDULED'
  | 'NO_ACTION';

export interface Facility {
  id: string;
  name: string;
  type: FacilityType;
  location: string;
  latitude: number;
  longitude: number;
  capacity: number;
  criticality: FacilityCriticality;
}

export interface Medicine {
  id: string;
  name: string;
  genericName: string;
  category: string;
  unit: string;
  criticality: MedicineCriticality;
  /** Simulated unit cost in INR for deterministic financial impact estimates */
  unitCostInr: number;
  shelfLifeDays: number;
}

export interface InventoryBatch {
  id: string;
  facilityId: string;
  medicineId: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string; // ISO YYYY-MM-DD
  receivedDate: string; // ISO YYYY-MM-DD
}

export interface ConsumptionRecord {
  id: string;
  facilityId: string;
  medicineId: string;
  date: string; // ISO YYYY-MM-DD
  quantityUsed: number;
}

export interface Supplier {
  id: string;
  name: string;
  medicineIds: string[];
  leadTimeDays: number;
  reliability: number; // 0 to 1
  location: string;
}

export interface IncomingShipment {
  id: string;
  facilityId: string;
  medicineId: string;
  supplierId: string;
  quantity: number;
  expectedArrivalDate: string; // ISO YYYY-MM-DD
}

export interface ExistingTransfer {
  id: string;
  sourceFacilityId: string;
  destinationFacilityId: string;
  medicineId: string;
  quantity: number;
  transportDays: number;
  status: 'in_transit' | 'scheduled' | 'completed';
}

export interface SupplyChainDataset {
  scenarioName: string;
  referenceDate: string; // ISO YYYY-MM-DD
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumption: ConsumptionRecord[];
  suppliers: Supplier[];
  incomingShipments: IncomingShipment[];
  existingTransfers: ExistingTransfer[];
}

export interface DemandAnomaly {
  detected: boolean;
  type: 'spike' | 'drop' | 'none';
  observedValue: number;
  expectedRange: { min: number; max: number };
  deviationPercent: number;
  zScore: number;
  impactOnPrediction: string;
}

export interface DataConfidence {
  level: ConfidenceLevel;
  score: number; // 0-100
  historyDaysCount: number;
  missingDaysCount: number;
  reasons: string[];
}

export interface RiskFactor {
  name: string;
  points: number;
  maxPoints: number;
  detail: string;
}

export interface RiskAssessment {
  score: number; // 0-100
  category: RiskLevel;
  contributingFactors: RiskFactor[];
  evidence: string[];
  recommendedAction: string;
}

export interface StockoutForecast {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  medicineCategory: string;
  unit: string;
  currentStock: number;
  expiredStockExcluded: number;
  incomingQuantity: number;
  avg7Day: number;
  avg30Day: number;
  avg90Day: number;
  demandTrend: DemandTrend;
  demandTrendPercent: number;
  demandVolatility: number; // std dev
  coefficientOfVariation: number;
  forecastDailyDemand: number;
  daysToStockout: number | null; // null when zero consumption & stock > 0
  effectiveCoverageDays: number; // finite bounded number for scoring/comparison
  safetyStock: number;
  reorderPoint: number;
  supplierId: string | null;
  supplierName: string;
  supplierLeadTimeDays: number;
  leadTimeGapDays: number;
  hasLeadTimeGap: boolean;
  anomaly: DemandAnomaly;
  confidence: DataConfidence;
  risk: RiskAssessment;
}

export interface ExpiryRiskItem {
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
  daysToExpiry: number;
  fefoRank: number;
  dailyDemand: number;
  expectedConsumptionBeforeExpiry: number;
  expectedRemainingAtExpiry: number;
  potentialWastageQuantity: number;
  potentialWastageValueInr: number;
  wastageRiskScore: number; // 0-100
  expiryStatus: ExpiryStatus;
  hasInvalidDate: boolean;
  recommendation: string;
}

export interface TransferBatchAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  daysToExpiry: number;
  quantity: number;
}

export interface ExpectedImpact {
  riskBefore: RiskLevel;
  riskAfter: RiskLevel;
  riskScoreReduction: number;
  unitsSavedFromExpiry: number;
  facilitiesProtected: number;
  additionalCoverageDays: number;
  emergencyProcurementAvoidedInr: number;
  wastageAvoidedInr: number;
  summary: string;
}

export interface RedistributionRecommendation {
  id: string;
  sourceFacilityId: string;
  sourceFacilityName: string;
  destinationFacilityId: string;
  destinationFacilityName: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  sourceAvailableQuantity: number;
  sourceSafetyStock: number;
  sourceSurplusQuantity: number;
  destinationCurrentStock: number;
  destinationDaysToStockout: number | null;
  destinationShortageQuantity: number;
  recommendedQuantity: number;
  transportDays: number;
  destinationSupplierLeadTimeDays: number;
  priority: RiskLevel;
  score: number; // 0-100
  fefoBatches: TransferBatchAllocation[];
  reasons: string[];
  expectedImpact: ExpectedImpact;
}

export interface ProcurementRecommendation {
  id: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  facilityId: string;
  facilityName: string;
  currentStock: number;
  incomingQuantity: number;
  inboundTransferQuantity: number;
  forecastDailyDemand: number;
  safetyStock: number;
  reorderPoint: number;
  recommendedQuantity: number;
  priority: RiskLevel;
  suggestedOrderTiming: ProcurementTiming;
  replenishmentGapDetected: boolean;
  leadTimeDays: number;
  coverageDays: number | null;
  supplierId: string | null;
  supplierName: string;
  estimatedCostInr: number;
  reasoning: string;
  expectedImpact: ExpectedImpact;
}

export interface DecisionAudit {
  id: string;
  timestamp: string;
  decisionType: 'REDISTRIBUTION' | 'PROCUREMENT' | 'EXPIRY_MITIGATION' | 'STOCKOUT_ALERT';
  medicineId: string;
  medicineName: string;
  facilityId: string;
  facilityName: string;
  trigger: string;
  evidence: Record<string, string | number | boolean | null>;
  calculatedRisk: RiskLevel;
  riskScore: number;
  recommendation: string;
  expectedImpact: ExpectedImpact;
  engineVersion: string;
  aiExplanationStatus: 'generated' | 'fallback' | 'pending';
  aiSummary?: string;
}

export interface DashboardMetrics {
  totalMedicines: number;
  totalFacilities: number;
  totalBatches: number;
  totalUnitsInStock: number;
  criticalStockoutRisks: number;
  highRiskMedicines: number;
  moderateRiskMedicines: number;
  lowRiskMedicines: number;
  nearExpiryBatches: number;
  expiredBatches: number;
  estimatedWastageUnits: number;
  estimatedWastageRiskInr: number;
  recommendedTransfers: number;
  pendingProcurementActions: number;
  estimatedStockoutEventsPrevented: number;
  estimatedUnitsSaved: number;
  estimatedEmergencyProcurementAvoidedInr: number;
  averageNetworkHealthScore: number;
}

export interface DemandTrendPoint {
  date: string;
  totalConsumption: number;
  movingAverage7d: number;
}

export interface FacilityHealthSummary {
  facilityId: string;
  facilityName: string;
  facilityType: FacilityType;
  location: string;
  latitude: number;
  longitude: number;
  criticalCount: number;
  highCount: number;
  moderateCount: number;
  lowCount: number;
  nearExpiryCount: number;
  surplusCount: number;
  healthStatus: 'CRITICAL' | 'HIGH_RISK' | 'SURPLUS' | 'HEALTHY';
  healthScore: number;
}

export interface IntelligencePipelineResult {
  engineVersion: string;
  generatedAt: string;
  referenceDate: string;
  scenarioName: string;
  metrics: DashboardMetrics;
  stockoutForecasts: StockoutForecast[];
  expiryRisks: ExpiryRiskItem[];
  redistributionRecommendations: RedistributionRecommendation[];
  procurementRecommendations: ProcurementRecommendation[];
  facilityHealth: FacilityHealthSummary[];
  demandTrends: DemandTrendPoint[];
  auditTrail: DecisionAudit[];
  computationTimeMs: number;
}

export interface SimulationInput {
  demandChangePercent: number; // -80 to +300
  supplierLeadTimeDeltaDays: number; // -10 to +30
  inventoryReductionPercent: number; // 0 to 100
  expiryAccelerationDays: number; // 0 to 90
  facilityId?: string;
  medicineId?: string;
  supplyDisruptionActive?: boolean;
  scenarioPresetId?: string;
}

export interface SimulationComparison {
  scenarioName: string;
  input: SimulationInput;
  before: {
    metrics: DashboardMetrics;
    forecasts: StockoutForecast[];
    redistributions: RedistributionRecommendation[];
    procurements: ProcurementRecommendation[];
  };
  after: {
    metrics: DashboardMetrics;
    forecasts: StockoutForecast[];
    redistributions: RedistributionRecommendation[];
    procurements: ProcurementRecommendation[];
  };
  delta: {
    criticalRiskDelta: number;
    highRiskDelta: number;
    additionalTransfers: number;
    additionalProcurementUnits: number;
    wastageUnitsDelta: number;
    riskScoreChangePercent: number;
  };
}

export interface AiExplanationRequest {
  targetType: 'stockout' | 'redistribution' | 'procurement' | 'expiry' | 'simulation';
  targetId?: string;
  facilityId?: string;
  medicineId?: string;
  simulationInput?: SimulationInput;
}

export interface AiExplanationResult {
  status: 'generated' | 'fallback';
  model: string;
  notice: string;
  headline: string;
  explanation: string;
  keyFactors: string[];
  recommendedNextStep: string;
  verifiedFacts: Record<string, string | number | boolean | null>;
  generatedAt: string;
}

export interface SystemHealth {
  status: 'healthy' | 'degraded';
  apiStatus: 'online';
  intelligenceEngineStatus: 'operational';
  dataEngineStatus: 'operational';
  cacheStatus: {
    enabled: boolean;
    entries: number;
    hits: number;
    misses: number;
  };
  aiStatus: {
    geminiConfigured: boolean;
    geminiLastStatus: 'ready' | 'unconfigured' | 'fallback_active';
    fallbackAvailable: true;
  };
  engineVersion: string;
  uptimeSeconds: number;
  scenarioLoaded: string;
}
