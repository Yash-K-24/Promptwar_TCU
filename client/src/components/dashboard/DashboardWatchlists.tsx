import type { DecisionAudit, ExpiryRiskItem, FacilityHealthSummary } from '../../types/api';
import { formatInr } from '../../utils/formatters';
import { ExpiryBadge } from '../StatusBadge';

interface DashboardWatchlistsProps {
  expiryRisks: ExpiryRiskItem[];
  facilityHealth: FacilityHealthSummary[];
  recentDecisions: DecisionAudit[];
}

export function DashboardWatchlists({
  expiryRisks,
  facilityHealth,
  recentDecisions,
}: DashboardWatchlistsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Expiry Risk */}
      <section
        aria-labelledby="expiry-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 id="expiry-heading" className="text-base font-bold text-slate-900">
          FEFO Expiry Risk Watchlist
        </h2>
        <ul className="mt-3 space-y-2.5">
          {expiryRisks
            .filter((e) => e.expiryStatus !== 'SAFE')
            .slice(0, 5)
            .map((exp) => (
              <li key={exp.batchId} className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {exp.medicineName} ({exp.batchNumber})
                  </span>
                  <ExpiryBadge status={exp.expiryStatus} daysToExpiry={exp.daysToExpiry} />
                </div>
                <p className="mt-1 text-slate-600">{exp.facilityName}</p>
                <p className="mt-1 font-medium text-slate-800">
                  Potential wastage: {exp.potentialWastageQuantity} {exp.unit} (
                  {formatInr(exp.potentialWastageValueInr)})
                </p>
              </li>
            ))}
        </ul>
      </section>

      {/* Network Health */}
      <section
        aria-labelledby="network-health-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 id="network-health-heading" className="text-base font-bold text-slate-900">
          Facility Network Health
        </h2>
        <ul className="mt-3 space-y-2.5">
          {facilityHealth.map((fh) => (
            <li
              key={fh.facilityId}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">{fh.facilityName}</p>
                <p className="text-slate-600">
                  Critical: {fh.criticalCount} · High: {fh.highCount} · Surplus: {fh.surplusCount}
                </p>
              </div>
              <div className="text-right">
                <span className="font-bold text-slate-900">{fh.healthScore}/100</span>
                <p className="text-[11px] font-semibold text-slate-600">
                  {fh.healthStatus.replaceAll('_', ' ')}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Recent AI Decisions */}
      <section
        aria-labelledby="recent-decisions-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 id="recent-decisions-heading" className="text-base font-bold text-slate-900">
          Recent Audited Decisions
        </h2>
        <ul className="mt-3 space-y-2.5">
          {recentDecisions.slice(0, 5).map((dec) => (
            <li key={dec.id} className="rounded-lg border border-slate-200 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-teal-900">{dec.id}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                  {dec.decisionType}
                </span>
              </div>
              <p className="mt-1 font-semibold text-slate-900">{dec.recommendation}</p>
              <p className="mt-1 text-slate-600">
                {dec.expectedImpact.summary} · AI: {dec.aiExplanationStatus}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
