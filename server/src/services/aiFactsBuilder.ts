import type {
  AiExplanationRequest,
  IntelligencePipelineResult,
  SimulationComparison,
} from '../types/domain.js';

export type VerifiedFacts = Record<string, string | number | boolean | null>;

function buildRedistributionFacts(
  req: AiExplanationRequest,
  pipeline: IntelligencePipelineResult
): VerifiedFacts {
  const rec =
    (req.targetId
      ? pipeline.redistributionRecommendations.find((r) => r.id === req.targetId)
      : undefined) ??
    pipeline.redistributionRecommendations.find(
      (r) =>
        (!req.facilityId || r.destinationFacilityId === req.facilityId) &&
        (!req.medicineId || r.medicineId === req.medicineId)
    ) ??
    pipeline.redistributionRecommendations[0];

  if (!rec) {
    return {
      medicine: 'Network Inventory',
      facility: 'All Facilities',
      message: 'No active redistribution transfers required under current stock levels.',
    };
  }

  return {
    medicine: rec.medicineName,
    facility: rec.destinationFacilityName,
    sourceFacility: rec.sourceFacilityName,
    unit: rec.unit,
    currentStock: rec.destinationCurrentStock,
    daysToStockout: rec.destinationDaysToStockout,
    supplierLeadTime: rec.destinationSupplierLeadTimeDays,
    risk: rec.priority,
    recommendedTransfer: rec.recommendedQuantity,
    transportDays: rec.transportDays,
    sourceAvailableQuantity: rec.sourceAvailableQuantity,
    sourceSafetyStock: rec.sourceSafetyStock,
    unitsSavedFromExpiry: rec.expectedImpact.unitsSavedFromExpiry,
    impactSummary: rec.expectedImpact.summary,
  };
}

function buildProcurementFacts(
  req: AiExplanationRequest,
  pipeline: IntelligencePipelineResult
): VerifiedFacts {
  const rec =
    (req.targetId
      ? pipeline.procurementRecommendations.find((p) => p.id === req.targetId)
      : undefined) ??
    pipeline.procurementRecommendations.find(
      (p) =>
        (!req.facilityId || p.facilityId === req.facilityId) &&
        (!req.medicineId || p.medicineId === req.medicineId)
    ) ??
    pipeline.procurementRecommendations[0];

  if (!rec) {
    return { medicine: 'All Medicines', facility: 'Network', recommendedOrder: 0 };
  }

  return {
    medicine: rec.medicineName,
    facility: rec.facilityName,
    unit: rec.unit,
    supplier: rec.supplierName,
    currentStock: rec.currentStock,
    incomingQuantity: rec.incomingQuantity,
    inboundTransferQuantity: rec.inboundTransferQuantity,
    dailyDemand: rec.forecastDailyDemand,
    safetyStock: rec.safetyStock,
    reorderPoint: rec.reorderPoint,
    leadTimeDays: rec.leadTimeDays,
    recommendedOrder: rec.recommendedQuantity,
    suggestedTiming: rec.suggestedOrderTiming,
    replenishmentGapDetected: rec.replenishmentGapDetected,
    estimatedCostInr: rec.estimatedCostInr,
  };
}

function buildExpiryFacts(
  req: AiExplanationRequest,
  pipeline: IntelligencePipelineResult
): VerifiedFacts {
  const exp =
    (req.targetId ? pipeline.expiryRisks.find((e) => e.batchId === req.targetId) : undefined) ??
    pipeline.expiryRisks[0];

  if (!exp) {
    return { medicine: 'Network Batches', facility: 'All Facilities' };
  }

  return {
    medicine: exp.medicineName,
    facility: exp.facilityName,
    batchNumber: exp.batchNumber,
    unit: exp.unit,
    quantity: exp.quantity,
    daysToExpiry: exp.daysToExpiry,
    fefoRank: exp.fefoRank,
    dailyDemand: exp.dailyDemand,
    expectedConsumptionBeforeExpiry: exp.expectedConsumptionBeforeExpiry,
    potentialWastageQuantity: exp.potentialWastageQuantity,
    potentialWastageValueInr: exp.potentialWastageValueInr,
    recommendation: exp.recommendation,
  };
}

function buildStockoutFacts(
  req: AiExplanationRequest,
  pipeline: IntelligencePipelineResult
): VerifiedFacts {
  const forecast =
    pipeline.stockoutForecasts.find(
      (f) =>
        (!req.facilityId || f.facilityId === req.facilityId) &&
        (!req.medicineId || f.medicineId === req.medicineId)
    ) ?? pipeline.stockoutForecasts[0];

  if (!forecast) {
    return { medicine: 'Network', facility: 'All' };
  }

  return {
    medicine: forecast.medicineName,
    facility: forecast.facilityName,
    unit: forecast.unit,
    currentStock: forecast.currentStock,
    dailyDemand: forecast.forecastDailyDemand,
    daysToStockout: forecast.daysToStockout,
    supplierLeadTime: forecast.supplierLeadTimeDays,
    safetyStock: forecast.safetyStock,
    risk: forecast.risk.category,
    riskScore: forecast.risk.score,
    confidenceLevel: forecast.confidence.level,
    historyDays: forecast.confidence.historyDaysCount,
    anomalyDetected: forecast.anomaly.detected,
    anomalySummary: forecast.anomaly.impactOnPrediction,
    recommendedAction: forecast.risk.recommendedAction,
  };
}

export function buildVerifiedFactsForExplanation(
  req: AiExplanationRequest,
  pipeline: IntelligencePipelineResult,
  runSimulationFn: (
    input: NonNullable<AiExplanationRequest['simulationInput']>
  ) => SimulationComparison
): VerifiedFacts {
  switch (req.targetType) {
    case 'redistribution':
      return buildRedistributionFacts(req, pipeline);
    case 'procurement':
      return buildProcurementFacts(req, pipeline);
    case 'expiry':
      return buildExpiryFacts(req, pipeline);
    case 'simulation':
      if (req.simulationInput) {
        const sim = runSimulationFn(req.simulationInput);
        return {
          scenarioName: sim.scenarioName,
          demandChangePercent: sim.input.demandChangePercent,
          leadTimeDeltaDays: sim.input.supplierLeadTimeDeltaDays,
          criticalBefore: sim.before.metrics.criticalStockoutRisks,
          criticalAfter: sim.after.metrics.criticalStockoutRisks,
          transfersBefore: sim.before.metrics.recommendedTransfers,
          transfersAfter: sim.after.metrics.recommendedTransfers,
          additionalProcurementUnits: sim.delta.additionalProcurementUnits,
        };
      }
      return buildStockoutFacts(req, pipeline);
    case 'stockout':
    default:
      return buildStockoutFacts(req, pipeline);
  }
}
