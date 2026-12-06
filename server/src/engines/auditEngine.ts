import type {
  DecisionAudit,
  ExpiryRiskItem,
  Medicine,
  ProcurementRecommendation,
  RedistributionRecommendation,
  StockoutForecast,
} from '../types/domain.js';
import { roundTo } from '../utils/mathUtils.js';

export const ENGINE_VERSION = '1.0.0';

/**
 * Generates deterministic, non-PHI audit records for every significant system decision
 * (redistribution transfers, urgent procurements, and high-risk expiry mitigations).
 */
export function buildDecisionAuditTrail(params: {
  referenceDate: string;
  medicines: Medicine[];
  forecasts: StockoutForecast[];
  expiryRisks: ExpiryRiskItem[];
  redistributions: RedistributionRecommendation[];
  procurements: ProcurementRecommendation[];
}): DecisionAudit[] {
  const medicineMap = new Map<string, Medicine>(params.medicines.map((m) => [m.id, m]));
  const forecastMap = new Map<string, StockoutForecast>(
    params.forecasts.map((f) => [`${f.facilityId}::${f.medicineId}`, f])
  );
  const audits: DecisionAudit[] = [];
  let seq = 1001;
  const timestampBase = `${params.referenceDate}T08:30:00.000Z`;

  for (const transfer of params.redistributions) {
    const destForecast = forecastMap.get(
      `${transfer.destinationFacilityId}::${transfer.medicineId}`
    );
    audits.push({
      id: `DEC-${seq++}`,
      timestamp: timestampBase,
      decisionType: 'REDISTRIBUTION',
      medicineId: transfer.medicineId,
      medicineName: transfer.medicineName,
      facilityId: transfer.destinationFacilityId,
      facilityName: transfer.destinationFacilityName,
      trigger:
        transfer.expectedImpact.unitsSavedFromExpiry > 0
          ? 'Predicted stockout + near-expiry rescue (FEFO)'
          : 'Predicted stockout before supplier lead time',
      evidence: {
        sourceFacility: transfer.sourceFacilityName,
        destinationCurrentStock: transfer.destinationCurrentStock,
        dailyDemand: destForecast?.forecastDailyDemand ?? 0,
        daysToStockout: transfer.destinationDaysToStockout,
        supplierLeadTimeDays: transfer.destinationSupplierLeadTimeDays,
        transportDays: transfer.transportDays,
        sourceSurplusAfterSafety: transfer.sourceSurplusQuantity,
        matchingScore: transfer.score,
      },
      calculatedRisk: transfer.priority,
      riskScore: destForecast?.risk.score ?? transfer.score,
      recommendation: `Transfer ${transfer.recommendedQuantity} ${transfer.unit} from ${transfer.sourceFacilityName} to ${transfer.destinationFacilityName}`,
      expectedImpact: transfer.expectedImpact,
      engineVersion: ENGINE_VERSION,
      aiExplanationStatus: 'fallback',
    });
  }

  for (const proc of params.procurements) {
    const forecast = forecastMap.get(`${proc.facilityId}::${proc.medicineId}`);
    audits.push({
      id: `DEC-${seq++}`,
      timestamp: timestampBase,
      decisionType: 'PROCUREMENT',
      medicineId: proc.medicineId,
      medicineName: proc.medicineName,
      facilityId: proc.facilityId,
      facilityName: proc.facilityName,
      trigger: proc.replenishmentGapDetected
        ? 'Replenishment gap detected (coverage < lead time)'
        : 'Inventory below reorder point',
      evidence: {
        currentStock: proc.currentStock,
        incomingQuantity: proc.incomingQuantity,
        inboundTransfers: proc.inboundTransferQuantity,
        forecastDailyDemand: proc.forecastDailyDemand,
        safetyStock: proc.safetyStock,
        reorderPoint: proc.reorderPoint,
        leadTimeDays: proc.leadTimeDays,
      },
      calculatedRisk: proc.priority,
      riskScore: forecast?.risk.score ?? 0,
      recommendation: `Order ${proc.recommendedQuantity} ${proc.unit} from ${proc.supplierName} (${proc.suggestedOrderTiming})`,
      expectedImpact: proc.expectedImpact,
      engineVersion: ENGINE_VERSION,
      aiExplanationStatus: 'fallback',
    });
  }

  for (const exp of params.expiryRisks) {
    if (
      exp.expiryStatus !== 'CRITICAL_EXPIRY' &&
      exp.expiryStatus !== 'EXPIRED' &&
      exp.potentialWastageQuantity <= 0
    ) {
      continue;
    }
    const med = medicineMap.get(exp.medicineId);
    audits.push({
      id: `DEC-${seq++}`,
      timestamp: timestampBase,
      decisionType: 'EXPIRY_MITIGATION',
      medicineId: exp.medicineId,
      medicineName: exp.medicineName,
      facilityId: exp.facilityId,
      facilityName: exp.facilityName,
      trigger:
        exp.expiryStatus === 'EXPIRED'
          ? 'Expired batch detected in inventory'
          : 'Near-expiry wastage risk detected',
      evidence: {
        batchNumber: exp.batchNumber,
        quantity: exp.quantity,
        daysToExpiry: exp.daysToExpiry,
        dailyDemand: exp.dailyDemand,
        expectedConsumptionBeforeExpiry: exp.expectedConsumptionBeforeExpiry,
        potentialWastageUnits: exp.potentialWastageQuantity,
      },
      calculatedRisk:
        exp.expiryStatus === 'EXPIRED' || exp.expiryStatus === 'CRITICAL_EXPIRY'
          ? 'CRITICAL'
          : 'HIGH',
      riskScore: exp.wastageRiskScore,
      recommendation: exp.recommendation,
      expectedImpact: {
        riskBefore: exp.expiryStatus === 'CRITICAL_EXPIRY' ? 'CRITICAL' : 'HIGH',
        riskAfter: 'LOW',
        riskScoreReduction: Math.min(60, exp.wastageRiskScore),
        unitsSavedFromExpiry: exp.potentialWastageQuantity,
        facilitiesProtected: 1,
        additionalCoverageDays: 0,
        emergencyProcurementAvoidedInr: 0,
        wastageAvoidedInr: roundTo(exp.potentialWastageQuantity * (med?.unitCostInr ?? 10), 0),
        summary: exp.recommendation,
      },
      engineVersion: ENGINE_VERSION,
      aiExplanationStatus: 'fallback',
    });
  }

  return audits;
}
