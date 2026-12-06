import type {
  ExpiryRiskItem,
  Facility,
  Medicine,
  RedistributionRecommendation,
  StockoutForecast,
  Supplier,
  SupplyChainDataset,
  TransferBatchAllocation,
} from '../types/domain.js';
import { calculateTransportDays, clamp } from '../utils/mathUtils.js';
import { calculateRedistributionImpact } from './impactEngine.js';

interface SourceBatchPool {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  daysToExpiry: number;
  remainingQty: number;
  potentialWastageQty: number;
}

interface SourceFacilityPool {
  facility: Facility;
  forecast: StockoutForecast;
  /** Maximum quantity that can be transferred without violating safety stock or local 3-day buffer */
  transferableSurplus: number;
  batches: SourceBatchPool[];
}

interface ScoredCandidate {
  pool: SourceFacilityPool;
  score: number;
  transportDays: number;
  feasibleQty: number;
  usableBatches: SourceBatchPool[];
}

function groupUsableFefoBatches(expiryRisks: ExpiryRiskItem[]): Map<string, ExpiryRiskItem[]> {
  const byPair = new Map<string, ExpiryRiskItem[]>();
  for (const item of expiryRisks) {
    if (item.hasInvalidDate || item.daysToExpiry < 0 || item.quantity <= 0) continue;
    const key = `${item.facilityId}::${item.medicineId}`;
    const list = byPair.get(key) ?? [];
    list.push(item);
    byPair.set(key, list);
  }
  for (const list of byPair.values()) {
    list.sort((a, b) => a.daysToExpiry - b.daysToExpiry);
  }
  return byPair;
}

/**
 * Identifies facilities holding transferable surplus strictly above local safety stock,
 * 3-day operational buffer, and lead-time cushion.
 */
export function identifySurplusInventory(
  forecasts: StockoutForecast[],
  facilityMap: Map<string, Facility>,
  expiryByPair: Map<string, ExpiryRiskItem[]>
): Map<string, SourceFacilityPool[]> {
  const sourcePoolsByMedicine = new Map<string, SourceFacilityPool[]>();

  for (const forecast of forecasts) {
    const facility = facilityMap.get(forecast.facilityId);
    if (!facility) continue;

    const localReserve = Math.ceil(
      Math.max(forecast.safetyStock, forecast.forecastDailyDemand * 3) +
        forecast.forecastDailyDemand * Math.min(4, forecast.supplierLeadTimeDays * 0.4)
    );
    const surplus = Math.floor(forecast.currentStock - localReserve);
    if (surplus <= 0) continue;

    const key = `${forecast.facilityId}::${forecast.medicineId}`;
    const fefoBatches: SourceBatchPool[] = (expiryByPair.get(key) ?? []).map((b) => ({
      batchId: b.batchId,
      batchNumber: b.batchNumber,
      expiryDate: b.expiryDate,
      daysToExpiry: b.daysToExpiry,
      remainingQty: b.quantity,
      potentialWastageQty: b.potentialWastageQuantity,
    }));
    if (fefoBatches.length === 0) continue;

    const pools = sourcePoolsByMedicine.get(forecast.medicineId) ?? [];
    pools.push({
      facility,
      forecast,
      transferableSurplus: surplus,
      batches: fefoBatches,
    });
    sourcePoolsByMedicine.set(forecast.medicineId, pools);
  }

  return sourcePoolsByMedicine;
}

function scoreRedistributionCandidate(params: {
  pool: SourceFacilityPool;
  dest: StockoutForecast;
  destFacility: Facility;
  remainingShortage: number;
}): ScoredCandidate | null {
  const { pool, dest, destFacility, remainingShortage } = params;
  if (pool.facility.id === dest.facilityId || pool.transferableSurplus <= 0) {
    return null;
  }

  const transportDays = calculateTransportDays(
    pool.facility.latitude,
    pool.facility.longitude,
    destFacility.latitude,
    destFacility.longitude
  );

  // Transport must beat supplier lead time and arrive before imminent stockout
  if (transportDays >= dest.supplierLeadTimeDays) return null;
  if (
    dest.daysToStockout !== null &&
    dest.daysToStockout > 0 &&
    transportDays > dest.daysToStockout
  ) {
    return null;
  }

  // Only allocate batches retaining at least 2 days shelf life after transit
  const usableBatches = pool.batches.filter(
    (b) => b.remainingQty > 0 && b.daysToExpiry > transportDays + 2
  );
  const batchQtySum = usableBatches.reduce((sum, b) => sum + b.remainingQty, 0);
  const feasibleQty = Math.min(remainingShortage, pool.transferableSurplus, batchQtySum);
  if (feasibleQty <= 0) return null;

  const expiryRescueUnits = usableBatches.reduce(
    (sum, b) => sum + Math.min(b.remainingQty, b.potentialWastageQty),
    0
  );

  const urgencyScore = clamp(Math.round((dest.risk.score / 100) * 30), 0, 30);
  const coverageRatioScore = clamp(
    Math.round((feasibleQty / Math.max(1, remainingShortage)) * 20),
    0,
    20
  );
  const surplusMarginScore = clamp(
    Math.round((pool.transferableSurplus / Math.max(1, feasibleQty * 1.5)) * 20),
    0,
    20
  );
  const speedLeadAdvantage = clamp(
    Math.round(
      ((dest.supplierLeadTimeDays - transportDays) / Math.max(1, dest.supplierLeadTimeDays)) * 15
    ),
    0,
    15
  );
  const expiryRescueScore =
    expiryRescueUnits > 0 ? clamp(Math.round((expiryRescueUnits / feasibleQty) * 15), 5, 15) : 0;

  const score = clamp(
    urgencyScore + coverageRatioScore + surplusMarginScore + speedLeadAdvantage + expiryRescueScore,
    0,
    100
  );

  return { pool, score, transportDays, feasibleQty, usableBatches };
}

function findBestRedistributionCandidate(
  candidatePools: SourceFacilityPool[],
  dest: StockoutForecast,
  destFacility: Facility,
  remainingShortage: number
): ScoredCandidate | null {
  let best: ScoredCandidate | null = null;
  for (const pool of candidatePools) {
    const scored = scoreRedistributionCandidate({
      pool,
      dest,
      destFacility,
      remainingShortage,
    });
    if (scored && (!best || scored.score > best.score)) {
      best = scored;
    }
  }
  return best;
}

function allocateFefoTransferBatches(
  usableBatches: SourceBatchPool[],
  requestedQty: number
): {
  allocatedQty: number;
  actualExpirySaved: number;
  fefoBatches: TransferBatchAllocation[];
} {
  let toAllocate = requestedQty;
  let actualExpirySaved = 0;
  const fefoBatches: TransferBatchAllocation[] = [];

  for (const batch of usableBatches) {
    if (toAllocate <= 0) break;
    const take = Math.min(toAllocate, batch.remainingQty);
    if (take <= 0) continue;

    batch.remainingQty -= take;
    const savedFromBatch = Math.min(take, batch.potentialWastageQty);
    batch.potentialWastageQty = Math.max(0, batch.potentialWastageQty - savedFromBatch);
    actualExpirySaved += savedFromBatch;

    fefoBatches.push({
      batchId: batch.batchId,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      daysToExpiry: batch.daysToExpiry,
      quantity: take,
    });
    toAllocate -= take;
  }

  return {
    allocatedQty: requestedQty - toAllocate,
    actualExpirySaved,
    fefoBatches,
  };
}

function buildRedistributionReasons(params: {
  dest: StockoutForecast;
  sourcePool: SourceFacilityPool;
  medicineUnit: string;
  transportDays: number;
  actualExpirySaved: number;
}): string[] {
  const { dest, sourcePool, medicineUnit, transportDays, actualExpirySaved } = params;
  const reasons = [
    `${dest.facilityName} has ${dest.daysToStockout !== null ? `${dest.daysToStockout} days` : 'critical'} stock coverage vs ${dest.supplierLeadTimeDays}-day supplier lead time.`,
    `${sourcePool.facility.name} holds ${sourcePool.forecast.currentStock} ${medicineUnit} (safety reserve ${sourcePool.forecast.safetyStock}); transfer preserves source safety stock.`,
    `Transit takes ${transportDays} day(s), arriving before supplier replenishment.`,
  ];
  if (actualExpirySaved > 0) {
    reasons.push(
      `FEFO priority rescues ${actualExpirySaved} near-expiry ${medicineUnit} that would otherwise risk wastage.`
    );
  }
  return reasons;
}

/**
 * Smart Redistribution Engine & Multi-Facility Optimizer.
 */
export function runRedistributionEngine(
  dataset: SupplyChainDataset,
  forecasts: StockoutForecast[],
  expiryRisks: ExpiryRiskItem[]
): RedistributionRecommendation[] {
  const facilityMap = new Map<string, Facility>(dataset.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map<string, Medicine>(dataset.medicines.map((m) => [m.id, m]));
  const supplierMap = new Map<string, Supplier>(dataset.suppliers.map((s) => [s.id, s]));

  const expiryByPair = groupUsableFefoBatches(expiryRisks);
  const sourcePoolsByMedicine = identifySurplusInventory(forecasts, facilityMap, expiryByPair);

  const destinations = forecasts
    .filter(
      (f) =>
        f.forecastDailyDemand > 0.01 &&
        (f.risk.category === 'CRITICAL' ||
          f.risk.category === 'HIGH' ||
          f.hasLeadTimeGap ||
          f.currentStock < f.safetyStock)
    )
    .sort((a, b) => b.risk.score - a.risk.score);

  const recommendations: RedistributionRecommendation[] = [];
  let recCounter = 1;

  for (const dest of destinations) {
    const destFacility = facilityMap.get(dest.facilityId);
    const medicine = medicineMap.get(dest.medicineId);
    const candidatePools = sourcePoolsByMedicine.get(dest.medicineId) ?? [];
    if (!destFacility || !medicine || candidatePools.length === 0) continue;

    const desiredBridgeStock = Math.ceil(
      dest.forecastDailyDemand * Math.min(dest.supplierLeadTimeDays + 4, 14) + dest.safetyStock
    );
    let remainingShortage = Math.max(
      0,
      desiredBridgeStock - dest.currentStock - dest.incomingQuantity
    );

    while (remainingShortage > 0) {
      const best = findBestRedistributionCandidate(
        candidatePools,
        dest,
        destFacility,
        remainingShortage
      );
      if (!best) break;

      const allocation = allocateFefoTransferBatches(best.usableBatches, best.feasibleQty);
      if (allocation.allocatedQty <= 0) break;

      best.pool.transferableSurplus -= allocation.allocatedQty;
      remainingShortage -= allocation.allocatedQty;

      const supplier = dest.supplierId ? supplierMap.get(dest.supplierId) : undefined;
      const expectedImpact = calculateRedistributionImpact({
        destinationForecast: dest,
        transferQuantity: allocation.allocatedQty,
        unitsSavedFromExpiry: allocation.actualExpirySaved,
        unitCostInr: medicine.unitCostInr,
        medicineCriticality: medicine.criticality,
        facilityCriticality: destFacility.criticality,
        supplierReliability: supplier?.reliability ?? 0.85,
      });

      recommendations.push({
        id: `trf-rec-${String(recCounter).padStart(3, '0')}`,
        sourceFacilityId: best.pool.facility.id,
        sourceFacilityName: best.pool.facility.name,
        destinationFacilityId: dest.facilityId,
        destinationFacilityName: dest.facilityName,
        medicineId: dest.medicineId,
        medicineName: dest.medicineName,
        unit: medicine.unit,
        sourceAvailableQuantity: best.pool.forecast.currentStock,
        sourceSafetyStock: best.pool.forecast.safetyStock,
        sourceSurplusQuantity: best.pool.transferableSurplus + allocation.allocatedQty,
        destinationCurrentStock: dest.currentStock,
        destinationDaysToStockout: dest.daysToStockout,
        destinationShortageQuantity: remainingShortage + allocation.allocatedQty,
        recommendedQuantity: allocation.allocatedQty,
        transportDays: best.transportDays,
        destinationSupplierLeadTimeDays: dest.supplierLeadTimeDays,
        priority: dest.risk.category,
        score: best.score,
        fefoBatches: allocation.fefoBatches,
        reasons: buildRedistributionReasons({
          dest,
          sourcePool: best.pool,
          medicineUnit: medicine.unit,
          transportDays: best.transportDays,
          actualExpirySaved: allocation.actualExpirySaved,
        }),
        expectedImpact,
      });
      recCounter += 1;
    }
  }

  return recommendations.sort((a, b) => b.score - a.score);
}
