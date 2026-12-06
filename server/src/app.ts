import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { configureSecurityMiddleware, safeErrorHandler } from './middleware/security.js';
import { createApiRouter } from './routes/apiRoutes.js';
import { SupplyIntelligenceService } from './services/supplyService.js';

export function createApp(service?: SupplyIntelligenceService) {
  const app = express();
  const supplyService = service ?? new SupplyIntelligenceService();
  const security = configureSecurityMiddleware();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(security.helmetMiddleware);
  app.use(security.corsMiddleware);
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', security.generalApiLimiter);

  app.use('/api', createApiRouter(supplyService, security.expensiveEndpointLimiter));

  // Unknown API route handler (avoid falling through to SPA HTML for /api/*)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Serve built client static assets in production if present
  const clientDistDir = path.resolve(process.cwd(), 'dist/client');
  if (existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use(safeErrorHandler);

  return { app, service: supplyService };
}
