import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, Cpu, Server, ShieldCheck } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { RiskBadge } from '../components/StatusBadge';
import { apiClient } from '../services/apiClient';
import type { DecisionAudit, SystemHealth } from '../types/api';

export function AuditAndHealthPage({ refreshSignal }: { refreshSignal: number }) {
  const [audits, setAudits] = useState<DecisionAudit[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [auditRes, healthRes] = await Promise.all([
        apiClient.getAuditTrail(),
        apiClient.getHealth(),
      ]);
      setAudits(auditRes.items);
      setHealth(healthRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit trail and health.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshSignal]);

  if (loading && !health) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const filteredAudits = typeFilter ? audits.filter((a) => a.decisionType === typeFilter) : audits;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          AI Decision Audit Trail & System Health
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Verifiable decision provenance, deterministic evidence logs, and live platform
          diagnostics.
        </p>
      </div>

      {/* System Health (Module 18) */}
      {health ? (
        <section
          aria-labelledby="sys-health-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-teal-800" aria-hidden="true" />
              <h2 id="sys-health-heading" className="text-base font-bold text-slate-900">
                Platform System Health
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {health.status.toUpperCase()} · Engine v{health.engineVersion}
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <dt className="text-slate-500">REST API</dt>
              <dd className="mt-1 font-bold text-slate-900">{health.apiStatus.toUpperCase()}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Intelligence Engine</dt>
              <dd className="mt-1 font-bold text-slate-900">
                {health.intelligenceEngineStatus.toUpperCase()}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Data Engine</dt>
              <dd className="mt-1 font-bold text-slate-900">
                {health.dataEngineStatus.toUpperCase()}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Snapshot Cache</dt>
              <dd className="mt-1 font-bold text-slate-900">
                {health.cacheStatus.entries} entry ({health.cacheStatus.hits} hits /{' '}
                {health.cacheStatus.misses} misses)
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Gemini AI Layer</dt>
              <dd className="mt-1 font-bold text-slate-900">
                {health.aiStatus.geminiConfigured ? 'Configured (Server-Side)' : 'Not Configured'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Deterministic Fallback</dt>
              <dd className="mt-1 font-bold text-teal-900">
                {health.aiStatus.fallbackAvailable ? 'READY & ACTIVE' : 'Unavailable'}
              </dd>
            </div>
          </dl>

          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Active Dataset: <span className="font-semibold">{health.scenarioLoaded}</span> · Zero
            patient identifiers (PHI) stored.
          </p>
        </section>
      ) : null}

      {/* Audit Trail (Module 14) */}
      <section
        aria-labelledby="audit-trail-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-teal-800" aria-hidden="true" />
            <h2 id="audit-trail-heading" className="text-base font-bold text-slate-900">
              Audited Decision Records ({filteredAudits.length})
            </h2>
          </div>

          <div>
            <label htmlFor="audit-type-filter" className="sr-only">
              Filter audit records by decision type
            </label>
            <select
              id="audit-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="">All Decision Types</option>
              <option value="REDISTRIBUTION">Redistribution</option>
              <option value="PROCUREMENT">Procurement</option>
              <option value="EXPIRY_MITIGATION">Expiry Mitigation</option>
            </select>
          </div>
        </div>

        {filteredAudits.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No audit records match filter"
              description="Clear the decision type filter to inspect all audited recommendations."
            />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredAudits.map((record) => (
              <article
                key={record.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-teal-900">{record.id}</span>
                    <span className="rounded bg-slate-200 px-2 py-0.5 font-semibold text-slate-800">
                      {record.decisionType}
                    </span>
                    <span className="font-bold text-slate-900">
                      {record.medicineName} · {record.facilityName}
                    </span>
                  </div>
                  <RiskBadge
                    level={record.calculatedRisk}
                    suffix={`Score ${record.riskScore}/100`}
                  />
                </div>

                <p className="mt-2 text-sm font-semibold text-slate-900">{record.recommendation}</p>
                <p className="mt-1 text-slate-700">
                  <span className="font-semibold">Trigger:</span> {record.trigger}
                </p>
                <p className="mt-1 text-teal-900">
                  <span className="font-semibold">Expected Impact:</span>{' '}
                  {record.expectedImpact.summary}
                </p>

                <dl className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-4">
                  {Object.entries(record.evidence).map(([key, value]) => (
                    <div key={key}>
                      <dt className="text-[11px] text-slate-500">{key}</dt>
                      <dd className="font-semibold text-slate-900">
                        {value === null ? 'N/A' : String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                    Engine v{record.engineVersion} · Timestamp {record.timestamp}
                  </span>
                  <span className="font-semibold">
                    AI Explanation: {record.aiExplanationStatus.toUpperCase()}
                    {record.aiSummary ? ` — ${record.aiSummary}` : ''}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
