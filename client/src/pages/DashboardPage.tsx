import { useCallback, useEffect, useState } from 'react';
import { Bot, Building2, PackageCheck, ShieldAlert, TrendingUp } from 'lucide-react';
import { DemandTrendChart, RiskDistributionChart } from '../charts/SupplyCharts';
import { AiExplanationDrawer } from '../components/AiExplanationDrawer';
import { MetricCard } from '../components/MetricCard';
import { PipelineBanner } from '../components/PipelineBanner';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { ExpiryBadge, RiskBadge } from '../components/StatusBadge';
import { useAiExplanation } from '../hooks/useAiExplanation';
import { apiClient } from '../services/apiClient';
import type { DashboardResponse, Facility, Medicine } from '../types/api';
import { formatDaysRemaining, formatInr } from '../utils/formatters';

interface DashboardPageProps {
  refreshSignal: number;
}

export function DashboardPage({ refreshSignal }: DashboardPageProps) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [facilityId, setFacilityId] = useState('');
  const [medicineId, setMedicineId] = useState('');
  const [riskLevel, setRiskLevel] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const ai = useAiExplanation();

  const loadMetadata = useCallback(async () => {
    try {
      const [facRes, medRes] = await Promise.all([
        apiClient.getFacilities(),
        apiClient.getMedicines(),
      ]);
      setFacilities(facRes.items);
      setMedicines(medRes.items);
    } catch {
      // Metadata failure surfaces via dashboard load if API unreachable
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getDashboard({
        facilityId: facilityId || undefined,
        medicineId: medicineId || undefined,
        riskLevel: riskLevel || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [facilityId, medicineId, riskLevel, startDate, endDate]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata, refreshSignal]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, refreshSignal]);

  const resetFilters = () => {
    setFacilityId('');
    setMedicineId('');
    setRiskLevel('');
    setStartDate('');
    setEndDate('');
  };

  if (loading && !data) {
    return <LoadingState />;
  }

  if (error && !data) {
    return <ErrorState message={error} onRetry={loadDashboard} />;
  }

  if (!data) {
    return (
      <EmptyState
        title="No dashboard intelligence available"
        description="Load the demo scenario to populate the healthcare supply network."
      />
    );
  }

  const m = data.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Executive Command Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live deterministic shortage prediction, FEFO expiry protection, and optimal redistribution.
          </p>
        </div>
        <p className="text-xs font-medium text-slate-500">
          Reference Date: {data.referenceDate} · Engine v{data.engineVersion}
        </p>
      </div>

      <PipelineBanner scenarioName={data.scenarioName} computationTimeMs={data.computationTimeMs} />

      {/* Filters */}
      <section
        aria-label="Dashboard Filters"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="dash-facility" className="block text-xs font-semibold text-slate-700">
              Facility
            </label>
            <select
              id="dash-facility"
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
            >
              <option value="">All Facilities</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dash-medicine" className="block text-xs font-semibold text-slate-700">
              Medicine
            </label>
            <select
              id="dash-medicine"
              value={medicineId}
              onChange={(e) => setMedicineId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
            >
              <option value="">All Medicines</option>
              {medicines.map((med) => (
                <option key={med.id} value={med.id}>
                  {med.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dash-risk" className="block text-xs font-semibold text-slate-700">
              Risk Level
            </label>
            <select
              id="dash-risk"
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
            >
              <option value="">All Risk Levels</option>
              <option value="CRITICAL">CRITICAL (75–100)</option>
              <option value="HIGH">HIGH (50–74)</option>
              <option value="MODERATE">MODERATE (25–49)</option>
              <option value="LOW">LOW (0–24)</option>
            </select>
          </div>

          <div>
            <label htmlFor="dash-start-date" className="block text-xs font-semibold text-slate-700">
              Trend Start Date
            </label>
            <input
              id="dash-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="dash-end-date" className="block text-xs font-semibold text-slate-700">
              Trend End Date
            </label>
            <input
              id="dash-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={resetFilters}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </section>

      {/* Top KPI Cards (All calculated live) */}
      <section aria-label="Key Supply Intelligence Metrics">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <MetricCard
            label="Total Medicines"
            value={m.totalMedicines}
            subtext={`${m.totalBatches} tracked batches`}
          />
          <MetricCard
            label="Total Facilities"
            value={m.totalFacilities}
            subtext={`${m.totalUnitsInStock.toLocaleString()} usable units`}
            icon={<Building2 className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Critical Risks"
            value={m.criticalStockoutRisks}
            subtext={`${m.highRiskMedicines} high-risk items`}
            tone={m.criticalStockoutRisks > 0 ? 'critical' : 'positive'}
            icon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Near-Expiry Batches"
            value={m.nearExpiryBatches}
            subtext={`${m.estimatedWastageUnits} units (${formatInr(m.estimatedWastageRiskInr)}) risk`}
            tone={m.nearExpiryBatches > 0 ? 'warning' : 'positive'}
          />
          <MetricCard
            label="Transfers / Procure"
            value={`${m.recommendedTransfers} / ${m.pendingProcurementActions}`}
            subtext={`${m.estimatedStockoutEventsPrevented} shortages mitigated`}
            tone="positive"
            icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            label="Impact Prevented"
            value={formatInr(m.estimatedEmergencyProcurementAvoidedInr)}
            subtext={`${m.estimatedUnitsSaved} near-expiry units saved`}
            tone="positive"
            icon={<PackageCheck className="h-4 w-4" aria-hidden="true" />}
          />
        </div>
      </section>

      {/* Section 1 & 6: Risk Overview + Demand Trends */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <RiskDistributionChart metrics={m} />
        <DemandTrendChart data={data.demandTrends} />
      </div>

      {/* Section 2: Critical Stockout Alerts */}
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
            Showing {data.criticalAlerts.length} alert(s)
          </span>
        </div>

        {data.criticalAlerts.length === 0 ? (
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
                {data.criticalAlerts.map((item) => (
                  <tr key={`${item.facilityId}-${item.medicineId}`} className="align-top">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">{item.medicineName}</p>
                      <p className="text-xs text-slate-600">{item.facilityName}</p>
                      {item.anomaly.detected ? (
                        <p className="mt-1 text-xs font-semibold text-red-800">
                          Anomaly: {item.anomaly.type.toUpperCase()} ({item.anomaly.observedValue}/day vs{' '}
                          {item.anomaly.expectedRange.min}–{item.anomaly.expectedRange.max})
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700">
                      <p className="font-semibold text-slate-900">
                        {item.currentStock} {item.unit}
                      </p>
                      <p>{item.forecastDailyDemand}/day ({item.demandTrend})</p>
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
                          void ai.requestExplanation({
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

      {/* Sections 3, 4, 5: Expiry Risks + Redistribution + Procurement */}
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

          {data.redistributionRecommendations.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No redistribution transfers needed"
                description="No feasible surplus-to-shortage transfers match current filter criteria."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.redistributionRecommendations.slice(0, 5).map((rec) => (
                <li key={rec.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900">
                      {rec.medicineName}: Transfer {rec.recommendedQuantity} {rec.unit}
                    </p>
                    <RiskBadge level={rec.priority} suffix={`Score ${rec.score}/100`} />
                  </div>
                  <p className="mt-1 text-xs text-slate-700">
                    <span className="font-semibold">From:</span> {rec.sourceFacilityName} →{' '}
                    <span className="font-semibold">To:</span> {rec.destinationFacilityName} (
                    {rec.transportDays}d transit)
                  </p>
                  <p className="mt-1 text-xs font-medium text-teal-900">
                    Impact: {rec.expectedImpact.summary}
                  </p>
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() =>
                        void ai.requestExplanation({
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
            Net order quantities after incoming shipments and inbound transfers
          </p>

          {data.procurementRecommendations.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No pending procurement actions"
                description="Stock levels are above reorder points for the selected filters."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.procurementRecommendations.slice(0, 5).map((proc) => (
                <li key={proc.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900">
                      {proc.medicineName}: Order {proc.recommendedQuantity} {proc.unit}
                    </p>
                    <RiskBadge
                      level={proc.priority}
                      suffix={proc.suggestedOrderTiming.replaceAll('_', ' ')}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-700">
                    {proc.facilityName} · Supplier: {proc.supplierName} ({proc.leadTimeDays}d lead
                    time) · Est. {formatInr(proc.estimatedCostInr)}
                  </p>
                  {proc.replenishmentGapDetected ? (
                    <p className="mt-1 text-xs font-semibold text-red-800">
                      Replenishment Gap Detected: Coverage is shorter than supplier lead time.
                    </p>
                  ) : null}
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() =>
                        void ai.requestExplanation({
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

      {/* Sections 3, 7, 8: Expiry Risk + Network Health + Recent AI Decisions */}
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
            {data.expiryRisks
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
            {data.facilityHealth.map((fh) => (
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
            {data.recentDecisions.slice(0, 5).map((dec) => (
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
