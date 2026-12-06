import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Bot, Clock, ShoppingCart } from 'lucide-react';
import { AiExplanationDrawer } from '../components/AiExplanationDrawer';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { ExpiryBadge, RiskBadge } from '../components/StatusBadge';
import { useAiExplanation } from '../hooks/useAiExplanation';
import { apiClient } from '../services/apiClient';
import type {
  ExpiryRiskItem,
  ProcurementRecommendation,
  RedistributionRecommendation,
} from '../types/api';
import { formatDaysRemaining, formatInr } from '../utils/formatters';

export function LogisticsPage({ refreshSignal }: { refreshSignal: number }) {
  const [transfers, setTransfers] = useState<RedistributionRecommendation[]>([]);
  const [procurements, setProcurements] = useState<ProcurementRecommendation[]>([]);
  const [expiry, setExpiry] = useState<ExpiryRiskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ai = useAiExplanation();

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, pRes, eRes] = await Promise.all([
        apiClient.getRedistributions(),
        apiClient.getProcurements(),
        apiClient.getExpiryRisks(),
      ]);
      setTransfers(tRes.items);
      setProcurements(pRes.items);
      setExpiry(eRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load logistics intelligence.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshSignal]);

  if (loading && transfers.length === 0 && procurements.length === 0) {
    return <LoadingState />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadAll} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Redistribution, Procurement & FEFO Expiry Intelligence
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Deterministic multi-facility surplus allocation, safety-stock protection, and
          replenishment planning.
        </p>
      </div>

      {/* Redistribution Optimizer */}
      <section
        aria-labelledby="opt-transfers-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="opt-transfers-heading" className="text-base font-bold text-slate-900">
              Optimized Inter-Facility Redistribution ({transfers.length})
            </h2>
            <p className="text-xs text-slate-600">
              Ranked by destination urgency, FEFO expiry rescue, transit speed, and safety-stock
              margin
            </p>
          </div>
        </div>

        {transfers.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No feasible redistribution transfers required"
              description="Either no facilities face imminent shortages or no source holds surplus above safety stock."
            />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {transfers.map((trf) => (
              <article
                key={trf.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">
                        {trf.medicineName} — Transfer {trf.recommendedQuantity} {trf.unit}
                      </h3>
                      <RiskBadge level={trf.priority} suffix={`Match Score ${trf.score}/100`} />
                      {trf.expectedImpact.unitsSavedFromExpiry > 0 ? (
                        <span className="rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                          Expiry + Stockout Synergy ({trf.expectedImpact.unitsSavedFromExpiry}{' '}
                          {trf.unit} rescued)
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-700">
                      <span className="font-semibold">{trf.sourceFacilityName}</span>
                      <ArrowRight className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <span className="font-semibold">{trf.destinationFacilityName}</span>
                      <span className="text-xs text-slate-600">
                        ({trf.transportDays}d transit vs {trf.destinationSupplierLeadTimeDays}d
                        supplier lead time)
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void ai.requestExplanation({
                        targetType: 'redistribution',
                        targetId: trf.id,
                        facilityId: trf.destinationFacilityId,
                        medicineId: trf.medicineId,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Bot className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Explain Decision
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="font-semibold text-slate-700">Source Safety Proof</p>
                    <p className="mt-1 text-slate-600">
                      Available: {trf.sourceAvailableQuantity} {trf.unit} · Safety Stock:{' '}
                      {trf.sourceSafetyStock} · Post-transfer remaining:{' '}
                      <span className="font-bold text-slate-900">
                        {trf.sourceAvailableQuantity - trf.recommendedQuantity}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="font-semibold text-slate-700">FEFO Batch Allocation</p>
                    <ul className="mt-1 space-y-0.5 text-slate-600">
                      {trf.fefoBatches.map((b) => (
                        <li key={b.batchId}>
                          {b.batchNumber}: {b.quantity} {trf.unit} (exp {b.expiryDate},{' '}
                          {b.daysToExpiry}d)
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3">
                    <p className="font-semibold text-teal-950">Expected Impact</p>
                    <p className="mt-1 text-teal-900">{trf.expectedImpact.summary}</p>
                    <p className="mt-1 font-semibold text-teal-950">
                      Emergency Spend Avoided:{' '}
                      {formatInr(trf.expectedImpact.emergencyProcurementAvoidedInr)}
                    </p>
                  </div>
                </div>

                <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-slate-700">
                  {trf.reasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Procurement Planning */}
      <section
        aria-labelledby="proc-plan-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-5 w-5 text-teal-800" aria-hidden="true" />
          <h2 id="proc-plan-heading" className="text-base font-bold text-slate-900">
            Procurement Plan ({procurements.length} Orders Recommended)
          </h2>
        </div>

        {procurements.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No procurement orders required"
              description="Current inventory, incoming shipments, and transfers satisfy safety thresholds."
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                  <th className="px-3 py-2.5">Medicine & Facility</th>
                  <th className="px-3 py-2.5">Stock / Incoming / Inbound</th>
                  <th className="px-3 py-2.5">Order Qty & Cost</th>
                  <th className="px-3 py-2.5">Timing & Supplier</th>
                  <th className="px-3 py-2.5">Explain</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {procurements.map((p) => (
                  <tr key={p.id} className="align-top">
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">{p.medicineName}</p>
                      <p className="text-xs text-slate-600">{p.facilityName}</p>
                      {p.replenishmentGapDetected ? (
                        <p className="mt-1 text-xs font-semibold text-red-800">
                          Replenishment Gap ({formatDaysRemaining(p.coverageDays)} vs{' '}
                          {p.leadTimeDays}d lead)
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-700">
                      <p>On hand: {p.currentStock}</p>
                      <p>Incoming: {p.incomingQuantity}</p>
                      <p>Inbound Transfer: {p.inboundTransferQuantity}</p>
                      <p className="text-slate-500">Reorder pt: {p.reorderPoint}</p>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <p className="font-bold text-slate-900">
                        {p.recommendedQuantity} {p.unit}
                      </p>
                      <p className="text-slate-600">Est. {formatInr(p.estimatedCostInr)}</p>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <RiskBadge
                        level={p.priority}
                        suffix={p.suggestedOrderTiming.replaceAll('_', ' ')}
                      />
                      <p className="mt-1 text-slate-600">
                        {p.supplierName} ({p.leadTimeDays}d lead)
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          void ai.requestExplanation({
                            targetType: 'procurement',
                            targetId: p.id,
                            facilityId: p.facilityId,
                            medicineId: p.medicineId,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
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

      {/* FEFO Expiry Table */}
      <section
        aria-labelledby="fefo-table-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-amber-700" aria-hidden="true" />
          <h2 id="fefo-table-heading" className="text-base font-bold text-slate-900">
            FEFO Expiry & Wastage Risk Analysis
          </h2>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <th className="px-3 py-2.5">Batch & Medicine</th>
                <th className="px-3 py-2.5">Facility</th>
                <th className="px-3 py-2.5">FEFO Rank & Qty</th>
                <th className="px-3 py-2.5">Expected Burn vs Wastage</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Explain</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expiry
                .filter((e) => e.expiryStatus !== 'SAFE' || e.potentialWastageQuantity > 0)
                .slice(0, 15)
                .map((item) => (
                  <tr key={item.batchId}>
                    <td className="px-3 py-2.5 text-xs">
                      <p className="font-semibold text-slate-900">
                        {item.medicineName} ({item.batchNumber})
                      </p>
                      <p className="text-slate-600">Expiry: {item.expiryDate}</p>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-700">{item.facilityName}</td>
                    <td className="px-3 py-2.5 text-xs">
                      <p className="font-semibold text-slate-900">
                        Rank #{item.fefoRank || '—'} · {item.quantity} {item.unit}
                      </p>
                      <p className="text-slate-600">{item.dailyDemand}/day demand</p>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <p>Consumed: {item.expectedConsumptionBeforeExpiry}</p>
                      <p className="font-bold text-red-800">
                        Waste risk: {item.potentialWastageQuantity} (
                        {formatInr(item.potentialWastageValueInr)})
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <ExpiryBadge status={item.expiryStatus} daysToExpiry={item.daysToExpiry} />
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void ai.requestExplanation({
                            targetType: 'expiry',
                            targetId: item.batchId,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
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
      </section>

      <AiExplanationDrawer
        isOpen={ai.isOpen}
        isLoading={ai.isLoading}
        error={ai.error}
        result={ai.result}
        onClose={ai.close}
      />
    </div>
  );
}
