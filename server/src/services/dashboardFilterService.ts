import type {
  DashboardMetrics,
  DecisionAudit,
  IntelligencePipelineResult,
  RiskLevel,
} from '../types/domain.js';

export interface DashboardFilters {
  facilityId?: string;
  medicineId?: string;
  riskLevel?: RiskLevel;
  startDate?: string;
  endDate?: string;
}

export function buildFilteredDashboard(
  pipeline: IntelligencePipelineResult,
  filters: DashboardFilters,
  auditAiOverrides: Map<string, { status: 'generated' | 'fallback'; summary: string }>
) {
  const matchesPair = (facId: string, medId: string) => {
    if (filters.facilityId && facId !== filters.facilityId) return false;
    if (filters.medicineId && medId !== filters.medicineId) return false;
    return true;
  };

  const forecasts = pipeline.stockoutForecasts.filter((f) => {
    if (!matchesPair(f.facilityId, f.medicineId)) return false;
    if (filters.riskLevel && f.risk.category !== filters.riskLevel) return false;
    return true;
  });

  const expiryRisks = pipeline.expiryRisks.filter((e) => matchesPair(e.facilityId, e.medicineId));

  const redistributions = pipeline.redistributionRecommendations.filter((r) => {
    if (filters.medicineId && r.medicineId !== filters.medicineId) return false;
    if (
      filters.facilityId &&
      r.sourceFacilityId !== filters.facilityId &&
      r.destinationFacilityId !== filters.facilityId
    ) {
      return false;
    }
    if (filters.riskLevel && r.priority !== filters.riskLevel) return false;
    return true;
  });

  const procurements = pipeline.procurementRecommendations.filter((p) => {
    if (!matchesPair(p.facilityId, p.medicineId)) return false;
    if (filters.riskLevel && p.priority !== filters.riskLevel) return false;
    return true;
  });

  const demandTrends = pipeline.demandTrends.filter((point) => {
    if (filters.startDate && point.date < filters.startDate) return false;
    if (filters.endDate && point.date > filters.endDate) return false;
    return true;
  });

  const auditTrail: DecisionAudit[] = pipeline.auditTrail
    .filter((a) => {
      if (!matchesPair(a.facilityId, a.medicineId)) return false;
      if (filters.riskLevel && a.calculatedRisk !== filters.riskLevel) return false;
      return true;
    })
    .map((a) => {
      const override = auditAiOverrides.get(`${a.decisionType}::${a.medicineId}::${a.facilityId}`);
      return override
        ? { ...a, aiExplanationStatus: override.status, aiSummary: override.summary }
        : a;
    });

  const hasFilters = Boolean(filters.facilityId || filters.medicineId || filters.riskLevel);
  const metrics: DashboardMetrics = hasFilters
    ? {
        totalMedicines: new Set(forecasts.map((f) => f.medicineId)).size,
        totalFacilities: new Set(forecasts.map((f) => f.facilityId)).size,
        totalBatches: expiryRisks.length,
        totalUnitsInStock: forecasts.reduce((s, f) => s + f.currentStock, 0),
        criticalStockoutRisks: forecasts.filter((f) => f.risk.category === 'CRITICAL').length,
        highRiskMedicines: forecasts.filter((f) => f.risk.category === 'HIGH').length,
        moderateRiskMedicines: forecasts.filter((f) => f.risk.category === 'MODERATE').length,
        lowRiskMedicines: forecasts.filter((f) => f.risk.category === 'LOW').length,
        nearExpiryBatches: expiryRisks.filter(
          (e) =>
            e.expiryStatus === 'CRITICAL_EXPIRY' ||
            e.expiryStatus === 'HIGH_EXPIRY_RISK' ||
            e.expiryStatus === 'MODERATE_EXPIRY_RISK'
        ).length,
        expiredBatches: expiryRisks.filter((e) => e.expiryStatus === 'EXPIRED').length,
        estimatedWastageUnits: expiryRisks.reduce((s, e) => s + e.potentialWastageQuantity, 0),
        estimatedWastageRiskInr: expiryRisks.reduce((s, e) => s + e.potentialWastageValueInr, 0),
        recommendedTransfers: redistributions.length,
        pendingProcurementActions: procurements.length,
        estimatedStockoutEventsPrevented: new Set([
          ...redistributions.map((r) => `${r.destinationFacilityId}::${r.medicineId}`),
          ...procurements.map((p) => `${p.facilityId}::${p.medicineId}`),
        ]).size,
        estimatedUnitsSaved: redistributions.reduce(
          (s, r) => s + r.expectedImpact.unitsSavedFromExpiry,
          0
        ),
        estimatedEmergencyProcurementAvoidedInr:
          redistributions.reduce((s, r) => s + r.expectedImpact.emergencyProcurementAvoidedInr, 0) +
          procurements.reduce((s, p) => s + p.expectedImpact.emergencyProcurementAvoidedInr, 0),
        averageNetworkHealthScore: pipeline.metrics.averageNetworkHealthScore,
      }
    : pipeline.metrics;

  return {
    engineVersion: pipeline.engineVersion,
    generatedAt: pipeline.generatedAt,
    referenceDate: pipeline.referenceDate,
    scenarioName: pipeline.scenarioName,
    computationTimeMs: pipeline.computationTimeMs,
    metrics,
    criticalAlerts: forecasts
      .filter((f) => f.risk.category === 'CRITICAL' || f.risk.category === 'HIGH')
      .slice(0, 12),
    stockoutForecasts: forecasts,
    expiryRisks: expiryRisks.slice(0, 20),
    redistributionRecommendations: redistributions,
    procurementRecommendations: procurements,
    demandTrends,
    facilityHealth: pipeline.facilityHealth,
    recentDecisions: auditTrail.slice(0, 8),
  };
}
