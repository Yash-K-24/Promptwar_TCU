import type { Request, RequestHandler, Response } from 'express';
import { Router } from 'express';
import type { SupplyIntelligenceService } from '../services/supplyService.js';
import {
  AiExplainSchema,
  DashboardQuerySchema,
  DemoLoadSchema,
  InventoryQuerySchema,
  SimulationInputSchema,
} from '../validators/schemas.js';

export function createApiRouter(
  service: SupplyIntelligenceService,
  expensiveLimiter: RequestHandler
): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json(service.getSystemHealth());
  });

  router.get('/dashboard', (req: Request, res: Response) => {
    const parsed = DashboardQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid dashboard query parameters',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    res.json(service.getFilteredDashboard(parsed.data));
  });

  router.get('/facilities', (_req: Request, res: Response) => {
    res.json({ items: service.getFacilities() });
  });

  router.get('/medicines', (_req: Request, res: Response) => {
    res.json({ items: service.getMedicines() });
  });

  router.get('/inventory', (req: Request, res: Response) => {
    const parsed = InventoryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid inventory query parameters',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    res.json(service.getInventoryView(parsed.data));
  });

  router.get('/forecast/stockouts', (_req: Request, res: Response) => {
    const pipeline = service.getPipeline();
    res.json({
      referenceDate: pipeline.referenceDate,
      scenarioName: pipeline.scenarioName,
      items: pipeline.stockoutForecasts,
    });
  });

  router.get('/expiry/risks', (_req: Request, res: Response) => {
    const pipeline = service.getPipeline();
    res.json({
      referenceDate: pipeline.referenceDate,
      scenarioName: pipeline.scenarioName,
      items: pipeline.expiryRisks,
    });
  });

  router.get('/redistribution/recommendations', (_req: Request, res: Response) => {
    const pipeline = service.getPipeline();
    res.json({
      referenceDate: pipeline.referenceDate,
      scenarioName: pipeline.scenarioName,
      items: pipeline.redistributionRecommendations,
    });
  });

  router.get('/procurement/recommendations', (_req: Request, res: Response) => {
    const pipeline = service.getPipeline();
    res.json({
      referenceDate: pipeline.referenceDate,
      scenarioName: pipeline.scenarioName,
      items: pipeline.procurementRecommendations,
    });
  });

  router.get('/network', (_req: Request, res: Response) => {
    res.json(service.getNetworkMapData());
  });

  router.get('/simulation/presets', (_req: Request, res: Response) => {
    res.json({ items: service.getDisruptionScenarios() });
  });

  router.post('/simulation/run', expensiveLimiter, (req: Request, res: Response) => {
    const parsed = SimulationInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid simulation input parameters',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    res.json(service.runSimulation(parsed.data));
  });

  router.post('/demo/load', (req: Request, res: Response) => {
    const parsed = DemoLoadSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid demo scenario request',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const pipeline = service.loadScenario(parsed.data.scenario);
    res.json({
      message: `Loaded scenario: ${pipeline.scenarioName}`,
      scenarioName: pipeline.scenarioName,
      metrics: pipeline.metrics,
      computationTimeMs: pipeline.computationTimeMs,
    });
  });

  router.post('/ai/explain', expensiveLimiter, async (req: Request, res: Response) => {
    const parsed = AiExplainSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid AI explanation request',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const explanation = await service.explainDecision(parsed.data);
    res.json(explanation);
  });

  router.get('/audit', (_req: Request, res: Response) => {
    res.json({ items: service.getAuditTrail() });
  });

  return router;
}
