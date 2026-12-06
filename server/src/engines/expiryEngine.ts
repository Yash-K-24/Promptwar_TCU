import type {
  ExpiryRiskItem,
  ExpiryStatus,
  Facility,
  InventoryBatch,
  Medicine,
  StockoutForecast,
  SupplyChainDataset,
} from '../types/domain.js';
import { diffDaysUtc } from '../utils/dateUtils.js';
import { clamp, roundTo, sanitizeNonNegative } from '../utils/mathUtils.js';

function classifyExpiryStatus(
  daysToExpiry: number | null,
  potentialWastageQty: number,
  quantity: number
): ExpiryStatus {
  if (quantity <= 0) {
    return 'SAFE';
  }
  if (daysToExpiry === null) {
    return 'CRITICAL_EXPIRY';
  }
  if (daysToExpiry < 0) {
    return 'EXPIRED';
  }
  if (daysToExpiry <= 15 || (potentialWastageQty > 0 && daysToExpiry <= 20)) {
    return 'CRITICAL_EXPIRY';
  }
  if (daysToExpiry <= 30 || (potentialWastageQty > 0 && daysToExpiry <= 45)) {
    return 'HIGH_EXPIRY_RISK';
  }
  if (daysToExpiry <= 60 || potentialWastageQty > 0) {
    return 'MODERATE_EXPIRY_RISK';
  }
  return 'SAFE';
}

/**
 * FEFO (First Expire, First Out) Expiry Intelligence Engine.
 * Evaluates batches in ascending expiry order per facility+medicine so earlier-expiring
 * batches absorb local daily consumption first before later batches are drawn down.
 */
export function runExpiryEngine(
  dataset: SupplyChainDataset,
  forecasts: StockoutForecast[]
): ExpiryRiskItem[] {
  const facilityMap = new Map<string, Facility>(dataset.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map<string, Medicine>(dataset.medicines.map((m) => [m.id, m]));
  const demandMap = new Map<string, number>(
    forecasts.map((f) => [`${f.facilityId}::${f.medicineId}`, f.forecastDailyDemand])
  );

  // Group batches per facility + medicine for FEFO simulation
  const grouped = new Map<string, InventoryBatch[]>();
  for (const batch of dataset.batches) {
    if (!facilityMap.has(batch.facilityId) || !medicineMap.has(batch.medicineId)) continue;
    const key = `${batch.facilityId}::${batch.medicineId}`;
    const list = grouped.get(key) ?? [];
    list.push(batch);
    grouped.set(key, list);
  }

  const results: ExpiryRiskItem[] = [];

  for (const [key, batches] of grouped.entries()) {
    const dailyDemand = demandMap.get(key) ?? 0;

    // Sort by expiryDate ascending (FEFO); invalid dates sort first for inspection
    const sorted = [...batches].sort((a, b) => {
      const da = diffDaysUtc(a.expiryDate, dataset.referenceDate);
      const db = diffDaysUtc(b.expiryDate, dataset.referenceDate);
      if (da === null && db === null) return 0;
      if (da === null) return -1;
      if (db === null) return 1;
      return da - db;
    });

    // Track cumulative days elapsed consuming prior FEFO non-expired batches
    let elapsedDemandDays = 0;
    let fefoCounter = 0;

    for (const batch of sorted) {
      const facility = facilityMap.get(batch.facilityId);
      const medicine = medicineMap.get(batch.medicineId);
      if (!facility || !medicine) continue;

      const qty = sanitizeNonNegative(batch.quantity);
      const rawDaysToExpiry = diffDaysUtc(batch.expiryDate, dataset.referenceDate);
      const hasInvalidDate = rawDaysToExpiry === null;
      const daysToExpiry = rawDaysToExpiry ?? 0;

      let fefoRank = 0;
      let expectedConsumptionBeforeExpiry = 0;
      let expectedRemainingAtExpiry = qty;
      let potentialWastageQuantity = 0;

      if (hasInvalidDate) {
        fefoRank = 0;
        expectedConsumptionBeforeExpiry = 0;
        expectedRemainingAtExpiry = qty;
        potentialWastageQuantity = qty;
      } else if (daysToExpiry < 0) {
        // Already expired: cannot be consumed safely
        fefoRank = 0;
        expectedConsumptionBeforeExpiry = 0;
        expectedRemainingAtExpiry = qty;
        potentialWastageQuantity = qty;
      } else if (qty > 0) {
        fefoCounter += 1;
        fefoRank = fefoCounter;

        const remainingWindowDays = Math.max(0, daysToExpiry - elapsedDemandDays);
        if (dailyDemand > 0) {
          const maxConsumable = remainingWindowDays * dailyDemand;
          expectedConsumptionBeforeExpiry = roundTo(Math.min(qty, maxConsumable), 1);
          const daysUsedForBatch = expectedConsumptionBeforeExpiry / dailyDemand;
          elapsedDemandDays += daysUsedForBatch;
        } else {
          expectedConsumptionBeforeExpiry = 0;
        }

        expectedRemainingAtExpiry = roundTo(Math.max(0, qty - expectedConsumptionBeforeExpiry), 1);
        potentialWastageQuantity =
          daysToExpiry <= 90 || dailyDemand === 0
            ? Math.round(expectedRemainingAtExpiry)
            : Math.round(expectedRemainingAtExpiry);
      } else {
        expectedRemainingAtExpiry = 0;
        potentialWastageQuantity = 0;
      }

      const potentialWastageValueInr = roundTo(potentialWastageQuantity * medicine.unitCostInr, 0);
      const expiryStatus = classifyExpiryStatus(
        hasInvalidDate ? null : daysToExpiry,
        potentialWastageQuantity,
        qty
      );

      let wastageRiskScore = 0;
      if (qty > 0) {
        if (hasInvalidDate || daysToExpiry < 0) {
          wastageRiskScore = 100;
        } else {
          const timeUrgency = clamp(Math.round(((60 - Math.min(60, daysToExpiry)) / 60) * 55), 0, 55);
          const wasteRatio = qty > 0 ? potentialWastageQuantity / qty : 0;
          const wasteSeverity = clamp(Math.round(wasteRatio * 45), 0, 45);
          wastageRiskScore = clamp(timeUrgency + wasteSeverity, 0, 100);
        }
      }

      let recommendation = 'Dispense per standard FEFO schedule.';
      if (hasInvalidDate) {
        recommendation = 'Quarantine batch and verify missing/malformed expiry date immediately.';
      } else if (expiryStatus === 'EXPIRED') {
        recommendation = `Quarantine and dispose of ${qty} expired ${medicine.unit} immediately; excluded from usable stock.`;
      } else if (potentialWastageQuantity > 0 && daysToExpiry <= 45) {
        recommendation = `Prioritize FEFO dispensing and redistribute up to ${potentialWastageQuantity} surplus ${medicine.unit} before expiry in ${daysToExpiry} days.`;
      } else if (expiryStatus === 'CRITICAL_EXPIRY' || expiryStatus === 'HIGH_EXPIRY_RISK') {
        recommendation = `Batch expires in ${daysToExpiry} days; prioritize consumption (FEFO Rank #${fefoRank}).`;
      }

      results.push({
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        facilityId: facility.id,
        facilityName: facility.name,
        medicineId: medicine.id,
        medicineName: medicine.name,
        medicineCategory: medicine.category,
        unit: medicine.unit,
        quantity: qty,
        expiryDate: batch.expiryDate,
        daysToExpiry: hasInvalidDate ? -999 : daysToExpiry,
        fefoRank,
        dailyDemand: roundTo(dailyDemand, 2),
        expectedConsumptionBeforeExpiry,
        expectedRemainingAtExpiry,
        potentialWastageQuantity,
        potentialWastageValueInr,
        wastageRiskScore,
        expiryStatus,
        hasInvalidDate,
        recommendation,
      });
    }
  }

  return results.sort((a, b) => b.wastageRiskScore - a.wastageRiskScore);
}
