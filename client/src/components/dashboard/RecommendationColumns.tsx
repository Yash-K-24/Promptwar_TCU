import { Bot } from 'lucide-react';
import type {
  AiExplanationRequest,
  ProcurementRecommendation,
  RedistributionRecommendation,
} from '../../types/api';
import { formatInr } from '../../utils/formatters';
import { EmptyState } from '../StateView';
import { RiskBadge } from '../StatusBadge';

interface RecommendationColumnsProps {
  redistributions: RedistributionRecommendation[];
  procurements: ProcurementRecommendation[];
  onExplain: (req: AiExplanationRequest) => void;
}

export function RecommendationColumns({
  redistributions,
  procurements,
  onExplain,
}: RecommendationColumnsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* Redistribution */}
      <section
        aria-labelledby="redistribution-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 id="redistribution-heading" className="text-base font-bold text-slate-900">
          Smart Redistribution Recommendations
        </h2>
        <p className="text-xs text-slate-600">
          FEFO-aware transfers preserving source safety stock and beating supplier lead times
        </p>

        {redistributions.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No redistribution transfers needed"
              description="No feasible surplus-to-shortage transfers match current filter criteria."
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {redistributions.slice(0, 5).map((rec) => (
              <li key={rec.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    ACTION: Transfer {rec.recommendedQuantity} {rec.unit} of {rec.medicineName}
                  </p>
                  <RiskBadge level={rec.priority} suffix={`Score ${rec.score}/100`} />
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  <span className="font-semibold">Route:</span> {rec.sourceFacilityName} →{' '}
                  {rec.destinationFacilityName} ({rec.transportDays}d transit)
                </p>
                <p className="mt-1 text-xs text-slate-700">
                  <span className="font-semibold">Reason & Evidence:</span> {rec.reasons[0]} Source
                  retains safety reserve ({rec.sourceSafetyStock} {rec.unit}).
                </p>
                <p className="mt-1 text-xs font-medium text-teal-900">
                  <span className="font-semibold">Impact:</span> {rec.expectedImpact.summary}
                </p>
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onExplain({
                        targetType: 'redistribution',
                        targetId: rec.id,
                        facilityId: rec.destinationFacilityId,
                        medicineId: rec.medicineId,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Bot className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Explain Transfer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Procurement */}
      <section
        aria-labelledby="procurement-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 id="procurement-heading" className="text-base font-bold text-slate-900">
          Intelligent Procurement Recommendations
        </h2>
        <p className="text-xs text-slate-600">
          Triggered only for net deficits remaining after incoming shipments and inbound transfers
        </p>

        {procurements.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No pending procurement actions"
              description="Stock levels are above reorder points for the selected filters."
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {procurements.slice(0, 5).map((proc) => (
              <li key={proc.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    ACTION: Order {proc.recommendedQuantity} {proc.unit} of {proc.medicineName}
                  </p>
                  <RiskBadge
                    level={proc.priority}
                    suffix={proc.suggestedOrderTiming.replaceAll('_', ' ')}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-700">
                  <span className="font-semibold">Evidence:</span> {proc.facilityName} · On hand:{' '}
                  {proc.currentStock}, Inbound transfer: {proc.inboundTransferQuantity} · Supplier:{' '}
                  {proc.supplierName} ({proc.leadTimeDays}d) · Est.{' '}
                  {formatInr(proc.estimatedCostInr)}
                </p>
                {proc.replenishmentGapDetected ? (
                  <p className="mt-1 text-xs font-semibold text-red-800">
                    Reason: Replenishment Gap Detected — coverage is shorter than supplier lead
                    time.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-700">
                    <span className="font-semibold">Impact:</span> {proc.expectedImpact.summary}
                  </p>
                )}
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onExplain({
                        targetType: 'procurement',
                        targetId: proc.id,
                        facilityId: proc.facilityId,
                        medicineId: proc.medicineId,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Bot className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Explain Order
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
