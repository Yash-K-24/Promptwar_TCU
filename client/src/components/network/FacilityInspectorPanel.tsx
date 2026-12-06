import { Building2, Truck } from 'lucide-react';
import type { NetworkFacilityNode } from '../../types/api';
import { formatDaysRemaining } from '../../utils/formatters';
import { RiskBadge } from '../StatusBadge';

export function FacilityInspectorPanel({ facility }: { facility: NetworkFacilityNode }) {
  return (
    <aside
      aria-label="Selected Facility Details"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-start gap-2.5 border-b border-slate-200 pb-3">
        <Building2 className="mt-0.5 h-5 w-5 text-teal-800" aria-hidden="true" />
        <div>
          <h2 className="text-base font-bold text-slate-900">{facility.name}</h2>
          <p className="text-xs text-slate-600">
            {facility.location} · Score {facility.healthScore}/100 (
            {facility.healthStatus.replaceAll('_', ' ')})
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4 text-xs">
        <div>
          <h3 className="font-bold uppercase tracking-wide text-slate-700">
            Critical & High-Risk Medicines ({facility.criticalMedicines.length})
          </h3>
          {facility.criticalMedicines.length === 0 ? (
            <p className="mt-1 text-slate-600">No critical or high-risk shortages here.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {facility.criticalMedicines.map((cm) => (
                <li
                  key={cm.medicineId}
                  className="flex items-center justify-between gap-2 rounded-md border border-slate-200 p-2"
                >
                  <span className="font-semibold text-slate-900">{cm.medicineName}</span>
                  <RiskBadge
                    level={cm.riskCategory}
                    suffix={formatDaysRemaining(cm.daysToStockout)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-bold uppercase tracking-wide text-slate-700">
            Expiry Risks ({facility.expiryRisks.length})
          </h3>
          {facility.expiryRisks.length === 0 ? (
            <p className="mt-1 text-slate-600">No near-expiry wastage risks at this facility.</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {facility.expiryRisks.map((er) => (
                <li
                  key={er.batchId}
                  className="rounded-md border border-amber-200 bg-amber-50/60 p-2"
                >
                  <span className="font-semibold text-slate-900">
                    {er.medicineName} ({er.batchNumber})
                  </span>
                  <p className="text-slate-700">
                    {er.potentialWastageQuantity} {er.unit} at risk ({er.daysToExpiry}d left)
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="flex items-center gap-1 font-bold uppercase tracking-wide text-slate-700">
            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
            Transfer Corridors ({facility.pendingTransfers.length})
          </h3>
          {facility.pendingTransfers.length === 0 ? (
            <p className="mt-1 text-slate-600">No pending recommended transfers.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {facility.pendingTransfers.map((trf) => (
                <li key={trf.id} className="rounded-md border border-teal-200 bg-teal-50/50 p-2">
                  <p className="font-semibold text-slate-900">
                    {trf.medicineName}: {trf.recommendedQuantity} {trf.unit}
                  </p>
                  <p className="text-slate-700">
                    {trf.sourceFacilityId === facility.id
                      ? `Outbound to ${trf.destinationFacilityName}`
                      : `Inbound from ${trf.sourceFacilityName}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-bold uppercase tracking-wide text-slate-700">
            Procurement Actions ({facility.procurementRecommendations.length})
          </h3>
          {facility.procurementRecommendations.length === 0 ? (
            <p className="mt-1 text-slate-600">No procurement orders pending.</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {facility.procurementRecommendations.map((p) => (
                <li key={p.id} className="rounded-md border border-slate-200 p-2">
                  <span className="font-semibold text-slate-900">
                    {p.medicineName}: Order {p.recommendedQuantity} {p.unit}
                  </span>
                  <p className="text-slate-600">
                    {p.suggestedOrderTiming.replaceAll('_', ' ')} · {p.supplierName}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
