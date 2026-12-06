import type { IntelligencePipelineResult, RiskLevel, SupplyChainDataset } from '../types/domain.js';
import { calculateTransportDays } from '../utils/mathUtils.js';

export function buildNetworkTopology(
  dataset: SupplyChainDataset,
  pipeline: IntelligencePipelineResult
) {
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
      .filter(
        (f) =>
          f.facilityId === fh.facilityId &&
          (f.risk.category === 'CRITICAL' || f.risk.category === 'HIGH')
      )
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

  const supplierNodes = dataset.suppliers.map((sup, idx) => ({
    id: sup.id,
    nodeType: 'supplier' as const,
    name: sup.name,
    location: sup.location,
    leadTimeDays: sup.leadTimeDays,
    reliability: sup.reliability,
    medicineCount: sup.medicineIds.length,
    latitude: 20.15 - idx * 0.45,
    longitude: 72.35 + (idx % 2) * 1.75,
  }));

  const edges = [
    ...dataset.existingTransfers.map((t) => ({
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
    ...dataset.incomingShipments.map((inc) => ({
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

  return { facilityNodes, supplierNodes, edges };
}
