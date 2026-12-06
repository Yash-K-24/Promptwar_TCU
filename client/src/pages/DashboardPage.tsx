import { useCallback, useEffect, useState } from 'react';
import { DemandTrendChart, RiskDistributionChart } from '../charts/SupplyCharts';
import { AiExplanationDrawer } from '../components/AiExplanationDrawer';
import { PipelineBanner } from '../components/PipelineBanner';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { SupplyFilterSelects } from '../components/SupplyFilterSelects';
import { CriticalAlertsTable } from '../components/dashboard/CriticalAlertsTable';
import { DashboardKpiGrid } from '../components/dashboard/DashboardKpiGrid';
import { DashboardWatchlists } from '../components/dashboard/DashboardWatchlists';
import { PriorityInterventionBanner } from '../components/dashboard/PriorityInterventionBanner';
import { RecommendationColumns } from '../components/dashboard/RecommendationColumns';
import { useAiExplanation } from '../hooks/useAiExplanation';
import { useSupplyMetadata } from '../hooks/useSupplyMetadata';
import { apiClient } from '../services/apiClient';
import type { DashboardResponse } from '../types/api';

interface DashboardPageProps {
  refreshSignal: number;
}

export function DashboardPage({ refreshSignal }: DashboardPageProps) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [facilityId, setFacilityId] = useState('');
  const [medicineId, setMedicineId] = useState('');
  const [riskLevel, setRiskLevel] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { facilities, medicines } = useSupplyMetadata(refreshSignal);
  const ai = useAiExplanation();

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

  const topTransfer = data.redistributionRecommendations[0];
  const topAlert = topTransfer
    ? (data.criticalAlerts.find(
        (a) =>
          a.facilityId === topTransfer.destinationFacilityId &&
          a.medicineId === topTransfer.medicineId
      ) ?? data.criticalAlerts[0])
    : data.criticalAlerts[0];

  const matchedProcurement = topAlert
    ? data.procurementRecommendations.find(
        (p) => p.facilityId === topAlert.facilityId && p.medicineId === topAlert.medicineId
      )
    : data.procurementRecommendations[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Executive Command Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live deterministic shortage prediction, FEFO expiry protection, and optimal
            redistribution.
          </p>
        </div>
        <p className="text-xs font-medium text-slate-500">
          Reference Date: {data.referenceDate} · Engine v{data.engineVersion}
        </p>
      </div>

      <PipelineBanner scenarioName={data.scenarioName} computationTimeMs={data.computationTimeMs} />

      <section
        aria-label="Dashboard Filters"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <SupplyFilterSelects
            idPrefix="dash"
            facilities={facilities}
            medicines={medicines}
            facilityId={facilityId}
            medicineId={medicineId}
            riskLevel={riskLevel}
            onFacilityChange={setFacilityId}
            onMedicineChange={setMedicineId}
            onRiskChange={setRiskLevel}
            includeScoreRangesInRisk
          />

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

      <DashboardKpiGrid metrics={data.metrics} />

      <PriorityInterventionBanner
        topAlert={topAlert}
        topTransfer={topTransfer}
        topProcurement={matchedProcurement}
        onExplain={(req) => void ai.requestExplanation(req)}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <RiskDistributionChart metrics={data.metrics} />
        <DemandTrendChart data={data.demandTrends} />
      </div>

      <CriticalAlertsTable
        alerts={data.criticalAlerts}
        onExplain={(req) => void ai.requestExplanation(req)}
      />

      <RecommendationColumns
        redistributions={data.redistributionRecommendations}
        procurements={data.procurementRecommendations}
        onExplain={(req) => void ai.requestExplanation(req)}
      />

      <DashboardWatchlists
        expiryRisks={data.expiryRisks}
        facilityHealth={data.facilityHealth}
        recentDecisions={data.recentDecisions}
      />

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
