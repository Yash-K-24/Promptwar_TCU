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
import {
  clamp,
  mean,
  roundTo,
  sanitizeNonNegative,
  standardDeviation,
} from '../utils/mathUtils.js';
import { detectDemandAnomaly } from './anomalyEngine.js';
import { assessStockoutRisk } from './riskEngine.js';

const MAX_BOUNDED_COVERAGE_DAYS = 365;

interface GroupedPairData {
  pairKeys: Set<string>;
  batchesByPair: Map<string, InventoryBatch[]>;
  consumptionByPair: Map<string, ConsumptionRecord[]>;
  incomingByPair: Map<string, IncomingShipment[]>;
}

interface ConsumptionMetrics {
  avg7Day: number;
  avg30Day: number;
  avg90Day: number;
  demandTrend: DemandTrend;
  demandTrendPercent: number;
  demandVolatility: number;
  coefficientOfVariation: number;
  forecastDailyDemand: number;
  anomaly: ReturnType<typeof detectDemandAnomaly>;
}

function appendToPairMap<T extends { facilityId: string; medicineId: string }>(
  items: T[],
  facilityMap: Map<string, Facility>,
  medicineMap: Map<string, Medicine>,
  pairKeys: Set<string>,
  targetMap: Map<string, T[]>
): void {
  for (const item of items) {
    if (!facilityMap.has(item.facilityId) || !medicineMap.has(item.medicineId)) {
      continue;
    }
    const key = `${item.facilityId}::${item.medicineId}`;
    pairKeys.add(key);
    const list = targetMap.get(key) ?? [];
    list.push(item);
    targetMap.set(key, list);
  }
}

function groupDatasetByFacilityMedicine(
  dataset: SupplyChainDataset,
  facilityMap: Map<string, Facility>,
  medicineMap: Map<string, Medicine>
): GroupedPairData {
  const pairKeys = new Set<string>();
  const batchesByPair = new Map<string, InventoryBatch[]>();
  const consumptionByPair = new Map<string, ConsumptionRecord[]>();
  const incomingByPair = new Map<string, IncomingShipment[]>();

  appendToPairMap(dataset.batches, facilityMap, medicineMap, pairKeys, batchesByPair);
  appendToPairMap(dataset.consumption, facilityMap, medicineMap, pairKeys, consumptionByPair);
  appendToPairMap(dataset.incomingShipments, facilityMap, medicineMap, pairKeys, incomingByPair);

  return { pairKeys, batchesByPair, consumptionByPair, incomingByPair };
}

function summarizeUsableInventory(
  batches: InventoryBatch[],
  incoming: IncomingShipment[],
  referenceDate: string
): { currentStock: number; expiredStockExcluded: number; incomingQuantity: number } {
  let currentStock = 0;
  let expiredStockExcluded = 0;

  for (const batch of batches) {
    const qty = sanitizeNonNegative(batch.quantity);
    const daysToExpiry = diffDaysUtc(batch.expiryDate, referenceDate);
    if (daysToExpiry !== null && daysToExpiry < 0) {
      expiredStockExcluded += qty;
    } else {
      currentStock += qty;
    }
  }

  const incomingQuantity = incoming.reduce(
    (sum, item) => sum + sanitizeNonNegative(item.quantity),
    0
  );

  return { currentStock, expiredStockExcluded, incomingQuantity };
}

function selectBestSupplierForMedicine(suppliers: Supplier[], medicineId: string): Supplier | null {
  const candidates = suppliers.filter((s) => s.medicineIds.includes(medicineId));
  if (candidates.length === 0) {
    return null;
  }
  return (
    [...candidates].sort((a, b) => {
      const scoreA = a.leadTimeDays / Math.max(0.5, a.reliability);
      const scoreB = b.leadTimeDays / Math.max(0.5, b.reliability);
      return scoreA - scoreB;
    })[0] ?? null
  );
}

function analyzeConsumptionHistory(
  records: ConsumptionRecord[],
  referenceDate: string
): ConsumptionMetrics {
  const dailyTotals = new Map<number, number>();
  for (const r of records) {
    const daysAgo = diffDaysUtc(referenceDate, r.date);
    if (daysAgo !== null && daysAgo >= 0 && daysAgo < 90) {
      dailyTotals.set(
        daysAgo,
        (dailyTotals.get(daysAgo) ?? 0) + sanitizeNonNegative(r.quantityUsed)
      );
    }
  }

  const sortedDaysAgo = [...dailyTotals.keys()].sort((a, b) => b - a);
  const series90 = sortedDaysAgo.map((d) => dailyTotals.get(d) ?? 0);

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
  const coefficientOfVariation = baselineMean > 0 ? roundTo(demandVolatility / baselineMean, 2) : 0;

  let demandTrend: DemandTrend = 'stable';
  let demandTrendPercent = 0;
  if (avg30Day > 0 && last7Values.length >= 3) {
    demandTrendPercent = roundTo(((avg7Day - avg30Day) / avg30Day) * 100, 1);
    if (demandTrendPercent >= 12) demandTrend = 'increasing';
    else if (demandTrendPercent <= -12) demandTrend = 'decreasing';
  }

  const anomaly = detectDemandAnomaly(series90);

  let forecastDailyDemand = 0;
  if (series90.length > 0) {
    const baseForecast =
      last7Values.length > 0 && last30Values.length > 0
        ? 0.5 * avg7Day + 0.35 * avg30Day + 0.15 * avg90Day
        : avg90Day;

    forecastDailyDemand =
      anomaly.detected && anomaly.type === 'spike'
        ? roundTo(0.55 * baseForecast + 0.45 * anomaly.observedValue, 2)
        : roundTo(baseForecast, 2);
  }

  return {
    avg7Day,
    avg30Day,
    avg90Day,
    demandTrend,
    demandTrendPercent,
    demandVolatility,
    coefficientOfVariation,
    forecastDailyDemand,
    anomaly,
  };
}

export function calculateSafetyStock(
  medicineCriticality: Medicine['criticality'],
  demandVolatility: number,
  forecastDailyDemand: number,
  supplierLeadTimeDays: number
): number {
  const zScore = medicineCriticality === 'standard' ? 1.28 : 1.65;
  const leadTimeFactor = Math.sqrt(Math.max(1, supplierLeadTimeDays));
  const statisticalSafety = zScore * demandVolatility * leadTimeFactor;
  const minimumFloorSafety =
    forecastDailyDemand > 0 ? 0.25 * forecastDailyDemand * leadTimeFactor : 0;
  return Math.round(Math.max(statisticalSafety, minimumFloorSafety));
}

export function calculateDaysToStockout(
  currentStock: number,
  forecastDailyDemand: number
): { daysToStockout: number | null; effectiveCoverageDays: number } {
  if (currentStock <= 0) {
    return { daysToStockout: 0, effectiveCoverageDays: 0 };
  }
  if (forecastDailyDemand > 0.01) {
    const daysToStockout = roundTo(currentStock / forecastDailyDemand, 1);
    return {
      daysToStockout,
      effectiveCoverageDays: clamp(daysToStockout, 0, MAX_BOUNDED_COVERAGE_DAYS),
    };
  }
  return {
    daysToStockout: null,
    effectiveCoverageDays: MAX_BOUNDED_COVERAGE_DAYS,
  };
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
      if (diff > minOffset) minOffset = diff;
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
    reasons.push(
      `Only ${historyDaysCount} days of consumption history (< 7 days minimum for high reliability).`
    );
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
  const level =
    score >= 75 && historyDaysCount >= 60
      ? 'HIGH'
      : score >= 45 && historyDaysCount >= 14
        ? 'MEDIUM'
        : 'LOW';

  if (reasons.length === 0) {
    reasons.push(`${historyDaysCount} days of consistent historical consumption available.`);
  }

  return { level, score, historyDaysCount, missingDaysCount, reasons };
}

function buildStockoutForecast(params: {
  facility: Facility;
  medicine: Medicine;
  batches: InventoryBatch[];
  records: ConsumptionRecord[];
  incoming: IncomingShipment[];
  suppliers: Supplier[];
  referenceDate: string;
}): StockoutForecast {
  const { facility, medicine, batches, records, incoming, suppliers, referenceDate } = params;

  const { currentStock, expiredStockExcluded, incomingQuantity } = summarizeUsableInventory(
    batches,
    incoming,
    referenceDate
  );

  const consumption = analyzeConsumptionHistory(records, referenceDate);
  const supplier = selectBestSupplierForMedicine(suppliers, medicine.id);
  const supplierLeadTimeDays = supplier?.leadTimeDays ?? 10;
  const supplierReliability = supplier?.reliability ?? 0.85;

  const safetyStock = calculateSafetyStock(
    medicine.criticality,
    consumption.demandVolatility,
    consumption.forecastDailyDemand,
    supplierLeadTimeDays
  );
  const reorderPoint = Math.round(
    consumption.forecastDailyDemand * supplierLeadTimeDays + safetyStock
  );

  const { daysToStockout, effectiveCoverageDays } = calculateDaysToStockout(
    currentStock,
    consumption.forecastDailyDemand
  );

  const hasActiveDemand = consumption.forecastDailyDemand > 0.01;
  const leadTimeGapDays = hasActiveDemand
    ? roundTo(Math.max(0, supplierLeadTimeDays - effectiveCoverageDays), 1)
    : 0;
  const hasLeadTimeGap = hasActiveDemand && effectiveCoverageDays < supplierLeadTimeDays;

  const confidence = computeConfidence(records, referenceDate, consumption.coefficientOfVariation);

  const risk = assessStockoutRisk({
    currentStock,
    forecastDailyDemand: consumption.forecastDailyDemand,
    effectiveCoverageDays,
    safetyStock,
    supplierLeadTimeDays,
    incomingQuantity,
    demandTrend: consumption.demandTrend,
    demandTrendPercent: consumption.demandTrendPercent,
    coefficientOfVariation: consumption.coefficientOfVariation,
    supplierReliability,
    medicineCriticality: medicine.criticality,
    facilityCriticality: facility.criticality,
    anomaly: consumption.anomaly,
  });

  return {
    facilityId: facility.id,
    facilityName: facility.name,
    medicineId: medicine.id,
    medicineName: medicine.name,
    medicineCategory: medicine.category,
    unit: medicine.unit,
    currentStock,
    expiredStockExcluded,
    incomingQuantity,
    avg7Day: consumption.avg7Day,
    avg30Day: consumption.avg30Day,
    avg90Day: consumption.avg90Day,
    demandTrend: consumption.demandTrend,
    demandTrendPercent: consumption.demandTrendPercent,
    demandVolatility: consumption.demandVolatility,
    coefficientOfVariation: consumption.coefficientOfVariation,
    forecastDailyDemand: consumption.forecastDailyDemand,
    daysToStockout,
    effectiveCoverageDays,
    safetyStock,
    reorderPoint,
    supplierId: supplier?.id ?? null,
    supplierName: supplier?.name ?? 'Unassigned Supplier',
    supplierLeadTimeDays,
    leadTimeGapDays,
    hasLeadTimeGap,
    anomaly: consumption.anomaly,
    confidence,
    risk,
  };
}

export function runStockoutEngine(dataset: SupplyChainDataset): StockoutForecast[] {
  const facilityMap = new Map<string, Facility>(dataset.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map<string, Medicine>(dataset.medicines.map((m) => [m.id, m]));
  const grouped = groupDatasetByFacilityMedicine(dataset, facilityMap, medicineMap);

  const forecasts: StockoutForecast[] = [];
  for (const key of grouped.pairKeys) {
    const [facilityId, medicineId] = key.split('::');
    if (!facilityId || !medicineId) continue;
    const facility = facilityMap.get(facilityId);
    const medicine = medicineMap.get(medicineId);
    if (!facility || !medicine) continue;

    forecasts.push(
      buildStockoutForecast({
        facility,
        medicine,
        batches: grouped.batchesByPair.get(key) ?? [],
        records: grouped.consumptionByPair.get(key) ?? [],
        incoming: grouped.incomingByPair.get(key) ?? [],
        suppliers: dataset.suppliers,
        referenceDate: dataset.referenceDate,
      })
    );
  }

  return forecasts.sort((a, b) => b.risk.score - a.risk.score);
}
