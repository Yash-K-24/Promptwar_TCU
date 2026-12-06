import { GeminiExplanationService } from '../ai/geminiService.js';
import { SnapshotCache } from '../cache/snapshotCache.js';
import { buildCriticalSupplyScenarioDataset, buildDemoDataset } from '../data/demoDataset.js';
import { runIntelligencePipeline } from '../engines/pipelineEngine.js';
import { DISRUPTION_SCENARIOS, runWhatIfSimulation } from '../engines/simulationEngine.js';
import type {
  AiExplanationRequest,
  AiExplanationResult,
  DecisionAudit,
  Facility,
  IntelligencePipelineResult,
  Medicine,
  SimulationComparison,
  SimulationInput,
  SupplyChainDataset,
  SystemHealth,
} from '../types/domain.js';
import { buildVerifiedFactsForExplanation } from './aiFactsBuilder.js';
import { buildFilteredDashboard, type DashboardFilters } from './dashboardFilterService.js';
import { queryInventoryBatches, type InventoryQueryParams } from './inventoryQueryService.js';
import { buildNetworkTopology } from './networkTopologyService.js';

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
      scenario === 'critical-supply' ? buildCriticalSupplyScenarioDataset() : buildDemoDataset();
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

  getFilteredDashboard(filters: DashboardFilters) {
    return buildFilteredDashboard(this.getPipeline(), filters, this.auditAiOverrides);
  }

  getInventoryView(query: InventoryQueryParams) {
    return queryInventoryBatches(this.dataset, this.getPipeline(), query);
  }

  getNetworkMapData() {
    return buildNetworkTopology(this.dataset, this.getPipeline());
  }

  runSimulation(input: SimulationInput): SimulationComparison {
    return runWhatIfSimulation(this.dataset, input);
  }

  getDisruptionScenarios() {
    return DISRUPTION_SCENARIOS;
  }

  async explainDecision(req: AiExplanationRequest): Promise<AiExplanationResult> {
    const pipeline = this.getPipeline();
    const facts = buildVerifiedFactsForExplanation(req, pipeline, (input) =>
      this.runSimulation(input)
    );
    const result = await this.aiService.explain(req.targetType, facts);

    if (req.facilityId && req.medicineId) {
      const decisionType =
        req.targetType === 'redistribution'
          ? 'REDISTRIBUTION'
          : req.targetType === 'procurement'
            ? 'PROCUREMENT'
            : 'EXPIRY_MITIGATION';
      this.auditAiOverrides.set(`${decisionType}::${req.medicineId}::${req.facilityId}`, {
        status: result.status,
        summary: result.headline,
      });
    }

    return result;
  }

  getAuditTrail(): DecisionAudit[] {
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
