import type {
  SimulationComparison,
  SimulationInput,
  SupplyChainDataset,
} from '../types/domain.js';
import { addDaysIso } from '../utils/dateUtils.js';
import { roundTo } from '../utils/mathUtils.js';
import { runIntelligencePipeline } from './pipelineEngine.js';

export interface DisruptionPreset {
  id: string;
  name: string;
  description: string;
  input: SimulationInput;
}

export const DISRUPTION_SCENARIOS: DisruptionPreset[] = [
  {
    id: 'demand-surge',
    name: '1. Regional Demand Surge (+40%)',
    description: 'Simulates an acute outpatient surge increasing daily medicine consumption by 40% across facilities.',
    input: {
      demandChangePercent: 40,
      supplierLeadTimeDeltaDays: 0,
      inventoryReductionPercent: 0,
      expiryAccelerationDays: 0,
      scenarioPresetId: 'demand-surge',
    },
  },
  {
    id: 'supplier-delay',
    name: '2. Primary Supplier Delay (+6 Days)',
    description: 'Models regional transport bottleneck adding 6 days to all supplier replenishment lead times.',
    input: {
      demandChangePercent: 0,
      supplierLeadTimeDeltaDays: 6,
      inventoryReductionPercent: 0,
      expiryAccelerationDays: 0,
      supplyDisruptionActive: true,
      scenarioPresetId: 'supplier-delay',
    },
  },
  {
    id: 'facility-loss',
    name: '3. Facility Cold-Chain / Stock Loss (-50%)',
    description: 'Simulates 50% inventory loss at Metro General Hospital due to local storage/cold-chain failure.',
    input: {
      demandChangePercent: 0,
      supplierLeadTimeDeltaDays: 2,
      inventoryReductionPercent: 50,
      expiryAccelerationDays: 0,
      facilityId: 'fac-a',
      scenarioPresetId: 'facility-loss',
    },
  },
  {
    id: 'seasonal-spike',
    name: '4. Seasonal Epidemic Demand Spike (+75% + 3d Delay)',
    description: 'Models monsoon/seasonal spike (+75% demand) combined with 3-day logistics slowdown.',
    input: {
      demandChangePercent: 75,
      supplierLeadTimeDeltaDays: 3,
      inventoryReductionPercent: 0,
      expiryAccelerationDays: 0,
      scenarioPresetId: 'seasonal-spike',
    },
  },
  {
    id: 'multi-facility-shortage',
    name: '5. Multi-Facility Compounding Shortage',
    description: 'Combines +35% demand, +5 days supplier delay, and 25% lower baseline stock across the network.',
    input: {
      demandChangePercent: 35,
      supplierLeadTimeDeltaDays: 5,
      inventoryReductionPercent: 25,
      expiryAccelerationDays: 0,
      supplyDisruptionActive: true,
      scenarioPresetId: 'multi-facility-shortage',
    },
  },
  {
    id: 'expiry-wave',
    name: '6. Accelerated Expiry Wave (-45 Days Shelf Life)',
    description: 'Simulates shelf-life compression (batches expiring 45 days sooner) triggering FEFO redistribution.',
    input: {
      demandChangePercent: 0,
      supplierLeadTimeDeltaDays: 0,
      inventoryReductionPercent: 0,
      expiryAccelerationDays: 45,
      scenarioPresetId: 'expiry-wave',
    },
  },
];

/**
 * Clones and perturbs the dataset according to SimulationInput, then runs the exact same
 * core intelligence pipeline (`runIntelligencePipeline`) — zero duplicated business logic.
 */
export function applySimulationPerturbation(
  baseDataset: SupplyChainDataset,
  input: SimulationInput
): SupplyChainDataset {
  const demandMultiplier = Math.max(0.1, 1 + input.demandChangePercent / 100);
  const inventoryRetention = Math.max(0, 1 - input.inventoryReductionPercent / 100);

  const matchesTarget = (facilityId: string, medicineId: string) => {
    if (input.facilityId && facilityId !== input.facilityId) return false;
    if (input.medicineId && medicineId !== input.medicineId) return false;
    return true;
  };

  const perturbedBatches = baseDataset.batches.map((b) => {
    const affected = matchesTarget(b.facilityId, b.medicineId);
    if (!affected) return { ...b };
    return {
      ...b,
      quantity: Math.max(0, Math.round(b.quantity * inventoryRetention)),
      expiryDate:
        input.expiryAccelerationDays > 0
          ? addDaysIso(b.expiryDate, -input.expiryAccelerationDays)
          : b.expiryDate,
    };
  });

  const perturbedConsumption = baseDataset.consumption.map((c) => {
    const affected = matchesTarget(c.facilityId, c.medicineId);
    if (!affected) return { ...c };
    return {
      ...c,
      quantityUsed: Math.max(0, Math.round(c.quantityUsed * demandMultiplier)),
    };
  });

  const perturbedSuppliers = baseDataset.suppliers.map((s) => {
    const affectsSupplier =
      !input.medicineId || s.medicineIds.includes(input.medicineId);
    if (!affectsSupplier) return { ...s };
    const extraDisruption = input.supplyDisruptionActive ? 2 : 0;
    return {
      ...s,
      leadTimeDays: Math.max(
        1,
        s.leadTimeDays + input.supplierLeadTimeDeltaDays + extraDisruption
      ),
      reliability: input.supplyDisruptionActive
        ? Math.max(0.5, roundTo(s.reliability - 0.1, 2))
        : s.reliability,
    };
  });

  const perturbedIncoming = input.supplyDisruptionActive
    ? []
    : baseDataset.incomingShipments.map((inc) => ({ ...inc }));

  const preset = input.scenarioPresetId
    ? DISRUPTION_SCENARIOS.find((p) => p.id === input.scenarioPresetId)
    : undefined;

  return {
    ...baseDataset,
    scenarioName: preset ? preset.name : 'Custom What-If Simulation',
    batches: perturbedBatches,
    consumption: perturbedConsumption,
    suppliers: perturbedSuppliers,
    incomingShipments: perturbedIncoming,
  };
}

export function runWhatIfSimulation(
  baseDataset: SupplyChainDataset,
  input: SimulationInput
): SimulationComparison {
  const beforePipeline = runIntelligencePipeline(baseDataset);
  const simulatedDataset = applySimulationPerturbation(baseDataset, input);
  const afterPipeline = runIntelligencePipeline(simulatedDataset);

  const avgBeforeRisk =
    beforePipeline.stockoutForecasts.length > 0
      ? beforePipeline.stockoutForecasts.reduce((s, f) => s + f.risk.score, 0) /
        beforePipeline.stockoutForecasts.length
      : 0;
  const avgAfterRisk =
    afterPipeline.stockoutForecasts.length > 0
      ? afterPipeline.stockoutForecasts.reduce((s, f) => s + f.risk.score, 0) /
        afterPipeline.stockoutForecasts.length
      : 0;

  const riskScoreChangePercent =
    avgBeforeRisk > 0
      ? roundTo(((avgAfterRisk - avgBeforeRisk) / avgBeforeRisk) * 100, 1)
      : roundTo(avgAfterRisk, 1);

  const beforeProcUnits = beforePipeline.procurementRecommendations.reduce(
    (s, p) => s + p.recommendedQuantity,
    0
  );
  const afterProcUnits = afterPipeline.procurementRecommendations.reduce(
    (s, p) => s + p.recommendedQuantity,
    0
  );

  return {
    scenarioName: simulatedDataset.scenarioName,
    input,
    before: {
      metrics: beforePipeline.metrics,
      forecasts: beforePipeline.stockoutForecasts,
      redistributions: beforePipeline.redistributionRecommendations,
      procurements: beforePipeline.procurementRecommendations,
    },
    after: {
      metrics: afterPipeline.metrics,
      forecasts: afterPipeline.stockoutForecasts,
      redistributions: afterPipeline.redistributionRecommendations,
      procurements: afterPipeline.procurementRecommendations,
    },
    delta: {
      criticalRiskDelta:
        afterPipeline.metrics.criticalStockoutRisks -
        beforePipeline.metrics.criticalStockoutRisks,
      highRiskDelta:
        afterPipeline.metrics.highRiskMedicines -
        beforePipeline.metrics.highRiskMedicines,
      additionalTransfers:
        afterPipeline.metrics.recommendedTransfers -
        beforePipeline.metrics.recommendedTransfers,
      additionalProcurementUnits: afterProcUnits - beforeProcUnits,
      wastageUnitsDelta:
        afterPipeline.metrics.estimatedWastageUnits -
        beforePipeline.metrics.estimatedWastageUnits,
      riskScoreChangePercent,
    },
  };
}
