import type {
  ConsumptionRecord,
  DataConfidence,
  DemandTrend,
  Facility,
  IncomingShipment,
  InventoryBatch,
  Medicine,
  StockoutForecast,
  Supplier,
  SupplyChainDataset,
} from '../types/domain.js';
import { diffDaysUtc } from '../utils/dateUtils.js';
import { clamp, mean, roundTo, sanitizeNonNegative, standardDeviation } from '../utils/mathUtils.js';
import { detectDemandAnomaly } from './anomalyEngine.js';
import { assessStockoutRisk } from './riskEngine.js';

const MAX_BOUNDED_COVERAGE_DAYS = 365;

function selectBestSupplierForMedicine(
  suppliers: Supplier[],
  medicineId: string
): Supplier | null {
  const candidates = suppliers.filter((s) => s.medicineIds.includes(medicineId));
  if (candidates.length === 0) {
    return null;
  }
  return [...candidates].sort((a, b) => {
    // Prefer faster lead time adjusted by reliability
    const scoreA = a.leadTimeDays / Math.max(0.5, a.reliability);
    const scoreB = b.leadTimeDays / Math.max(0.5, b.reliability);
    return scoreA - scoreB;
  })[0] ?? null;
}

function computeConfidence(
  records: ConsumptionRecord[],
  referenceDate: string,
  coefficientOfVariation: number
): DataConfidence {
  if (records.length === 0) {
    return {
      level: 'LOW',
      score: 15,
      historyDaysCount: 0,
      missingDaysCount: 90,
      reasons: ['No historical consumption records available for this facility-medicine pair.'],
    };
  }

  const validDates = new Set<string>();
  let minOffset = 0;
  for (const r of records) {
    const diff = diffDaysUtc(referenceDate, r.date);
    if (diff !== null && diff >= 0 && diff < 90) {
      validDates.add(r.date);
      if (diff > minOffset) {
        minOffset = diff;
      }
    }
  }

  const historyDaysCount = validDates.size;
  const expectedWindow = Math.max(1, Math.min(90, minOffset + 1));
  const missingDaysCount = Math.max(0, expectedWindow - historyDaysCount);
  const missingRatio = missingDaysCount / expectedWindow;

  const reasons: string[] = [];
  let score = 100;

  if (historyDaysCount < 7) {
    score -= 60;
    reasons.push(`Only ${historyDaysCount} days of consumption history (< 7 days minimum for high reliability).`);
  } else if (historyDaysCount < 30) {
    score -= 30;
    reasons.push(`${historyDaysCount} days of history available (30+ days recommended).`);
  } else if (historyDaysCount < 60) {
    score -= 10;
    reasons.push(`${historyDaysCount} days of history available (90 days optimal).`);
  }

  if (missingRatio > 0.25) {
    score -= 25;
    reasons.push(`${missingDaysCount} missing days inside active history window.`);
  } else if (missingRatio > 0.1) {
    score -= 10;
    reasons.push(`${missingDaysCount} minor reporting gaps detected.`);
  }

  if (coefficientOfVariation > 0.5) {
    score -= 15;
    reasons.push(`High demand volatility (CV = ${roundTo(coefficientOfVariation, 2)}).`);
  }

  score = clamp(Math.round(score), 10, 100);
  const level = score >= 75 && historyDaysCount >= 60 ? 'HIGH' : score >= 45 && historyDaysCount >= 14 ? 'MEDIUM' : 'LOW';

  if (reasons.length === 0) {
    reasons.push(`${historyDaysCount} days of consistent historical consumption available.`);
  }

  return {
    level,
    score,
    historyDaysCount,
    missingDaysCount,
    reasons,
  };
}

export function runStockoutEngine(dataset: SupplyChainDataset): StockoutForecast[] {
  const facilityMap = new Map<string, Facility>(dataset.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map<string, Medicine>(dataset.medicines.map((m) => [m.id, m]));

  // Group batches, consumption, and incoming shipments by (facilityId::medicineId)
  const pairKeys = new Set<string>();
  const batchesByPair = new Map<string, InventoryBatch[]>();
  const consumptionByPair = new Map<string, ConsumptionRecord[]>();
  const incomingByPair = new Map<string, IncomingShipment[]>();

  const makeKey = (facId: string, medId: string) => `${facId}::${medId}`;

  for (const batch of dataset.batches) {
    if (!facilityMap.has(batch.facilityId) || !medicineMap.has(batch.medicineId)) continue;
    const key = makeKey(batch.facilityId, batch.medicineId);
    pairKeys.add(key);
    const list = batchesByPair.get(key) ?? [];
    list.push(batch);
    batchesByPair.set(key, list);
  }

  for (const record of dataset.consumption) {
    if (!facilityMap.has(record.facilityId) || !medicineMap.has(record.medicineId)) continue;
    const key = makeKey(record.facilityId, record.medicineId);
    pairKeys.add(key);
    const list = consumptionByPair.get(key) ?? [];
    list.push(record);
    consumptionByPair.set(key, list);
  }

  for (const inc of dataset.incomingShipments) {
    if (!facilityMap.has(inc.facilityId) || !medicineMap.has(inc.medicineId)) continue;
    const key = makeKey(inc.facilityId, inc.medicineId);
    pairKeys.add(key);
    const list = incomingByPair.get(key) ?? [];
    list.push(inc);
    incomingByPair.set(key, list);
  }

  const forecasts: StockoutForecast[] = [];

  for (const key of pairKeys) {
    const [facilityId, medicineId] = key.split('::');
    if (!facilityId || !medicineId) continue;
    const facility = facilityMap.get(facilityId);
    const medicine = medicineMap.get(medicineId);
    if (!facility || !medicine) continue;

    // 1. Usable vs expired stock
    const batches = batchesByPair.get(key) ?? [];
    let currentStock = 0;
    let expiredStockExcluded = 0;
    for (const batch of batches) {
      const qty = sanitizeNonNegative(batch.quantity);
      const dte = diffDaysUtc(batch.expiryDate, dataset.referenceDate);
      if (dte !== null && dte < 0) {
        expiredStockExcluded += qty;
      } else {
        currentStock += qty;
      }
    }

    // 2. Incoming quantity
    const incomingList = incomingByPair.get(key) ?? [];
    const incomingQuantity = incomingList.reduce(
      (sum, item) => sum + sanitizeNonNegative(item.quantity),
      0
    );

    // 3. Chronological consumption analysis over 90-day window
    const records = consumptionByPair.get(key) ?? [];
    const dailyTotals = new Map<number, number>(); // daysAgo -> qty
    for (const r of records) {
      const daysAgo = diffDaysUtc(dataset.referenceDate, r.date);
      if (daysAgo !== null && daysAgo >= 0 && daysAgo < 90) {
        dailyTotals.set(daysAgo, (dailyTotals.get(daysAgo) ?? 0) + sanitizeNonNegative(r.quantityUsed));
      }
    }

    const sortedDaysAgo = [...dailyTotals.keys()].sort((a, b) => b - a); // oldest -> newest
    const series90: number[] = sortedDaysAgo.map((d) => dailyTotals.get(d) ?? 0);

    const last7Values: number[] = [];
    const last30Values: number[] = [];
    const last90Values: number[] = [];
    for (const [daysAgo, qty] of dailyTotals.entries()) {
      if (daysAgo < 7) last7Values.push(qty);
      if (daysAgo < 30) last30Values.push(qty);
      last90Values.push(qty);
    }

    const avg7Day = roundTo(mean(last7Values), 2);
    const avg30Day = roundTo(mean(last30Values.length > 0 ? last30Values : last90Values), 2);
    const avg90Day = roundTo(mean(last90Values), 2);

    const baselineSeries = last30Values.length >= 7 ? last30Values : series90;
    const demandVolatility = roundTo(standardDeviation(baselineSeries), 2);
    const baselineMean = mean(baselineSeries);
    const coefficientOfVariation =
      baselineMean > 0 ? roundTo(demandVolatility / baselineMean, 2) : 0;

    // Trend detection (7d vs 30d)
    let demandTrend: DemandTrend = 'stable';
    let demandTrendPercent = 0;
    if (avg30Day > 0 && last7Values.length >= 3) {
      demandTrendPercent = roundTo(((avg7Day - avg30Day) / avg30Day) * 100, 1);
      if (demandTrendPercent >= 12) demandTrend = 'increasing';
      else if (demandTrendPercent <= -12) demandTrend = 'decreasing';
    }

    // Anomaly detection
    const anomaly = detectDemandAnomaly(series90);

    // Weighted forecast daily consumption
    let forecastDailyDemand = 0;
    if (series90.length > 0) {
      const baseForecast =
        last7Values.length > 0 && last30Values.length > 0
          ? 0.5 * avg7Day + 0.35 * avg30Day + 0.15 * avg90Day
          : avg90Day;

      if (anomaly.detected && anomaly.type === 'spike') {
        forecastDailyDemand = roundTo(0.55 * baseForecast + 0.45 * anomaly.observedValue, 2);
      } else {
        forecastDailyDemand = roundTo(baseForecast, 2);
      }
    }

    // Supplier lead time & reliability
    const supplier = selectBestSupplierForMedicine(dataset.suppliers, medicineId);
    const supplierLeadTimeDays = supplier?.leadTimeDays ?? 10; // conservative default if unmapped
    const supplierReliability = supplier?.reliability ?? 0.85;

    // Safety stock: Z * sigma_d * sqrt(leadTime), with minimum buffer for sparse history
    const zScore = medicine.criticality === 'standard' ? 1.28 : 1.65;
    const statisticalSafety = zScore * demandVolatility * Math.sqrt(Math.max(1, supplierLeadTimeDays));
    const minimumFloorSafety =
      forecastDailyDemand > 0
        ? 0.25 * forecastDailyDemand * Math.sqrt(Math.max(1, supplierLeadTimeDays))
        : 0;
    const safetyStock = Math.round(Math.max(statisticalSafety, minimumFloorSafety));

    const reorderPoint = Math.round(forecastDailyDemand * supplierLeadTimeDays + safetyStock);

    // Coverage calculation without Infinity or NaN
    let daysToStockout: number | null = null;
    let effectiveCoverageDays = MAX_BOUNDED_COVERAGE_DAYS;

    if (currentStock <= 0) {
      daysToStockout = 0;
      effectiveCoverageDays = 0;
    } else if (forecastDailyDemand > 0.01) {
      daysToStockout = roundTo(currentStock / forecastDailyDemand, 1);
      effectiveCoverageDays = clamp(daysToStockout, 0, MAX_BOUNDED_COVERAGE_DAYS);
    } else {
      // Zero consumption with positive stock: represent honestly as null (no active burn)
      daysToStockout = null;
      effectiveCoverageDays = MAX_BOUNDED_COVERAGE_DAYS;
    }

    const leadTimeGapDays =
      forecastDailyDemand > 0.01
        ? roundTo(Math.max(0, supplierLeadTimeDays - effectiveCoverageDays), 1)
        : 0;
    const hasLeadTimeGap = forecastDailyDemand > 0.01 && effectiveCoverageDays < supplierLeadTimeDays;

    const confidence = computeConfidence(records, dataset.referenceDate, coefficientOfVariation);

    const risk = assessStockoutRisk({
      currentStock,
      forecastDailyDemand,
      effectiveCoverageDays,
      safetyStock,
      supplierLeadTimeDays,
      incomingQuantity,
      demandTrend,
      demandTrendPercent,
      coefficientOfVariation,
      supplierReliability,
      medicineCriticality: medicine.criticality,
      facilityCriticality: facility.criticality,
      anomaly,
    });

    forecasts.push({
      facilityId,
      facilityName: facility.name,
      medicineId,
      medicineName: medicine.name,
      medicineCategory: medicine.category,
      unit: medicine.unit,
      currentStock,
      expiredStockExcluded,
      incomingQuantity,
      avg7Day,
      avg30Day,
      avg90Day,
      demandTrend,
      demandTrendPercent,
      demandVolatility,
      coefficientOfVariation,
      forecastDailyDemand,
      daysToStockout,
      effectiveCoverageDays,
      safetyStock,
      reorderPoint,
      supplierId: supplier?.id ?? null,
      supplierName: supplier?.name ?? 'Unassigned Supplier',
      supplierLeadTimeDays,
      leadTimeGapDays,
      hasLeadTimeGap,
      anomaly,
      confidence,
      risk,
    });
  }

  return forecasts.sort((a, b) => b.risk.score - a.risk.score);
}
