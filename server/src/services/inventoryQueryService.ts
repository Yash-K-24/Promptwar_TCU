import type {
  ExpiryStatus,
  IntelligencePipelineResult,
  RiskLevel,
  SupplyChainDataset,
} from '../types/domain.js';
import { diffDaysUtc } from '../utils/dateUtils.js';

export interface InventoryQueryParams {
  search?: string;
  facilityId?: string;
  medicineId?: string;
  riskLevel?: RiskLevel;
  expiryStatus?: ExpiryStatus;
  sortBy?:
    'medicineName' | 'facilityName' | 'quantity' | 'daysToExpiry' | 'daysToStockout' | 'riskScore';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function queryInventoryBatches(
  dataset: SupplyChainDataset,
  pipeline: IntelligencePipelineResult,
  query: InventoryQueryParams
) {
  const facilityMap = new Map(dataset.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(dataset.medicines.map((m) => [m.id, m]));
  const forecastMap = new Map(
    pipeline.stockoutForecasts.map((f) => [`${f.facilityId}::${f.medicineId}`, f])
  );
  const expiryMap = new Map(pipeline.expiryRisks.map((e) => [e.batchId, e]));

  let rows = dataset.batches.map((batch) => {
    const facility = facilityMap.get(batch.facilityId);
    const medicine = medicineMap.get(batch.medicineId);
    const forecast = forecastMap.get(`${batch.facilityId}::${batch.medicineId}`);
    const expiry = expiryMap.get(batch.id);
    const daysToExpiry = diffDaysUtc(batch.expiryDate, dataset.referenceDate) ?? -999;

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
      daysToExpiry,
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
  if (query.facilityId) rows = rows.filter((r) => r.facilityId === query.facilityId);
  if (query.medicineId) rows = rows.filter((r) => r.medicineId === query.medicineId);
  if (query.riskLevel) rows = rows.filter((r) => r.riskLevel === query.riskLevel);
  if (query.expiryStatus) rows = rows.filter((r) => r.expiryStatus === query.expiryStatus);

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

  return {
    items: rows.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
