import type {
  Facility,
  Medicine,
  ProcurementRecommendation,
  ProcurementTiming,
  RedistributionRecommendation,
  RiskLevel,
  StockoutForecast,
  Supplier,
  SupplyChainDataset,
} from '../types/domain.js';
import { roundTo } from '../utils/mathUtils.js';
import { calculateProcurementImpact } from './impactEngine.js';

const REVIEW_CYCLE_DAYS = 14;

/**
 * Intelligent Procurement Planning Engine.
 *
 * Formula:
 *   Target Stock = (Forecast Daily Demand * (Lead Time + Review Cycle)) + Safety Stock
 *   Recommended Order = Target Stock - Current Stock - Incoming Shipments - Inbound Transfers
 */
export function runProcurementEngine(
  dataset: SupplyChainDataset,
  forecasts: StockoutForecast[],
  redistributions: RedistributionRecommendation[]
): ProcurementRecommendation[] {
  const facilityMap = new Map<string, Facility>(dataset.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map<string, Medicine>(dataset.medicines.map((m) => [m.id, m]));
  const supplierMap = new Map<string, Supplier>(dataset.suppliers.map((s) => [s.id, s]));

  const inboundTransfersByPair = new Map<string, number>();
  for (const transfer of redistributions) {
    const key = `${transfer.destinationFacilityId}::${transfer.medicineId}`;
    inboundTransfersByPair.set(
      key,
      (inboundTransfersByPair.get(key) ?? 0) + transfer.recommendedQuantity
    );
  }

  const recommendations: ProcurementRecommendation[] = [];
  let procCounter = 1;

  for (const forecast of forecasts) {
    if (forecast.forecastDailyDemand <= 0.01) continue;

    const facility = facilityMap.get(forecast.facilityId);
    const medicine = medicineMap.get(forecast.medicineId);
    if (!facility || !medicine) continue;

    const key = `${forecast.facilityId}::${forecast.medicineId}`;
    const inboundTransferQuantity = inboundTransfersByPair.get(key) ?? 0;

    const effectiveInventory =
      forecast.currentStock + forecast.incomingQuantity + inboundTransferQuantity;

    // Trigger procurement if effective inventory falls below reorder point OR risk is elevated
    const needsOrder =
      effectiveInventory <= forecast.reorderPoint ||
      forecast.risk.category === 'CRITICAL' ||
      forecast.risk.category === 'HIGH';

    if (!needsOrder) continue;

    const targetRequirement =
      forecast.forecastDailyDemand * (forecast.supplierLeadTimeDays + REVIEW_CYCLE_DAYS) +
      forecast.safetyStock;

    const recommendedQuantity = Math.max(0, Math.ceil(targetRequirement - effectiveInventory));
    if (recommendedQuantity <= 0) continue;

    const effectiveCoverageAfterTransfer =
      forecast.forecastDailyDemand > 0
        ? roundTo(
            (forecast.currentStock + inboundTransferQuantity) / forecast.forecastDailyDemand,
            1
          )
        : null;

    const replenishmentGapDetected =
      effectiveCoverageAfterTransfer !== null &&
      effectiveCoverageAfterTransfer < forecast.supplierLeadTimeDays;

    let suggestedOrderTiming: ProcurementTiming = 'SCHEDULED';
    let priority: RiskLevel = forecast.risk.category;

    if (
      replenishmentGapDetected &&
      (forecast.risk.category === 'CRITICAL' ||
        forecast.currentStock === 0 ||
        (effectiveCoverageAfterTransfer !== null &&
          effectiveCoverageAfterTransfer <= forecast.supplierLeadTimeDays * 0.5))
    ) {
      suggestedOrderTiming = 'IMMEDIATE_EMERGENCY';
      priority = 'CRITICAL';
    } else if (
      replenishmentGapDetected ||
      effectiveInventory <= forecast.reorderPoint ||
      forecast.risk.category === 'HIGH'
    ) {
      suggestedOrderTiming = 'ORDER_NOW';
      if (priority === 'LOW') priority = 'MODERATE';
    }

    const supplier = forecast.supplierId ? supplierMap.get(forecast.supplierId) : undefined;
    const estimatedCostInr = roundTo(recommendedQuantity * medicine.unitCostInr, 0);

    const reasoningParts: string[] = [
      `Projected demand during ${forecast.supplierLeadTimeDays}d lead time + ${REVIEW_CYCLE_DAYS}d review cycle plus safety stock (${forecast.safetyStock} ${medicine.unit}) requires ${Math.ceil(targetRequirement)} ${medicine.unit}; effective available stock is ${effectiveInventory} ${medicine.unit}.`,
    ];
    if (replenishmentGapDetected) {
      reasoningParts.push(
        `REPLENISHMENT GAP DETECTED: Coverage (${effectiveCoverageAfterTransfer}d) is shorter than supplier lead time (${forecast.supplierLeadTimeDays}d).`
      );
    }
    if (inboundTransferQuantity > 0) {
      reasoningParts.push(
        `Adjusted downward by ${inboundTransferQuantity} ${medicine.unit} from recommended inter-facility redistribution.`
      );
    }

    const expectedImpact = calculateProcurementImpact({
      forecast,
      orderQuantity: recommendedQuantity,
      inboundTransferQuantity,
      unitCostInr: medicine.unitCostInr,
      medicineCriticality: medicine.criticality,
      facilityCriticality: facility.criticality,
      supplierReliability: supplier?.reliability ?? 0.85,
    });

    recommendations.push({
      id: `proc-rec-${String(procCounter).padStart(3, '0')}`,
      medicineId: forecast.medicineId,
      medicineName: forecast.medicineName,
      unit: medicine.unit,
      facilityId: forecast.facilityId,
      facilityName: forecast.facilityName,
      currentStock: forecast.currentStock,
      incomingQuantity: forecast.incomingQuantity,
      inboundTransferQuantity,
      forecastDailyDemand: forecast.forecastDailyDemand,
      safetyStock: forecast.safetyStock,
      reorderPoint: forecast.reorderPoint,
      recommendedQuantity,
      priority,
      suggestedOrderTiming,
      replenishmentGapDetected,
      leadTimeDays: forecast.supplierLeadTimeDays,
      coverageDays: forecast.daysToStockout,
      supplierId: forecast.supplierId,
      supplierName: forecast.supplierName,
      estimatedCostInr,
      reasoning: reasoningParts.join(' '),
      expectedImpact,
    });
    procCounter += 1;
  }

  const priorityRank: Record<RiskLevel, number> = {
    CRITICAL: 4,
    HIGH: 3,
    MODERATE: 2,
    LOW: 1,
  };

  return recommendations.sort(
    (a, b) =>
      priorityRank[b.priority] - priorityRank[a.priority] ||
      b.recommendedQuantity - a.recommendedQuantity
  );
}
