import type {
  DashboardMetrics,
  DemandTrendPoint,
  ExpiryRiskItem,
  FacilityHealthSummary,
  IntelligencePipelineResult,
  ProcurementRecommendation,
  RedistributionRecommendation,
  StockoutForecast,
  SupplyChainDataset,
} from '../types/domain.js';
import { diffDaysUtc } from '../utils/dateUtils.js';
import { clamp, roundTo, sanitizeNonNegative } from '../utils/mathUtils.js';
import { buildDecisionAuditTrail, ENGINE_VERSION } from './auditEngine.js';
import { runExpiryEngine } from './expiryEngine.js';
import { runProcurementEngine } from './procurementEngine.js';
import { runRedistributionEngine } from './redistributionEngine.js';
import { runStockoutEngine } from './stockoutEngine.js';

function computeDemandTrends(dataset: SupplyChainDataset): DemandTrendPoint[] {
  const totalsByDate = new Map<string, number>();
  for (const record of dataset.consumption) {
    const diff = diffDaysUtc(dataset.referenceDate, record.date);
    if (diff !== null && diff >= 0 && diff < 30) {
      totalsByDate.set(
        record.date,
        (totalsByDate.get(record.date) ?? 0) + sanitizeNonNegative(record.quantityUsed)
      );
    }
  }

  const dates = [...totalsByDate.keys()].sort();
  return dates.map((date, idx) => {
    const windowStart = Math.max(0, idx - 6);
    let windowSum = 0;
    for (let i = windowStart; i <= idx; i += 1) {
      const d = dates[i];
      if (d) windowSum += totalsByDate.get(d) ?? 0;
    }
    return {
      date,
      totalConsumption: totalsByDate.get(date) ?? 0,
      movingAverage7d: roundTo(windowSum / (idx - windowStart + 1), 1),
    };
  });
}

function computeFacilityHealth(
  dataset: SupplyChainDataset,
  forecasts: StockoutForecast[],
  expiryRisks: ExpiryRiskItem[],
  redistributions: RedistributionRecommendation[]
): FacilityHealthSummary[] {
  const surplusFacilities = new Set(redistributions.map((r) => r.sourceFacilityId));

  return dataset.facilities.map((facility) => {
    const facForecasts = forecasts.filter((f) => f.facilityId === facility.id);
    const facExpiry = expiryRisks.filter((e) => e.facilityId === facility.id);

    const criticalCount = facForecasts.filter((f) => f.risk.category === 'CRITICAL').length;
    const highCount = facForecasts.filter((f) => f.risk.category === 'HIGH').length;
    const moderateCount = facForecasts.filter((f) => f.risk.category === 'MODERATE').length;
    const lowCount = facForecasts.filter((f) => f.risk.category === 'LOW').length;
    const nearExpiryCount = facExpiry.filter(
      (e) =>
        e.expiryStatus === 'CRITICAL_EXPIRY' ||
        e.expiryStatus === 'HIGH_EXPIRY_RISK' ||
        e.expiryStatus === 'EXPIRED'
    ).length;

    const surplusCount = facForecasts.filter(
      (f) => f.currentStock > f.safetyStock * 2 && f.risk.category === 'LOW'
    ).length;

    const avgRisk =
      facForecasts.length > 0
        ? facForecasts.reduce((sum, f) => sum + f.risk.score, 0) / facForecasts.length
        : 0;
    const healthScore = clamp(Math.round(100 - avgRisk - criticalCount * 6), 0, 100);

    let healthStatus: FacilityHealthSummary['healthStatus'] = 'HEALTHY';
    if (criticalCount > 0) healthStatus = 'CRITICAL';
    else if (highCount > 0) healthStatus = 'HIGH_RISK';
    else if (surplusFacilities.has(facility.id) || surplusCount >= 2) healthStatus = 'SURPLUS';

    return {
      facilityId: facility.id,
      facilityName: facility.name,
      facilityType: facility.type,
      location: facility.location,
      latitude: facility.latitude,
      longitude: facility.longitude,
      criticalCount,
      highCount,
      moderateCount,
      lowCount,
      nearExpiryCount,
      surplusCount,
      healthStatus,
      healthScore,
    };
  });
}

function computeDashboardMetrics(
  dataset: SupplyChainDataset,
  forecasts: StockoutForecast[],
  expiryRisks: ExpiryRiskItem[],
  redistributions: RedistributionRecommendation[],
  procurements: ProcurementRecommendation[],
  facilityHealth: FacilityHealthSummary[]
): DashboardMetrics {
  const totalUnitsInStock = forecasts.reduce((sum, f) => sum + f.currentStock, 0);
  const criticalStockoutRisks = forecasts.filter((f) => f.risk.category === 'CRITICAL').length;
  const highRiskMedicines = forecasts.filter((f) => f.risk.category === 'HIGH').length;
  const moderateRiskMedicines = forecasts.filter((f) => f.risk.category === 'MODERATE').length;
  const lowRiskMedicines = forecasts.filter((f) => f.risk.category === 'LOW').length;

  const expiredBatches = expiryRisks.filter((e) => e.expiryStatus === 'EXPIRED').length;
  const nearExpiryBatches = expiryRisks.filter(
    (e) =>
      e.expiryStatus === 'CRITICAL_EXPIRY' ||
      e.expiryStatus === 'HIGH_EXPIRY_RISK' ||
      e.expiryStatus === 'MODERATE_EXPIRY_RISK'
  ).length;

  const estimatedWastageUnits = expiryRisks.reduce((sum, e) => sum + e.potentialWastageQuantity, 0);
  const estimatedWastageRiskInr = expiryRisks.reduce(
    (sum, e) => sum + e.potentialWastageValueInr,
    0
  );

  // Impact metrics calculated strictly from recommendations
  const protectedPairs = new Set<string>();
  for (const r of redistributions) {
    if (
      r.expectedImpact.riskScoreReduction >= 10 ||
      r.priority === 'CRITICAL' ||
      r.priority === 'HIGH'
    ) {
      protectedPairs.add(`${r.destinationFacilityId}::${r.medicineId}`);
    }
  }
  for (const p of procurements) {
    if (p.priority === 'CRITICAL' || p.priority === 'HIGH') {
      protectedPairs.add(`${p.facilityId}::${p.medicineId}`);
    }
  }

  const estimatedUnitsSaved = redistributions.reduce(
    (sum, r) => sum + r.expectedImpact.unitsSavedFromExpiry,
    0
  );

  const estimatedEmergencyProcurementAvoidedInr =
    redistributions.reduce((sum, r) => sum + r.expectedImpact.emergencyProcurementAvoidedInr, 0) +
    procurements.reduce((sum, p) => sum + p.expectedImpact.emergencyProcurementAvoidedInr, 0);

  const averageNetworkHealthScore =
    facilityHealth.length > 0
      ? Math.round(
          facilityHealth.reduce((sum, f) => sum + f.healthScore, 0) / facilityHealth.length
        )
      : 100;

  return {
    totalMedicines: dataset.medicines.length,
    totalFacilities: dataset.facilities.length,
    totalBatches: dataset.batches.length,
    totalUnitsInStock,
    criticalStockoutRisks,
    highRiskMedicines,
    moderateRiskMedicines,
    lowRiskMedicines,
    nearExpiryBatches,
    expiredBatches,
    estimatedWastageUnits,
    estimatedWastageRiskInr,
    recommendedTransfers: redistributions.length,
    pendingProcurementActions: procurements.length,
    estimatedStockoutEventsPrevented: protectedPairs.size,
    estimatedUnitsSaved,
    estimatedEmergencyProcurementAvoidedInr,
    averageNetworkHealthScore,
  };
}

/**
 * Full deterministic intelligence pipeline:
 * DATA -> STOCKOUT & ANOMALY -> RISK -> EXPIRY (FEFO) -> REDISTRIBUTION -> PROCUREMENT -> IMPACT -> AUDIT
 */
export function runIntelligencePipeline(dataset: SupplyChainDataset): IntelligencePipelineResult {
  const startNs = process.hrtime.bigint();

  const stockoutForecasts = runStockoutEngine(dataset);
  const expiryRisks = runExpiryEngine(dataset, stockoutForecasts);
  const redistributionRecommendations = runRedistributionEngine(
    dataset,
    stockoutForecasts,
    expiryRisks
  );
  const procurementRecommendations = runProcurementEngine(
    dataset,
    stockoutForecasts,
    redistributionRecommendations
  );
  const facilityHealth = computeFacilityHealth(
    dataset,
    stockoutForecasts,
    expiryRisks,
    redistributionRecommendations
  );
  const demandTrends = computeDemandTrends(dataset);
  const metrics = computeDashboardMetrics(
    dataset,
    stockoutForecasts,
    expiryRisks,
    redistributionRecommendations,
    procurementRecommendations,
    facilityHealth
  );
  const auditTrail = buildDecisionAuditTrail({
    referenceDate: dataset.referenceDate,
    medicines: dataset.medicines,
    forecasts: stockoutForecasts,
    expiryRisks,
    redistributions: redistributionRecommendations,
    procurements: procurementRecommendations,
  });

  const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;

  return {
    engineVersion: ENGINE_VERSION,
    generatedAt: new Date().toISOString(),
    referenceDate: dataset.referenceDate,
    scenarioName: dataset.scenarioName,
    metrics,
    stockoutForecasts,
    expiryRisks,
    redistributionRecommendations,
    procurementRecommendations,
    facilityHealth,
    demandTrends,
    auditTrail,
    computationTimeMs: roundTo(elapsedMs, 2),
  };
}
