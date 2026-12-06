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

/**
 * Smart Redistribution Engine & Multi-Facility Optimizer.
 *
 * Rules strictly enforced:
 * 1. Never transfer expired inventory or batches expiring before arrival + 2-day buffer.
 * 2. Never violate source facility safety stock (+ 3-day local demand buffer).
 * 3. Never recommend a transfer whose transport time misses an imminent stockout window
 *    (unless destination is already stocked out and transfer beats supplier lead time).
 * 4. Allocate in FEFO order so near-expiry surplus is rescued first.
 */
export function runRedistributionEngine(
  dataset: SupplyChainDataset,
  forecasts: StockoutForecast[],
  expiryRisks: ExpiryRiskItem[]
): RedistributionRecommendation[] {
  const facilityMap = new Map<string, Facility>(dataset.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map<string, Medicine>(dataset.medicines.map((m) => [m.id, m]));
  const supplierMap = new Map<string, Supplier>(dataset.suppliers.map((s) => [s.id, s]));

  // Map expiry batches by facility::medicine in FEFO order
  const expiryByPair = new Map<string, ExpiryRiskItem[]>();
  for (const item of expiryRisks) {
    if (item.hasInvalidDate || item.daysToExpiry < 0 || item.quantity <= 0) continue;
    const key = `${item.facilityId}::${item.medicineId}`;
    const list = expiryByPair.get(key) ?? [];
    list.push(item);
    expiryByPair.set(key, list);
  }
  for (const list of expiryByPair.values()) {
    list.sort((a, b) => a.daysToExpiry - b.daysToExpiry);
  }

  // Build mutable source surplus pools per medicineId
  const sourcePoolsByMedicine = new Map<string, SourceFacilityPool[]>();

  for (const forecast of forecasts) {
    const facility = facilityMap.get(forecast.facilityId);
    if (!facility) continue;

    // Local protected reserve = max(safetyStock, 3 days demand) + leadTime safety cushion if high risk
    const localReserve = Math.ceil(
      Math.max(forecast.safetyStock, forecast.forecastDailyDemand * 3) +
        forecast.forecastDailyDemand * Math.min(4, forecast.supplierLeadTimeDays * 0.4)
    );
    const surplus = Math.floor(forecast.currentStock - localReserve);

    if (surplus <= 0) continue;

    const key = `${forecast.facilityId}::${forecast.medicineId}`;
    const fefoBatches = (expiryByPair.get(key) ?? []).map((b) => ({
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

  // Identify destinations needing redistribution, ordered by urgency (highest risk first)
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
    if (!destFacility || !medicine) continue;

    // Target stock to bridge replenishment gap safely
    const desiredBridgeStock = Math.ceil(
      dest.forecastDailyDemand * Math.min(dest.supplierLeadTimeDays + 4, 14) + dest.safetyStock
    );
    let remainingShortage = Math.max(
      0,
      desiredBridgeStock - dest.currentStock - dest.incomingQuantity
    );
    if (remainingShortage <= 0) continue;

    const candidatePools = sourcePoolsByMedicine.get(dest.medicineId) ?? [];
    if (candidatePools.length === 0) continue;

    // Evaluate all candidate sources for this destination and pick highest-scoring sources greedily
    while (remainingShortage > 0) {
      let bestCandidate: {
        pool: SourceFacilityPool;
        score: number;
        transportDays: number;
        feasibleQty: number;
        usableBatches: SourceBatchPool[];
        expiryRescueUnits: number;
      } | null = null;

      for (const pool of candidatePools) {
        if (pool.facility.id === dest.facilityId) continue;
        if (pool.transferableSurplus <= 0) continue;

        const transportDays = calculateTransportDays(
          pool.facility.latitude,
          pool.facility.longitude,
          destFacility.latitude,
          destFacility.longitude
        );

        // Rule: Transport must be faster than supplier lead time
        if (transportDays >= dest.supplierLeadTimeDays) continue;

        // Rule: Cannot arrive after stockout when stock > 0 and timing is critical
        if (
          dest.daysToStockout !== null &&
          dest.daysToStockout > 0 &&
          transportDays > dest.daysToStockout
        ) {
          continue;
        }

        // Only batches with enough remaining shelf life after transit (+2 day clinical buffer)
        const usableBatches = pool.batches.filter(
          (b) => b.remainingQty > 0 && b.daysToExpiry > transportDays + 2
        );
        const batchQtySum = usableBatches.reduce((sum, b) => sum + b.remainingQty, 0);
        const feasibleQty = Math.min(remainingShortage, pool.transferableSurplus, batchQtySum);
        if (feasibleQty <= 0) continue;

        const expiryRescueUnits = usableBatches.reduce(
          (sum, b) => sum + Math.min(b.remainingQty, b.potentialWastageQty),
          0
        );

        // Multi-factor deterministic matching score (0-100)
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
        const expiryRescueScore = expiryRescueUnits > 0 ? clamp(Math.round((expiryRescueUnits / feasibleQty) * 15), 5, 15) : 0;

        const totalScore = clamp(
          urgencyScore + coverageRatioScore + surplusMarginScore + speedLeadAdvantage + expiryRescueScore,
          0,
          100
        );

        if (!bestCandidate || totalScore > bestCandidate.score) {
          bestCandidate = {
            pool,
            score: totalScore,
            transportDays,
            feasibleQty,
            usableBatches,
            expiryRescueUnits,
          };
        }
      }

      if (!bestCandidate) break;

      // Allocate FEFO batches from the selected source
      let toAllocate = bestCandidate.feasibleQty;
      const fefoBatches: TransferBatchAllocation[] = [];
      let actualExpirySaved = 0;

      for (const batch of bestCandidate.usableBatches) {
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

      const allocatedQty = bestCandidate.feasibleQty - toAllocate;
      if (allocatedQty <= 0) break;

      bestCandidate.pool.transferableSurplus -= allocatedQty;
      remainingShortage -= allocatedQty;

      const supplier = dest.supplierId ? supplierMap.get(dest.supplierId) : undefined;
      const impact = calculateRedistributionImpact({
        destinationForecast: dest,
        transferQuantity: allocatedQty,
        unitsSavedFromExpiry: actualExpirySaved,
        unitCostInr: medicine.unitCostInr,
        medicineCriticality: medicine.criticality,
        facilityCriticality: destFacility.criticality,
        supplierReliability: supplier?.reliability ?? 0.85,
      });

      const reasons: string[] = [
        `${dest.facilityName} has ${dest.daysToStockout !== null ? `${dest.daysToStockout} days` : 'critical'} stock coverage vs ${dest.supplierLeadTimeDays}-day supplier lead time.`,
        `${bestCandidate.pool.facility.name} holds ${bestCandidate.pool.forecast.currentStock} ${medicine.unit} (safety reserve ${bestCandidate.pool.forecast.safetyStock}); transfer preserves source safety stock.`,
        `Transit takes ${bestCandidate.transportDays} day(s), arriving before supplier replenishment.`,
      ];
      if (actualExpirySaved > 0) {
        reasons.push(
          `FEFO priority rescues ${actualExpirySaved} near-expiry ${medicine.unit} that would otherwise risk wastage.`
        );
      }

      recommendations.push({
        id: `trf-rec-${String(recCounter).padStart(3, '0')}`,
        sourceFacilityId: bestCandidate.pool.facility.id,
        sourceFacilityName: bestCandidate.pool.facility.name,
        destinationFacilityId: dest.facilityId,
        destinationFacilityName: dest.facilityName,
        medicineId: dest.medicineId,
        medicineName: dest.medicineName,
        unit: medicine.unit,
        sourceAvailableQuantity: bestCandidate.pool.forecast.currentStock,
        sourceSafetyStock: bestCandidate.pool.forecast.safetyStock,
        sourceSurplusQuantity: bestCandidate.pool.transferableSurplus + allocatedQty,
        destinationCurrentStock: dest.currentStock,
        destinationDaysToStockout: dest.daysToStockout,
        destinationShortageQuantity: remainingShortage + allocatedQty,
        recommendedQuantity: allocatedQty,
        transportDays: bestCandidate.transportDays,
        destinationSupplierLeadTimeDays: dest.supplierLeadTimeDays,
        priority: dest.risk.category,
        score: bestCandidate.score,
        fefoBatches,
        reasons,
        expectedImpact: impact,
      });
      recCounter += 1;
    }
  }

  return recommendations.sort((a, b) => b.score - a.score);
}
