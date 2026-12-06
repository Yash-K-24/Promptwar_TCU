import { useEffect } from 'react';
import { Bot, X } from 'lucide-react';
import type { AiExplanationRequest, InventoryRow, StockoutForecast } from '../../types/api';
import { formatDaysRemaining } from '../../utils/formatters';
import { ExpiryBadge, RiskBadge } from '../StatusBadge';

interface MedicineIntelligenceModalProps {
  row: InventoryRow | null;
  forecast?: StockoutForecast;
  onClose: () => void;
  onExplain: (req: AiExplanationRequest) => void;
}

export function MedicineIntelligenceModal({
  row,
  forecast,
  onClose,
  onExplain,
}: MedicineIntelligenceModalProps) {
  useEffect(() => {
    if (!row) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [row, onClose]);

  if (!row) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="med-detail-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 id="med-detail-title" className="text-lg font-bold text-slate-900">
              {row.medicineName} — Intelligence Profile
            </h2>
            <p className="text-xs text-slate-600">
              {row.facilityName} · Batch {row.batchNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close medicine intelligence dialog"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {forecast ? (
          <div className="mt-4 space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <RiskBadge
                level={forecast.risk.category}
                suffix={`Score ${forecast.risk.score}/100`}
              />
              <ExpiryBadge status={row.expiryStatus} daysToExpiry={row.daysToExpiry} />
              <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                Confidence: {forecast.confidence.level} ({forecast.confidence.historyDaysCount}d)
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-slate-500">Usable Stock</dt>
                <dd className="font-bold text-slate-900">
                  {forecast.currentStock} {forecast.unit}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">7d / 30d / 90d Avg</dt>
                <dd className="font-bold text-slate-900">
                  {forecast.avg7Day} / {forecast.avg30Day} / {forecast.avg90Day}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Safety / Reorder Pt</dt>
                <dd className="font-bold text-slate-900">
                  {forecast.safetyStock} / {forecast.reorderPoint}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Coverage / Lead Time</dt>
                <dd className="font-bold text-slate-900">
                  {formatDaysRemaining(forecast.daysToStockout)} vs {forecast.supplierLeadTimeDays}d
                </dd>
              </div>
            </dl>

            {forecast.anomaly.detected ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-950">
                <p className="font-bold">
                  Demand Anomaly Detected ({forecast.anomaly.type.toUpperCase()})
                </p>
                <p className="mt-1">{forecast.anomaly.impactOnPrediction}</p>
              </div>
            ) : null}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Risk Score Contributing Factors
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {forecast.risk.contributingFactors.map((factor) => (
                  <li
                    key={factor.name}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{factor.name}</span>
                      <p className="text-slate-600">{factor.detail}</p>
                    </div>
                    <span className="shrink-0 font-bold text-slate-900">
                      {factor.points}/{factor.maxPoints}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Data Quality Reasoning
              </h3>
              <ul className="mt-1 list-disc pl-5 text-xs text-slate-700">
                {forecast.confidence.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  onExplain({
                    targetType: 'stockout',
                    facilityId: row.facilityId,
                    medicineId: row.medicineId,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-900"
              >
                <Bot className="h-4 w-4" aria-hidden="true" />
                Explain with Decision Intelligence
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
