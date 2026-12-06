import { Bot } from 'lucide-react';
import type { AiExplanationRequest, StockoutForecast } from '../../types/api';
import { formatDaysRemaining } from '../../utils/formatters';
import { EmptyState } from '../StateView';
import { RiskBadge } from '../StatusBadge';

interface CriticalAlertsTableProps {
  alerts: StockoutForecast[];
  onExplain: (req: AiExplanationRequest) => void;
}

export function CriticalAlertsTable({ alerts, onExplain }: CriticalAlertsTableProps) {
  return (
    <section
      aria-labelledby="critical-alerts-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="critical-alerts-heading" className="text-base font-bold text-slate-900">
            Critical & High Stockout Alerts
          </h2>
          <p className="text-xs text-slate-600">
            Prioritized by deterministic 0–100 stockout risk score and supplier lead-time gap
          </p>
        </div>
        <span className="text-xs font-semibold text-slate-700">
          Showing {alerts.length} alert(s)
        </span>
      </div>

      {alerts.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No critical stockout risks detected."
            description="All filtered facility-medicine pairs currently maintain coverage above high-risk thresholds."
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                <th className="py-2.5 pr-4">Medicine & Facility</th>
                <th className="py-2.5 pr-4">Stock / Demand</th>
                <th className="py-2.5 pr-4">Coverage vs Lead Time</th>
                <th className="py-2.5 pr-4">Risk & Confidence</th>
                <th className="py-2.5">Explain</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alerts.map((item) => (
                <tr key={`${item.facilityId}-${item.medicineId}`} className="align-top">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-slate-900">{item.medicineName}</p>
                    <p className="text-xs text-slate-600">{item.facilityName}</p>
                    {item.anomaly.detected ? (
                      <p className="mt-1 text-xs font-semibold text-red-800">
                        Anomaly: {item.anomaly.type.toUpperCase()} ({item.anomaly.observedValue}/day
                        vs {item.anomaly.expectedRange.min}–{item.anomaly.expectedRange.max})
                      </p>
                    ) : null}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">
                      {item.currentStock} {item.unit}
                    </p>
                    <p>
                      {item.forecastDailyDemand}/day ({item.demandTrend})
                    </p>
                    <p className="text-slate-500">Safety: {item.safetyStock}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">
                      {formatDaysRemaining(item.daysToStockout)}
                    </p>
                    <p>Lead time: {item.supplierLeadTimeDays} days</p>
                    {item.hasLeadTimeGap ? (
                      <p className="font-semibold text-red-800">
                        Gap: {item.leadTimeGapDays}d uncovered
                      </p>
                    ) : null}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="space-y-1">
                      <RiskBadge
                        level={item.risk.category}
                        suffix={
                          item.daysToStockout !== null
                            ? `${item.daysToStockout}d (${item.risk.score}/100)`
                            : `${item.risk.score}/100`
                        }
                      />
                      <p className="text-[11px] text-slate-600">
                        Confidence: {item.confidence.level} ({item.confidence.historyDaysCount}d)
                      </p>
                    </div>
                  </td>
                  <td className="py-3">
                    <button
                      type="button"
                      onClick={() =>
                        onExplain({
                          targetType: 'stockout',
                          facilityId: item.facilityId,
                          medicineId: item.medicineId,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Bot className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                      Explain
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
