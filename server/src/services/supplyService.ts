import { GeminiExplanationService } from '../ai/geminiService.js';
import { SnapshotCache } from '../cache/snapshotCache.js';
import {
  buildCriticalSupplyScenarioDataset,
  buildDemoDataset,
} from '../data/demoDataset.js';
import { runIntelligencePipeline } from '../engines/pipelineEngine.js';
import {
  DISRUPTION_SCENARIOS,
  runWhatIfSimulation,
} from '../engines/simulationEngine.js';
import type {
  AiExplanationRequest,
  AiExplanationResult,
  DashboardMetrics,
  Facility,
  IntelligencePipelineResult,
  Medicine,
  RiskLevel,
  SimulationComparison,
  SimulationInput,
  SupplyChainDataset,
  SystemHealth,
} from '../types/domain.js';
import { diffDaysUtc } from '../utils/dateUtils.js';
import { calculateTransportDays } from '../utils/mathUtils.js';

export class SupplyIntelligenceService {
  private dataset: SupplyChainDataset;
  private snapshotVersion = 1;
  private readonly cache = new SnapshotCache();
  private readonly aiService = new GeminiExplanationService();
  private readonly startedAt = Date.now();
  /** Tracks live AI-enriched summaries attached to audit entries during this session */
  private readonly auditAiOverrides = new Map<
    string,
    { status: 'generated' | 'fallback'; summary: string }
  >();

  constructor(initialDataset?: SupplyChainDataset) {
    this.dataset = initialDataset ?? buildDemoDataset();
  }

  private getSnapshotKey(): string {
    return `${this.dataset.scenarioName}::v${this.snapshotVersion}`;
  }

  getDataset(): SupplyChainDataset {
    return this.dataset;
  }

  loadScenario(scenario: 'default' | 'critical-supply'): IntelligencePipelineResult {
    this.dataset =
      scenario === 'critical-supply'
        ? buildCriticalSupplyScenarioDataset()
        : buildDemoDataset();
    this.snapshotVersion += 1;
    this.auditAiOverrides.clear();
    this.cache.invalidate();
    return this.getPipeline();
  }

  getPipeline(): IntelligencePipelineResult {
    const key = this.getSnapshotKey();
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }
    const result = runIntelligencePipeline(this.dataset);
    this.cache.set(key, result);
    return result;
  }

  getFacilities(): Facility[] {
    return this.dataset.facilities;
  }

  getMedicines(): Medicine[] {
    return this.dataset.medicines;
  }

  getFilteredDashboard(filters: {
    facilityId?: string;
    medicineId?: string;
    riskLevel?: RiskLevel;
    startDate?: string;
    endDate?: string;
  }) {
    const pipeline = this.getPipeline();

    const matchesPair = (facId: string, medId: string) => {
      if (filters.facilityId && facId !== filters.facilityId) return false;
      if (filters.medicineId && medId !== filters.medicineId) return false;
      return true;
    };

    const forecasts = pipeline.stockoutForecasts.filter((f) => {
      if (!matchesPair(f.facilityId, f.medicineId)) return false;
      if (filters.riskLevel && f.risk.category !== filters.riskLevel) return false;
      return true;
    });

    const expiryRisks = pipeline.expiryRisks.filter((e) =>
      matchesPair(e.facilityId, e.medicineId)
    );

    const redistributions = pipeline.redistributionRecommendations.filter((r) => {
      if (filters.medicineId && r.medicineId !== filters.medicineId) return false;
      if (
        filters.facilityId &&
        r.sourceFacilityId !== filters.facilityId &&
        r.destinationFacilityId !== filters.facilityId
      ) {
        return false;
      }
      if (filters.riskLevel && r.priority !== filters.riskLevel) return false;
      return true;
    });

    const procurements = pipeline.procurementRecommendations.filter((p) => {
      if (!matchesPair(p.facilityId, p.medicineId)) return false;
      if (filters.riskLevel && p.priority !== filters.riskLevel) return false;
      return true;
    });

    const demandTrends = pipeline.demandTrends.filter((point) => {
      if (filters.startDate && point.date < filters.startDate) return false;
      if (filters.endDate && point.date > filters.endDate) return false;
      return true;
    });

    const auditTrail = pipeline.auditTrail
      .filter((a) => {
        if (!matchesPair(a.facilityId, a.medicineId)) return false;
        if (filters.riskLevel && a.calculatedRisk !== filters.riskLevel) return false;
        return true;
      })
      .map((a) => {
        const override = this.auditAiOverrides.get(`${a.decisionType}::${a.medicineId}::${a.facilityId}`);
        return override
          ? { ...a, aiExplanationStatus: override.status, aiSummary: override.summary }
          : a;
      });

    // Recompute scoped metrics cleanly if filters are applied, otherwise return full metrics
    const hasFilters = Boolean(
      filters.facilityId || filters.medicineId || filters.riskLevel
    );

    const metrics: DashboardMetrics = hasFilters
      ? {
          totalMedicines: new Set(forecasts.map((f) => f.medicineId)).size,
          totalFacilities: new Set(forecasts.map((f) => f.facilityId)).size,
          totalBatches: expiryRisks.length,
          totalUnitsInStock: forecasts.reduce((s, f) => s + f.currentStock, 0),
          criticalStockoutRisks: forecasts.filter((f) => f.risk.category === 'CRITICAL').length,
          highRiskMedicines: forecasts.filter((f) => f.risk.category === 'HIGH').length,
          moderateRiskMedicines: forecasts.filter((f) => f.risk.category === 'MODERATE').length,
          lowRiskMedicines: forecasts.filter((f) => f.risk.category === 'LOW').length,
          nearExpiryBatches: expiryRisks.filter(
            (e) =>
              e.expiryStatus === 'CRITICAL_EXPIRY' ||
              e.expiryStatus === 'HIGH_EXPIRY_RISK' ||
              e.expiryStatus === 'MODERATE_EXPIRY_RISK'
          ).length,
          expiredBatches: expiryRisks.filter((e) => e.expiryStatus === 'EXPIRED').length,
          estimatedWastageUnits: expiryRisks.reduce(
            (s, e) => s + e.potentialWastageQuantity,
            0
          ),
          estimatedWastageRiskInr: expiryRisks.reduce(
            (s, e) => s + e.potentialWastageValueInr,
            0
          ),
          recommendedTransfers: redistributions.length,
          pendingProcurementActions: procurements.length,
          estimatedStockoutEventsPrevented: new Set([
            ...redistributions.map((r) => `${r.destinationFacilityId}::${r.medicineId}`),
            ...procurements.map((p) => `${p.facilityId}::${p.medicineId}`),
          ]).size,
          estimatedUnitsSaved: redistributions.reduce(
            (s, r) => s + r.expectedImpact.unitsSavedFromExpiry,
            0
          ),
          estimatedEmergencyProcurementAvoidedInr:
            redistributions.reduce(
              (s, r) => s + r.expectedImpact.emergencyProcurementAvoidedInr,
              0
            ) +
            procurements.reduce(
              (s, p) => s + p.expectedImpact.emergencyProcurementAvoidedInr,
              0
            ),
          averageNetworkHealthScore: pipeline.metrics.averageNetworkHealthScore,
        }
      : pipeline.metrics;

    return {
      engineVersion: pipeline.engineVersion,
      generatedAt: pipeline.generatedAt,
      referenceDate: pipeline.referenceDate,
      scenarioName: pipeline.scenarioName,
      computationTimeMs: pipeline.computationTimeMs,
      metrics,
      criticalAlerts: forecasts
        .filter((f) => f.risk.category === 'CRITICAL' || f.risk.category === 'HIGH')
        .slice(0, 12),
      stockoutForecasts: forecasts,
      expiryRisks: expiryRisks.slice(0, 20),
      redistributionRecommendations: redistributions,
      procurementRecommendations: procurements,
      demandTrends,
      facilityHealth: pipeline.facilityHealth,
      recentDecisions: auditTrail.slice(0, 8),
    };
  }

  getInventoryView(query: {
    search?: string;
    facilityId?: string;
    medicineId?: string;
    riskLevel?: RiskLevel;
    expiryStatus?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }) {
    const pipeline = this.getPipeline();
    const facilityMap = new Map(this.dataset.facilities.map((f) => [f.id, f]));
    const medicineMap = new Map(this.dataset.medicines.map((m) => [m.id, m]));
    const forecastMap = new Map(
      pipeline.stockoutForecasts.map((f) => [`${f.facilityId}::${f.medicineId}`, f])
    );
    const expiryMap = new Map(pipeline.expiryRisks.map((e) => [e.batchId, e]));

    let rows = this.dataset.batches.map((batch) => {
      const facility = facilityMap.get(batch.facilityId);
      const medicine = medicineMap.get(batch.medicineId);
      const forecast = forecastMap.get(`${batch.facilityId}::${batch.medicineId}`);
      const expiry = expiryMap.get(batch.id);
      const dte = diffDaysUtc(batch.expiryDate, this.dataset.referenceDate) ?? -999;

      return {
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        facilityId: batch.facilityId,
        facilityName: facility?.name ?? 'Unknown Facility',
        medicineId: batch.medicineId,
        medicineName: medicine?.name ?? 'Unknown Medicine',
        medicineCategory: medicine?.category ?? 'General',
        unit: medicine?.unit ?? 'units',
        quantity: batch.quantity,
        expiryDate: batch.expiryDate,
        receivedDate: batch.receivedDate,
        daysToExpiry: dte,
        expiryStatus: expiry?.expiryStatus ?? 'SAFE',
        potentialWastageQuantity: expiry?.potentialWastageQuantity ?? 0,
        avgDailyConsumption: forecast?.forecastDailyDemand ?? 0,
        daysOfStockRemaining: forecast?.daysToStockout ?? null,
        riskLevel: forecast?.risk.category ?? 'LOW',
        riskScore: forecast?.risk.score ?? 0,
        supplierName: forecast?.supplierName ?? 'Unassigned',
        incomingQuantity: forecast?.incomingQuantity ?? 0,
      };
    });

    if (query.search) {
      const term = query.search.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.medicineName.toLowerCase().includes(term) ||
          r.medicineCategory.toLowerCase().includes(term) ||
          r.facilityName.toLowerCase().includes(term) ||
          r.batchNumber.toLowerCase().includes(term)
      );
    }
    if (query.facilityId) {
      rows = rows.filter((r) => r.facilityId === query.facilityId);
    }
    if (query.medicineId) {
      rows = rows.filter((r) => r.medicineId === query.medicineId);
    }
    if (query.riskLevel) {
      rows = rows.filter((r) => r.riskLevel === query.riskLevel);
    }
    if (query.expiryStatus) {
      rows = rows.filter((r) => r.expiryStatus === query.expiryStatus);
    }

    const sortBy = query.sortBy ?? 'riskScore';
    const dir = query.sortOrder === 'asc' ? 1 : -1;

    rows.sort((a, b) => {
      switch (sortBy) {
        case 'medicineName':
          return a.medicineName.localeCompare(b.medicineName) * dir;
        case 'facilityName':
          return a.facilityName.localeCompare(b.facilityName) * dir;
        case 'quantity':
          return (a.quantity - b.quantity) * dir;
        case 'daysToExpiry':
          return (a.daysToExpiry - b.daysToExpiry) * dir;
        case 'daysToStockout': {
          const da = a.daysOfStockRemaining ?? 9999;
          const db = b.daysOfStockRemaining ?? 9999;
          return (da - db) * dir;
        }
        case 'riskScore':
        default:
          return (a.riskScore - b.riskScore) * dir;
      }
    });

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const total = rows.length;
    const start = (page - 1) * pageSize;
    const items = rows.slice(start, start + pageSize);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  getNetworkMapData() {
    const pipeline = this.getPipeline();

    const facilityNodes = pipeline.facilityHealth.map((fh) => ({
      id: fh.facilityId,
      nodeType: 'facility' as const,
      name: fh.facilityName,
      facilityType: fh.facilityType,
      location: fh.location,
      latitude: fh.latitude,
      longitude: fh.longitude,
      healthStatus: fh.healthStatus,
      healthScore: fh.healthScore,
      criticalCount: fh.criticalCount,
      highCount: fh.highCount,
      nearExpiryCount: fh.nearExpiryCount,
      surplusCount: fh.surplusCount,
      criticalMedicines: pipeline.stockoutForecasts
        .filter((f) => f.facilityId === fh.facilityId && (f.risk.category === 'CRITICAL' || f.risk.category === 'HIGH'))
        .map((f) => ({
          medicineId: f.medicineId,
          medicineName: f.medicineName,
          daysToStockout: f.daysToStockout,
          riskCategory: f.risk.category,
          riskScore: f.risk.score,
        })),
      expiryRisks: pipeline.expiryRisks
        .filter((e) => e.facilityId === fh.facilityId && e.potentialWastageQuantity > 0)
        .slice(0, 5),
      pendingTransfers: pipeline.redistributionRecommendations.filter(
        (r) => r.sourceFacilityId === fh.facilityId || r.destinationFacilityId === fh.facilityId
      ),
      procurementRecommendations: pipeline.procurementRecommendations.filter(
        (p) => p.facilityId === fh.facilityId
      ),
    }));

    const supplierNodes = this.dataset.suppliers.map((sup, idx) => ({
      id: sup.id,
      nodeType: 'supplier' as const,
      name: sup.name,
      location: sup.location,
      leadTimeDays: sup.leadTimeDays,
      reliability: sup.reliability,
      medicineCount: sup.medicineIds.length,
      // Deterministic logical coordinates around network perimeter for visualization
      latitude: 20.15 - idx * 0.45,
      longitude: 72.35 + (idx % 2) * 1.75,
    }));

    const edges = [
      ...this.dataset.existingTransfers.map((t) => ({
        id: t.id,
        edgeType: 'existing_transfer' as const,
        sourceId: t.sourceFacilityId,
        targetId: t.destinationFacilityId,
        label: `In Transit: ${t.quantity} units (${t.transportDays}d)`,
        quantity: t.quantity,
        transportDays: t.transportDays,
        priority: 'MODERATE' as RiskLevel,
      })),
      ...pipeline.redistributionRecommendations.map((r) => ({
        id: r.id,
        edgeType: 'recommended_transfer' as const,
        sourceId: r.sourceFacilityId,
        targetId: r.destinationFacilityId,
        label: `Transfer ${r.recommendedQuantity} ${r.unit} ${r.medicineName} (${r.transportDays}d)`,
        quantity: r.recommendedQuantity,
        transportDays: r.transportDays,
        priority: r.priority,
      })),
      ...this.dataset.incomingShipments.map((inc) => ({
        id: inc.id,
        edgeType: 'supply_route' as const,
        sourceId: inc.supplierId,
        targetId: inc.facilityId,
        label: `Inbound Supply: ${inc.quantity} units`,
        quantity: inc.quantity,
        transportDays: calculateTransportDays(19.5, 72.5, 19.0, 72.8),
        priority: 'LOW' as RiskLevel,
      })),
    ];

    return {
      facilityNodes,
      supplierNodes,
      edges,
    };
  }

  runSimulation(input: SimulationInput): SimulationComparison {
    return runWhatIfSimulation(this.dataset, input);
  }

  getDisruptionScenarios() {
    return DISRUPTION_SCENARIOS;
  }

  async explainDecision(req: AiExplanationRequest): Promise<AiExplanationResult> {
    const pipeline = this.getPipeline();
    let facts: Record<string, string | number | boolean | null> = {};

    if (req.targetType === 'redistribution') {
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
        facts = {
          medicine: 'Network Inventory',
          facility: 'All Facilities',
          message: 'No active redistribution transfers required under current stock levels.',
        };
      } else {
        facts = {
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
    } else if (req.targetType === 'procurement') {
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
        facts = { medicine: 'All Medicines', facility: 'Network', recommendedOrder: 0 };
      } else {
        facts = {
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
    } else if (req.targetType === 'expiry') {
      const exp =
        (req.targetId
          ? pipeline.expiryRisks.find((e) => e.batchId === req.targetId)
          : undefined) ??
        pipeline.expiryRisks[0];

      facts = exp
        ? {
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
          }
        : { medicine: 'Network Batches', facility: 'All Facilities' };
    } else if (req.targetType === 'simulation' && req.simulationInput) {
      const sim = this.runSimulation(req.simulationInput);
      facts = {
        scenarioName: sim.scenarioName,
        demandChangePercent: sim.input.demandChangePercent,
        leadTimeDeltaDays: sim.input.supplierLeadTimeDeltaDays,
        criticalBefore: sim.before.metrics.criticalStockoutRisks,
        criticalAfter: sim.after.metrics.criticalStockoutRisks,
        transfersBefore: sim.before.metrics.recommendedTransfers,
        transfersAfter: sim.after.metrics.recommendedTransfers,
        additionalProcurementUnits: sim.delta.additionalProcurementUnits,
      };
    } else {
      const forecast =
        pipeline.stockoutForecasts.find(
          (f) =>
            (!req.facilityId || f.facilityId === req.facilityId) &&
            (!req.medicineId || f.medicineId === req.medicineId)
        ) ?? pipeline.stockoutForecasts[0];

      facts = forecast
        ? {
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
          }
        : { medicine: 'Network', facility: 'All' };
    }

    const result = await this.aiService.explain(req.targetType, facts);

    // Record status on matching audit entries if applicable
    if (req.facilityId && req.medicineId) {
      const decisionType =
        req.targetType === 'redistribution'
          ? 'REDISTRIBUTION'
          : req.targetType === 'procurement'
            ? 'PROCUREMENT'
            : 'EXPIRY_MITIGATION';
      this.auditAiOverrides.set(
        `${decisionType}::${req.medicineId}::${req.facilityId}`,
        { status: result.status, summary: result.headline }
      );
    }

    return result;
  }

  getAuditTrail() {
    const pipeline = this.getPipeline();
    return pipeline.auditTrail.map((a) => {
      const override = this.auditAiOverrides.get(
        `${a.decisionType}::${a.medicineId}::${a.facilityId}`
      );
      return override
        ? { ...a, aiExplanationStatus: override.status, aiSummary: override.summary }
        : a;
    });
  }

  getSystemHealth(): SystemHealth {
    return {
      status: 'healthy',
      apiStatus: 'online',
      intelligenceEngineStatus: 'operational',
      dataEngineStatus: 'operational',
      cacheStatus: this.cache.stats(),
      aiStatus: {
        geminiConfigured: this.aiService.isConfigured(),
        geminiLastStatus: this.aiService.getLastStatus(),
        fallbackAvailable: true,
      },
      engineVersion: '1.0.0',
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      scenarioLoaded: this.dataset.scenarioName,
    };
  }
}
