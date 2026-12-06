import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../server/src/app.js';

describe('MediFlow AI REST API', () => {
  it('returns system health without exposing secrets', async () => {
    const { app } = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.aiStatus.fallbackAvailable).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('GEMINI_API_KEY');
  });

  it('serves live computed dashboard metrics and supports filters', async () => {
    const { app } = createApp();
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.metrics.totalFacilities).toBe(6);
    expect(res.body.metrics.totalMedicines).toBe(22);
    expect(res.body.criticalAlerts.length).toBeGreaterThan(0);

    const filtered = await request(app).get('/api/dashboard?facilityId=fac-a&riskLevel=CRITICAL');
    expect(filtered.status).toBe(200);
    expect(filtered.body.stockoutForecasts.every((f: { facilityId: string }) => f.facilityId === 'fac-a')).toBe(true);
  });

  it('validates query parameters and returns 400 on malformed input', async () => {
    const { app } = createApp();
    const badDashboard = await request(app).get('/api/dashboard?facilityId=invalid;id');
    expect(badDashboard.status).toBe(400);

    const badInventory = await request(app).get('/api/inventory?page=-5');
    expect(badInventory.status).toBe(400);

    const badSim = await request(app).post('/api/simulation/run').send({
      demandChangePercent: 5000,
      supplierLeadTimeDeltaDays: 0,
      inventoryReductionPercent: 0,
      expiryAccelerationDays: 0,
    });
    expect(badSim.status).toBe(400);
  });

  it('loads the Critical Supply Evaluation Scenario and exercises all endpoints', async () => {
    const { app } = createApp();

    const loadRes = await request(app)
      .post('/api/demo/load')
      .send({ scenario: 'critical-supply' });
    expect(loadRes.status).toBe(200);
    expect(loadRes.body.scenarioName).toContain('Critical Supply');

    const [stockouts, expiry, transfers, procurement, network, audit] = await Promise.all([
      request(app).get('/api/forecast/stockouts'),
      request(app).get('/api/expiry/risks'),
      request(app).get('/api/redistribution/recommendations'),
      request(app).get('/api/procurement/recommendations'),
      request(app).get('/api/network'),
      request(app).get('/api/audit'),
    ]);

    expect(stockouts.status).toBe(200);
    expect(expiry.status).toBe(200);
    expect(transfers.status).toBe(200);
    expect(procurement.status).toBe(200);
    expect(network.status).toBe(200);
    expect(audit.status).toBe(200);

    expect(transfers.body.items.length).toBeGreaterThan(0);
    expect(procurement.body.items.length).toBeGreaterThan(0);
    expect(audit.body.items.length).toBeGreaterThan(0);
  });

  it('runs what-if simulations and AI explanation with deterministic fallback', async () => {
    const { app } = createApp();

    const simRes = await request(app).post('/api/simulation/run').send({
      demandChangePercent: 35,
      supplierLeadTimeDeltaDays: 5,
      inventoryReductionPercent: 0,
      expiryAccelerationDays: 0,
    });
    expect(simRes.status).toBe(200);
    expect(simRes.body.before).toBeDefined();
    expect(simRes.body.after).toBeDefined();

    const explainRes = await request(app).post('/api/ai/explain').send({
      targetType: 'redistribution',
      facilityId: 'fac-a',
      medicineId: 'med-amox',
    });
    expect(explainRes.status).toBe(200);
    expect(['generated', 'fallback']).toContain(explainRes.body.status);
    expect(explainRes.body.explanation.length).toBeGreaterThan(10);
  });
});
