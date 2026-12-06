import { describe, expect, it } from 'vitest';
import {
  buildCriticalSupplyScenarioDataset,
  buildDemoDataset,
} from '../../server/src/data/demoDataset.js';
import { detectDemandAnomaly } from '../../server/src/engines/anomalyEngine.js';
import { runExpiryEngine } from '../../server/src/engines/expiryEngine.js';
import { runIntelligencePipeline } from '../../server/src/engines/pipelineEngine.js';
import { runProcurementEngine } from '../../server/src/engines/procurementEngine.js';
import { runRedistributionEngine } from '../../server/src/engines/redistributionEngine.js';
import { assessStockoutRisk, mapScoreToRiskLevel } from '../../server/src/engines/riskEngine.js';
import { runWhatIfSimulation } from '../../server/src/engines/simulationEngine.js';
import { runStockoutEngine } from '../../server/src/engines/stockoutEngine.js';
import { generateDeterministicExplanation } from '../../server/src/ai/fallbackExplainer.js';
import type { ConsumptionRecord, SupplyChainDataset } from '../../server/src/types/domain.js';
import { addDaysIso } from '../../server/src/utils/dateUtils.js';

function makeBaseDataset(refDate = '2026-12-06'): SupplyChainDataset {
  return {
    scenarioName: 'Unit Test Scenario',
    referenceDate: refDate,
    facilities: [
      {
        id: 'fac-a',
        name: 'Hospital A',
        type: 'hospital',
        location: 'Zone A',
        latitude: 19.076,
        longitude: 72.8777,
        capacity: 5000,
        criticality: 'critical',
      },
      {
        id: 'fac-b',
        name: 'Depot B',
        type: 'depot',
        location: 'Zone B',
        latitude: 19.2183,
        longitude: 72.9781,
        capacity: 15000,
        criticality: 'high',
      },
      {
        id: 'fac-far',
        name: 'Remote Clinic C',
        type: 'clinic',
        location: 'Far North',
        latitude: 24.5,
        longitude: 78.5,
        capacity: 3000,
        criticality: 'standard',
      },
    ],
    medicines: [
      {
        id: 'med-amox',
        name: 'Amoxicillin 500mg',
        genericName: 'Amoxicillin',
        category: 'Antibiotics',
        unit: 'capsules',
        criticality: 'vital',
        unitCostInr: 10,
        shelfLifeDays: 730,
      },
    ],
    batches: [],
    consumption: [],
    suppliers: [
      {
        id: 'sup-1',
        name: 'Apex Supply',
        medicineIds: ['med-amox'],
        leadTimeDays: 8,
        reliability: 0.92,
        location: 'Hub',
      },
    ],
    incomingShipments: [],
    existingTransfers: [],
  };
}

function makeDailyConsumption(
  facilityId: string,
  medicineId: string,
  refDate: string,
  valuesOldestToNewest: number[]
): ConsumptionRecord[] {
  const len = valuesOldestToNewest.length;
  return valuesOldestToNewest.map((qty, idx) => ({
    id: `c-${facilityId}-${idx}`,
    facilityId,
    medicineId,
    date: addDaysIso(refDate, -(len - 1 - idx)),
    quantityUsed: qty,
  }));
}

describe('Stockout & Anomaly Engines', () => {
  it('computes accurate stockout coverage, safety stock, and lead-time gap under normal consumption', () => {
    const ds = makeBaseDataset();
    ds.batches.push({
      id: 'b1',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'AMX-1',
      quantity: 40,
      expiryDate: '2027-06-01',
      receivedDate: '2026-10-01',
    });
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, Array(30).fill(10))
    );

    const [forecast] = runStockoutEngine(ds);
    expect(forecast).toBeDefined();
    expect(forecast!.currentStock).toBe(40);
    expect(forecast!.avg7Day).toBe(10);
    expect(forecast!.avg30Day).toBe(10);
    expect(forecast!.daysToStockout).toBe(4);
    expect(forecast!.supplierLeadTimeDays).toBe(8);
    expect(forecast!.hasLeadTimeGap).toBe(true);
    expect(forecast!.leadTimeGapDays).toBe(4);
    expect(forecast!.safetyStock).toBeGreaterThan(0);
    expect(forecast!.reorderPoint).toBeGreaterThan(80);
    expect(forecast!.risk.category).toBe('CRITICAL');
  });

  it('handles zero consumption without Infinity or NaN', () => {
    const ds = makeBaseDataset();
    ds.batches.push({
      id: 'b1',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'AMX-ZERO',
      quantity: 100,
      expiryDate: '2027-06-01',
      receivedDate: '2026-10-01',
    });
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, Array(30).fill(0))
    );

    const [forecast] = runStockoutEngine(ds);
    expect(forecast).toBeDefined();
    expect(forecast!.daysToStockout).toBeNull();
    expect(Number.isFinite(forecast!.effectiveCoverageDays)).toBe(true);
    expect(Number.isNaN(forecast!.risk.score)).toBe(false);
    expect(forecast!.risk.category).toBe('LOW');
  });

  it('handles zero stock and negative invalid batch quantities safely', () => {
    const ds = makeBaseDataset();
    ds.batches.push({
      id: 'b1',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'AMX-NEG',
      quantity: -25,
      expiryDate: '2027-06-01',
      receivedDate: '2026-10-01',
    });
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, Array(20).fill(5))
    );

    const [forecast] = runStockoutEngine(ds);
    expect(forecast!.currentStock).toBe(0);
    expect(forecast!.daysToStockout).toBe(0);
    expect(forecast!.risk.category).toBe('CRITICAL');
  });

  it('detects rising demand, declining demand, and demand spike anomalies', () => {
    const rising = Array.from({ length: 30 }, (_, i) => (i < 23 ? 10 : 25));
    const dsRising = makeBaseDataset();
    dsRising.batches.push({
      id: 'b1',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'R1',
      quantity: 120,
      expiryDate: '2027-06-01',
      receivedDate: '2026-10-01',
    });
    dsRising.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', dsRising.referenceDate, rising)
    );
    const [fRise] = runStockoutEngine(dsRising);
    expect(fRise!.demandTrend).toBe('increasing');

    const declining = Array.from({ length: 30 }, (_, i) => (i < 23 ? 30 : 8));
    const dsDecline = makeBaseDataset();
    dsDecline.batches.push({
      id: 'b2',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'D1',
      quantity: 400,
      expiryDate: '2027-06-01',
      receivedDate: '2026-10-01',
    });
    dsDecline.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', dsDecline.referenceDate, declining)
    );
    const [fDecline] = runStockoutEngine(dsDecline);
    expect(fDecline!.demandTrend).toBe('decreasing');

    const spikeSeries = [...Array(27).fill(25), 92, 95, 96];
    const anomaly = detectDemandAnomaly(spikeSeries);
    expect(anomaly.detected).toBe(true);
    expect(anomaly.type).toBe('spike');
    expect(anomaly.observedValue).toBeGreaterThan(90);
    expect(anomaly.expectedRange.max).toBeLessThan(40);
  });

  it('marks insufficient history (<7 days) with LOW confidence', () => {
    const ds = makeBaseDataset();
    ds.batches.push({
      id: 'b1',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'LOW-HIST',
      quantity: 30,
      expiryDate: '2027-06-01',
      receivedDate: '2026-12-01',
    });
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, [5, 6, 5, 6])
    );

    const [forecast] = runStockoutEngine(ds);
    expect(forecast!.confidence.level).toBe('LOW');
    expect(forecast!.confidence.historyDaysCount).toBe(4);
  });
});

describe('Risk Engine', () => {
  it('maps boundary scores accurately across all 4 categories', () => {
    expect(mapScoreToRiskLevel(0)).toBe('LOW');
    expect(mapScoreToRiskLevel(24)).toBe('LOW');
    expect(mapScoreToRiskLevel(25)).toBe('MODERATE');
    expect(mapScoreToRiskLevel(49)).toBe('MODERATE');
    expect(mapScoreToRiskLevel(50)).toBe('HIGH');
    expect(mapScoreToRiskLevel(74)).toBe('HIGH');
    expect(mapScoreToRiskLevel(75)).toBe('CRITICAL');
    expect(mapScoreToRiskLevel(100)).toBe('CRITICAL');
  });

  it('produces low risk for ample stock and critical risk for imminent stockout', () => {
    const noAnomaly = detectDemandAnomaly([]);
    const low = assessStockoutRisk({
      currentStock: 1000,
      forecastDailyDemand: 10,
      effectiveCoverageDays: 100,
      safetyStock: 30,
      supplierLeadTimeDays: 7,
      incomingQuantity: 0,
      demandTrend: 'stable',
      demandTrendPercent: 0,
      coefficientOfVariation: 0.1,
      supplierReliability: 0.96,
      medicineCriticality: 'standard',
      facilityCriticality: 'standard',
      anomaly: noAnomaly,
    });
    expect(low.category).toBe('LOW');

    const critical = assessStockoutRisk({
      currentStock: 10,
      forecastDailyDemand: 10,
      effectiveCoverageDays: 1,
      safetyStock: 50,
      supplierLeadTimeDays: 10,
      incomingQuantity: 0,
      demandTrend: 'increasing',
      demandTrendPercent: 35,
      coefficientOfVariation: 0.4,
      supplierReliability: 0.78,
      medicineCriticality: 'vital',
      facilityCriticality: 'critical',
      anomaly: {
        detected: true,
        type: 'spike',
        observedValue: 20,
        expectedRange: { min: 5, max: 14 },
        deviationPercent: 100,
        zScore: 4,
        impactOnPrediction: 'Surge',
      },
    });
    expect(critical.category).toBe('CRITICAL');
    expect(critical.score).toBeGreaterThanOrEqual(75);
    expect(critical.contributingFactors.length).toBe(5);
  });
});

describe('Expiry & FEFO Engine', () => {
  it('detects expired, expiring today, near-expiry wastage, and safe batches', () => {
    const ds = makeBaseDataset('2026-12-06');
    ds.batches.push(
      {
        id: 'exp-past',
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        batchNumber: 'PAST-1',
        quantity: 20,
        expiryDate: '2026-12-01',
        receivedDate: '2025-12-01',
      },
      {
        id: 'exp-today',
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        batchNumber: 'TODAY-1',
        quantity: 30,
        expiryDate: '2026-12-06',
        receivedDate: '2026-01-01',
      },
      {
        id: 'exp-soon',
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        batchNumber: 'SOON-12',
        quantity: 100,
        expiryDate: '2026-12-18', // 12 days -> at 5/day = 60 consumed, 40 potential waste
        receivedDate: '2026-02-01',
      },
      {
        id: 'exp-safe',
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        batchNumber: 'SAFE-300',
        quantity: 200,
        expiryDate: '2027-10-01',
        receivedDate: '2026-11-01',
      }
    );
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, Array(30).fill(5))
    );

    const forecasts = runStockoutEngine(ds);
    const expiry = runExpiryEngine(ds, forecasts);

    const past = expiry.find((e) => e.batchId === 'exp-past')!;
    const today = expiry.find((e) => e.batchId === 'exp-today')!;
    const soon = expiry.find((e) => e.batchId === 'exp-soon')!;
    const safe = expiry.find((e) => e.batchId === 'exp-safe')!;

    expect(past.expiryStatus).toBe('EXPIRED');
    expect(past.potentialWastageQuantity).toBe(20);
    expect(today.expiryStatus).toBe('CRITICAL_EXPIRY');
    expect(today.daysToExpiry).toBe(0);
    expect(soon.fefoRank).toBe(2);
    expect(soon.expectedConsumptionBeforeExpiry).toBe(60);
    expect(soon.potentialWastageQuantity).toBe(40);
    expect(safe.expiryStatus).toBe('SAFE');
  });

  it('handles malformed expiry date without NaN', () => {
    const ds = makeBaseDataset('2026-12-06');
    ds.batches.push({
      id: 'bad-date',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'BAD-1',
      quantity: 15,
      expiryDate: 'not-a-date',
      receivedDate: '2026-11-01',
    });
    const forecasts = runStockoutEngine(ds);
    const [item] = runExpiryEngine(ds, forecasts);
    expect(item!.hasInvalidDate).toBe(true);
    expect(Number.isNaN(item!.wastageRiskScore)).toBe(false);
  });
});

describe('Redistribution & Procurement Engines', () => {
  it('transfers valid surplus without violating source safety stock or using expired inventory', () => {
    const ds = makeBaseDataset();
    ds.batches.push(
      {
        id: 'dest-low',
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        batchNumber: 'A-1',
        quantity: 30, // 3 days coverage vs 8d lead time
        expiryDate: '2027-05-01',
        receivedDate: '2026-10-01',
      },
      {
        id: 'src-expired',
        facilityId: 'fac-b',
        medicineId: 'med-amox',
        batchNumber: 'B-EXP',
        quantity: 200,
        expiryDate: '2026-12-01', // expired -> must NEVER be transferred
        receivedDate: '2025-12-01',
      },
      {
        id: 'src-valid',
        facilityId: 'fac-b',
        medicineId: 'med-amox',
        batchNumber: 'B-OK',
        quantity: 200,
        expiryDate: '2027-06-01',
        receivedDate: '2026-10-01',
      }
    );
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, Array(30).fill(10)),
      ...makeDailyConsumption('fac-b', 'med-amox', ds.referenceDate, Array(30).fill(5))
    );

    const forecasts = runStockoutEngine(ds);
    const expiry = runExpiryEngine(ds, forecasts);
    const transfers = runRedistributionEngine(ds, forecasts, expiry);

    expect(transfers.length).toBeGreaterThan(0);
    const rec = transfers[0]!;
    expect(rec.sourceFacilityId).toBe('fac-b');
    expect(rec.destinationFacilityId).toBe('fac-a');
    expect(rec.fefoBatches.some((b) => b.batchId === 'src-expired')).toBe(false);

    // Source must still retain at least safetyStock after transfer
    const sourceForecast = forecasts.find((f) => f.facilityId === 'fac-b')!;
    expect(sourceForecast.currentStock - rec.recommendedQuantity).toBeGreaterThanOrEqual(
      sourceForecast.safetyStock
    );
  });

  it('rejects transfers when transport is too slow to prevent imminent stockout', () => {
    const ds = makeBaseDataset();
    ds.batches.push(
      {
        id: 'dest-2d',
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        batchNumber: 'A-2D',
        quantity: 20, // 2 days coverage
        expiryDate: '2027-05-01',
        receivedDate: '2026-10-01',
      },
      {
        id: 'src-far',
        facilityId: 'fac-far', // ~750km away -> 4 days transport > 2 days coverage
        medicineId: 'med-amox',
        batchNumber: 'FAR-1',
        quantity: 400,
        expiryDate: '2027-06-01',
        receivedDate: '2026-10-01',
      }
    );
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, Array(30).fill(10)),
      ...makeDailyConsumption('fac-far', 'med-amox', ds.referenceDate, Array(30).fill(4))
    );

    const forecasts = runStockoutEngine(ds);
    const expiry = runExpiryEngine(ds, forecasts);
    const transfers = runRedistributionEngine(ds, forecasts, expiry);
    expect(transfers.length).toBe(0);
  });

  it('calculates procurement accounting for incoming stock and inbound transfers', () => {
    const ds = makeBaseDataset();
    ds.batches.push({
      id: 'b1',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      batchNumber: 'P-1',
      quantity: 30,
      expiryDate: '2027-05-01',
      receivedDate: '2026-10-01',
    });
    ds.incomingShipments.push({
      id: 'inc-1',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
      supplierId: 'sup-1',
      quantity: 50,
      expectedArrivalDate: '2026-12-09',
    });
    ds.consumption.push(
      ...makeDailyConsumption('fac-a', 'med-amox', ds.referenceDate, Array(30).fill(10))
    );

    const forecasts = runStockoutEngine(ds);
    const proc = runProcurementEngine(ds, forecasts, []);
    expect(proc.length).toBe(1);
    expect(proc[0]!.replenishmentGapDetected).toBe(true);
    expect(proc[0]!.suggestedOrderTiming).toBe('IMMEDIATE_EMERGENCY');
    expect(proc[0]!.incomingQuantity).toBe(50);
    expect(proc[0]!.recommendedQuantity).toBeGreaterThan(0);
  });
});

describe('Critical Supply Evaluation Scenario & What-If Simulator', () => {
  it('exercises shortage, surplus, expiry, redistribution, procurement, impact, and audit together', () => {
    const ds = buildCriticalSupplyScenarioDataset();
    const pipeline = runIntelligencePipeline(ds);

    expect(pipeline.metrics.criticalStockoutRisks).toBeGreaterThan(0);
    expect(pipeline.redistributionRecommendations.length).toBeGreaterThan(0);
    expect(pipeline.procurementRecommendations.length).toBeGreaterThan(0);
    expect(pipeline.auditTrail.length).toBeGreaterThan(0);
    expect(pipeline.metrics.estimatedUnitsSaved).toBeGreaterThan(0);

    const amoxTransferToA = pipeline.redistributionRecommendations.find(
      (r) => r.destinationFacilityId === 'fac-a' && r.medicineId === 'med-amox'
    );
    expect(amoxTransferToA).toBeDefined();
  });

  it('produces deterministic before/after delta in simulation engine', () => {
    const ds = buildDemoDataset();
    const sim = runWhatIfSimulation(ds, {
      demandChangePercent: 50,
      supplierLeadTimeDeltaDays: 5,
      inventoryReductionPercent: 0,
      expiryAccelerationDays: 0,
    });

    expect(sim.after.metrics.criticalStockoutRisks).toBeGreaterThanOrEqual(
      sim.before.metrics.criticalStockoutRisks
    );
    expect(sim.delta.additionalProcurementUnits).toBeGreaterThan(0);
  });

  it('generates safe deterministic fallback AI explanation across all decision types', () => {
    const redResult = generateDeterministicExplanation('redistribution', {
      medicine: 'Amoxicillin 500mg',
      facility: 'Metro General Hospital',
      sourceFacility: 'Central Medical Depot',
      recommendedTransfer: 40,
      unit: 'capsules',
      daysToStockout: 4,
      supplierLeadTime: 8,
      transportDays: 1,
      risk: 'CRITICAL',
      sourceSafetyStock: 35,
      unitsSavedFromExpiry: 20,
      impactSummary: 'Risk CRITICAL -> LOW',
    });

    expect(redResult.status).toBe('fallback');
    expect(redResult.notice).toContain('unavailable');
    expect(redResult.explanation).toContain('40 capsules');

    const procResult = generateDeterministicExplanation('procurement', {
      medicine: 'Insulin Glargine',
      facility: 'Metro General Hospital',
      recommendedOrder: 120,
      unit: 'vials',
      supplier: 'VitaCold Chain',
      suggestedTiming: 'IMMEDIATE_EMERGENCY',
      replenishmentGapDetected: true,
      leadTimeDays: 11,
      safetyStock: 20,
      currentStock: 18,
      incomingQuantity: 0,
      inboundTransferQuantity: 10,
      reorderPoint: 86,
      dailyDemand: 6,
      estimatedCostInr: 50400,
    });
    expect(procResult.explanation).toContain('120 vials');
    expect(procResult.explanation).toContain('Replenishment gap detected');

    const expResult = generateDeterministicExplanation('expiry', {
      medicine: 'Ceftriaxone 1g',
      facility: 'South Maternal Care',
      batchNumber: 'CEFT-108',
      daysToExpiry: 14,
      potentialWastageQuantity: 34,
      unit: 'vials',
      dailyDemand: 4,
      expectedConsumptionBeforeExpiry: 56,
      fefoRank: 1,
      potentialWastageValueInr: 3230,
      recommendation: 'Redistribute 34 vials',
    });
    expect(expResult.explanation).toContain('CEFT-108');

    const simResult = generateDeterministicExplanation('simulation', {
      scenarioName: 'Demand Surge',
      demandChangePercent: 40,
      leadTimeDeltaDays: 5,
      criticalBefore: 2,
      criticalAfter: 5,
      transfersBefore: 3,
      transfersAfter: 6,
      additionalProcurementUnits: 300,
    });
    expect(simResult.explanation).toContain('2 to 5');

    const stockResult = generateDeterministicExplanation('stockout', {
      medicine: 'Epinephrine',
      facility: 'West Primary Health Unit',
      currentStock: 0,
      dailyDemand: 4,
      daysToStockout: 0,
      supplierLeadTime: 11,
      safetyStock: 12,
      risk: 'CRITICAL',
      riskScore: 85,
      confidenceLevel: 'HIGH',
      historyDays: 90,
      anomalyDetected: true,
      anomalySummary: 'Surge detected',
      recommendedAction: 'Emergency transfer',
    });
    expect(stockResult.headline).toContain('CRITICAL');
  });
});
