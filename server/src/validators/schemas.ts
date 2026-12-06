import { z } from 'zod';

export const RiskLevelSchema = z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']);

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const IdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier format');

export const DashboardQuerySchema = z.object({
  facilityId: IdSchema.optional(),
  medicineId: IdSchema.optional(),
  riskLevel: RiskLevelSchema.optional(),
  startDate: IsoDateSchema.optional(),
  endDate: IsoDateSchema.optional(),
});

export const InventoryQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  facilityId: IdSchema.optional(),
  medicineId: IdSchema.optional(),
  riskLevel: RiskLevelSchema.optional(),
  expiryStatus: z
    .enum(['EXPIRED', 'CRITICAL_EXPIRY', 'HIGH_EXPIRY_RISK', 'MODERATE_EXPIRY_RISK', 'SAFE'])
    .optional(),
  sortBy: z
    .enum([
      'medicineName',
      'facilityName',
      'quantity',
      'daysToExpiry',
      'daysToStockout',
      'riskScore',
    ])
    .optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

export const SimulationInputSchema = z.object({
  demandChangePercent: z.number().finite().min(-80).max(300),
  supplierLeadTimeDeltaDays: z.number().int().min(-10).max(30),
  inventoryReductionPercent: z.number().finite().min(0).max(100),
  expiryAccelerationDays: z.number().int().min(0).max(180),
  facilityId: IdSchema.optional(),
  medicineId: IdSchema.optional(),
  supplyDisruptionActive: z.boolean().optional(),
  scenarioPresetId: IdSchema.optional(),
});

export const DemoLoadSchema = z.object({
  scenario: z.enum(['default', 'critical-supply']).default('default'),
});

export const AiExplainSchema = z.object({
  targetType: z.enum(['stockout', 'redistribution', 'procurement', 'expiry', 'simulation']),
  targetId: IdSchema.optional(),
  facilityId: IdSchema.optional(),
  medicineId: IdSchema.optional(),
  simulationInput: SimulationInputSchema.optional(),
});

export const PositiveBatchInputSchema = z.object({
  id: IdSchema,
  facilityId: IdSchema,
  medicineId: IdSchema,
  batchNumber: z.string().trim().min(1).max(40),
  quantity: z.number().finite().nonnegative(),
  expiryDate: IsoDateSchema,
  receivedDate: IsoDateSchema,
});
