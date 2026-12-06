import { describe, expect, it } from 'vitest';
import {
  AiExplainSchema,
  DashboardQuerySchema,
  DemoLoadSchema,
  InventoryQuerySchema,
  PositiveBatchInputSchema,
  SimulationInputSchema,
} from '../../server/src/validators/schemas.js';

describe('Zod Request & Domain Validators', () => {
  it('accepts valid dashboard and inventory queries', () => {
    expect(
      DashboardQuerySchema.safeParse({
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        riskLevel: 'CRITICAL',
        startDate: '2026-11-01',
        endDate: '2026-12-06',
      }).success
    ).toBe(true);

    expect(
      InventoryQuerySchema.safeParse({
        search: 'Amoxicillin',
        page: '2',
        pageSize: '20',
        sortBy: 'daysToExpiry',
        sortOrder: 'asc',
      }).success
    ).toBe(true);
  });

  it('rejects invalid IDs, malformed dates, negative quantities, and out-of-range simulation inputs', () => {
    expect(
      DashboardQuerySchema.safeParse({ facilityId: 'fac a; DROP TABLE' }).success
    ).toBe(false);

    expect(
      DashboardQuerySchema.safeParse({ startDate: '12/06/2026' }).success
    ).toBe(false);

    expect(
      PositiveBatchInputSchema.safeParse({
        id: 'bat-1',
        facilityId: 'fac-a',
        medicineId: 'med-amox',
        batchNumber: 'AMX-1',
        quantity: -5,
        expiryDate: '2027-01-01',
        receivedDate: '2026-01-01',
      }).success
    ).toBe(false);

    expect(
      SimulationInputSchema.safeParse({
        demandChangePercent: 9999,
        supplierLeadTimeDeltaDays: 0,
        inventoryReductionPercent: 0,
        expiryAccelerationDays: 0,
      }).success
    ).toBe(false);

    expect(AiExplainSchema.safeParse({}).success).toBe(false);
    expect(DemoLoadSchema.safeParse({ scenario: 'unknown' }).success).toBe(false);
  });
});
