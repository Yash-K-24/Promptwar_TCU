import { useCallback, useEffect, useState } from 'react';
import { Bot, Play, RotateCcw, Zap } from 'lucide-react';
import { AiExplanationDrawer } from '../components/AiExplanationDrawer';
import { MetricCard } from '../components/MetricCard';
import { ErrorState, LoadingState } from '../components/StateView';
import { RiskBadge } from '../components/StatusBadge';
import { useAiExplanation } from '../hooks/useAiExplanation';
import { apiClient } from '../services/apiClient';
import type {
  DisruptionPreset,
  Facility,
  Medicine,
  SimulationComparison,
  SimulationInput,
} from '../types/api';
import { formatDaysRemaining } from '../utils/formatters';

const DEFAULT_SIM_INPUT: SimulationInput = {
  demandChangePercent: 30,
  supplierLeadTimeDeltaDays: 5,
  inventoryReductionPercent: 0,
  expiryAccelerationDays: 0,
  supplyDisruptionActive: false,
};

export function SimulatorPage({ refreshSignal }: { refreshSignal: number }) {
  const [input, setInput] = useState<SimulationInput>(DEFAULT_SIM_INPUT);
  const [presets, setPresets] = useState<DisruptionPreset[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [result, setResult] = useState<SimulationComparison | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ai = useAiExplanation();

  const executeSimulation = useCallback(async (simInput: SimulationInput) => {
    setRunning(true);
    setError(null);
    try {
      const comparison = await apiClient.runSimulation(simInput);
      setResult(comparison);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setRunning(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.all([
      apiClient.getSimulationPresets(),
      apiClient.getFacilities(),
      apiClient.getMedicines(),
    ])
      .then(([p, f, m]) => {
        setPresets(p.items);
        setFacilities(f.items);
        setMedicines(m.items);
      })
      .catch(() => {
        // Handled by executeSimulation error if unreachable
      });

    void executeSimulation(DEFAULT_SIM_INPUT);
  }, [executeSimulation, refreshSignal]);

  const applyPreset = (preset: DisruptionPreset) => {
    setInput(preset.input);
    void executeSimulation(preset.input);
  };

  const resetDefaults = () => {
    setInput(DEFAULT_SIM_INPUT);
    void executeSimulation(DEFAULT_SIM_INPUT);
  };

  if (loading && !result) return <LoadingState message="Initializing supply chain simulator..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          What-If Supply Chain Simulator & Disruption Scenarios
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Stress-test demand surges, supplier delays, inventory losses, and expiry waves using the exact same core intelligence engines.
        </p>
      </div>

      {/* 6 Predefined Disruption Scenarios */}
      <section
        aria-labelledby="presets-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-amber-700" aria-hidden="true" />
          <h2 id="presets-heading" className="text-sm font-bold text-slate-900">
            Predefined Supply Disruption Scenarios
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`rounded-lg border p-3 text-left transition-colors ${
                input.scenarioPresetId === preset.id
                  ? 'border-teal-800 bg-teal-50 ring-2 ring-teal-700'
                  : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'
              }`}
            >
              <p className="text-xs font-bold text-slate-900">{preset.name}</p>
              <p className="mt-1 text-xs text-slate-600">{preset.description}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Custom Simulation Controls */}
      <section
        aria-labelledby="controls-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 id="controls-heading" className="text-sm font-bold text-slate-900">
          Custom Simulation Parameters
        </h2>

        <form
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void executeSimulation({ ...input, scenarioPresetId: undefined });
          }}
        >
          <div>
            <label htmlFor="sim-demand" className="block text-xs font-semibold text-slate-700">
              Demand Change ({input.demandChangePercent >= 0 ? '+' : ''}
              {input.demandChangePercent}%)
            </label>
            <input
              id="sim-demand"
              type="range"
              min={-50}
              max={150}
              step={5}
              value={input.demandChangePercent}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  demandChangePercent: Number(e.target.value),
                  scenarioPresetId: undefined,
                }))
              }
              className="mt-2 w-full accent-teal-700"
            />
          </div>

          <div>
            <label htmlFor="sim-lead" className="block text-xs font-semibold text-slate-700">
              Supplier Lead-Time Change ({input.supplierLeadTimeDeltaDays >= 0 ? '+' : ''}
              {input.supplierLeadTimeDeltaDays} days)
            </label>
            <input
              id="sim-lead"
              type="range"
              min={-3}
              max={15}
              step={1}
              value={input.supplierLeadTimeDeltaDays}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  supplierLeadTimeDeltaDays: Number(e.target.value),
                  scenarioPresetId: undefined,
                }))
              }
              className="mt-2 w-full accent-teal-700"
            />
          </div>

          <div>
            <label htmlFor="sim-inv-loss" className="block text-xs font-semibold text-slate-700">
              Inventory Reduction / Loss (-{input.inventoryReductionPercent}%)
            </label>
            <input
              id="sim-inv-loss"
              type="range"
              min={0}
              max={90}
              step={5}
              value={input.inventoryReductionPercent}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  inventoryReductionPercent: Number(e.target.value),
                  scenarioPresetId: undefined,
                }))
              }
              className="mt-2 w-full accent-teal-700"
            />
          </div>

          <div>
            <label htmlFor="sim-expiry-accel" className="block text-xs font-semibold text-slate-700">
              Expiry Acceleration (-{input.expiryAccelerationDays} days shelf life)
            </label>
            <input
              id="sim-expiry-accel"
              type="range"
              min={0}
              max={90}
              step={5}
              value={input.expiryAccelerationDays}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  expiryAccelerationDays: Number(e.target.value),
                  scenarioPresetId: undefined,
                }))
              }
              className="mt-2 w-full accent-teal-700"
            />
          </div>

          <div>
            <label htmlFor="sim-facility" className="block text-xs font-semibold text-slate-700">
              Scope to Facility (Optional)
            </label>
            <select
              id="sim-facility"
              value={input.facilityId ?? ''}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  facilityId: e.target.value || undefined,
                  scenarioPresetId: undefined,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
            >
              <option value="">Entire Network</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sim-medicine" className="block text-xs font-semibold text-slate-700">
              Scope to Medicine (Optional)
            </label>
            <select
              id="sim-medicine"
              value={input.medicineId ?? ''}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  medicineId: e.target.value || undefined,
                  scenarioPresetId: undefined,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
            >
              <option value="">All Medicines</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(input.supplyDisruptionActive)}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    supplyDisruptionActive: e.target.checked,
                    scenarioPresetId: undefined,
                  }))
                }
                className="h-4 w-4 accent-teal-700"
              />
              Simulate incoming shipment disruption & reduced supplier reliability
            </label>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={resetDefaults}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
              <button
                type="submit"
                disabled={running}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-900 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {running ? 'Simulating...' : 'Run Simulation'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {error ? <ErrorState message={error} onRetry={() => void executeSimulation(input)} /> : null}

      {result ? (
        <div className="space-y-6">
          {/* Before vs After Summary */}
          <section aria-labelledby="sim-impact-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="sim-impact-heading" className="text-base font-bold text-slate-900">
                Before vs After Impact: {result.scenarioName}
              </h2>
              <button
                type="button"
                onClick={() =>
                  void ai.requestExplanation({
                    targetType: 'simulation',
                    simulationInput: input,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Bot className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Explain Scenario Impact
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <MetricCard
                label="Critical Risks"
                value={`${result.before.metrics.criticalStockoutRisks} → ${result.after.metrics.criticalStockoutRisks}`}
                subtext={`Delta: ${result.delta.criticalRiskDelta >= 0 ? '+' : ''}${result.delta.criticalRiskDelta}`}
                tone={result.delta.criticalRiskDelta > 0 ? 'critical' : 'default'}
              />
              <MetricCard
                label="High-Risk Items"
                value={`${result.before.metrics.highRiskMedicines} → ${result.after.metrics.highRiskMedicines}`}
                subtext={`Delta: ${result.delta.highRiskDelta >= 0 ? '+' : ''}${result.delta.highRiskDelta}`}
                tone={result.delta.highRiskDelta > 0 ? 'warning' : 'default'}
              />
              <MetricCard
                label="Recommended Transfers"
                value={`${result.before.metrics.recommendedTransfers} → ${result.after.metrics.recommendedTransfers}`}
                subtext={`Additional: ${result.delta.additionalTransfers >= 0 ? '+' : ''}${result.delta.additionalTransfers}`}
              />
              <MetricCard
                label="Additional Procurement"
                value={`${result.delta.additionalProcurementUnits >= 0 ? '+' : ''}${result.delta.additionalProcurementUnits.toLocaleString()} units`}
                subtext={`${result.after.metrics.pendingProcurementActions} active orders`}
              />
              <MetricCard
                label="Network Risk Shift"
                value={`${result.delta.riskScoreChangePercent >= 0 ? '+' : ''}${result.delta.riskScoreChangePercent}%`}
                subtext={`Wastage delta: ${result.delta.wastageUnitsDelta >= 0 ? '+' : ''}${result.delta.wastageUnitsDelta} units`}
                tone={result.delta.riskScoreChangePercent > 10 ? 'warning' : 'positive'}
              />
            </div>
          </section>

          {/* Medicine-level Before vs After shifts */}
          <section
            aria-labelledby="sim-table-heading"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h3 id="sim-table-heading" className="text-sm font-bold text-slate-900">
              Top Impacted Medicine-Facility Pairs (Before → After)
            </h3>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                    <th className="px-3 py-2.5">Medicine & Facility</th>
                    <th className="px-3 py-2.5">Before</th>
                    <th className="px-3 py-2.5">After</th>
                    <th className="px-3 py-2.5">Recommended Action After Disruption</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.after.forecasts.slice(0, 10).map((afterItem) => {
                    const beforeItem = result.before.forecasts.find(
                      (b) =>
                        b.facilityId === afterItem.facilityId &&
                        b.medicineId === afterItem.medicineId
                    );
                    const matchingTransfer = result.after.redistributions.find(
                      (t) =>
                        t.destinationFacilityId === afterItem.facilityId &&
                        t.medicineId === afterItem.medicineId
                    );
                    const matchingProc = result.after.procurements.find(
                      (p) =>
                        p.facilityId === afterItem.facilityId &&
                        p.medicineId === afterItem.medicineId
                    );

                    return (
                      <tr key={`${afterItem.facilityId}-${afterItem.medicineId}`}>
                        <td className="px-3 py-3 text-xs">
                          <p className="font-semibold text-slate-900">{afterItem.medicineName}</p>
                          <p className="text-slate-600">{afterItem.facilityName}</p>
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {beforeItem ? (
                            <div className="space-y-1">
                              <RiskBadge
                                level={beforeItem.risk.category}
                                suffix={formatDaysRemaining(beforeItem.daysToStockout)}
                              />
                              <p className="text-slate-600">
                                Score {beforeItem.risk.score} · {beforeItem.forecastDailyDemand}/day
                              </p>
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          <div className="space-y-1">
                            <RiskBadge
                              level={afterItem.risk.category}
                              suffix={formatDaysRemaining(afterItem.daysToStockout)}
                            />
                            <p className="text-slate-600">
                              Score {afterItem.risk.score} · {afterItem.forecastDailyDemand}/day
                            </p>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-800">
                          {matchingTransfer ? (
                            <p className="font-semibold text-teal-900">
                              Transfer {matchingTransfer.recommendedQuantity} {matchingTransfer.unit}{' '}
                              from {matchingTransfer.sourceFacilityName}
                            </p>
                          ) : null}
                          {matchingProc ? (
                            <p className="font-semibold text-slate-900">
                              Procure {matchingProc.recommendedQuantity} {matchingProc.unit} (
                              {matchingProc.suggestedOrderTiming.replaceAll('_', ' ')})
                            </p>
                          ) : null}
                          {!matchingTransfer && !matchingProc ? (
                            <p className="text-slate-600">{afterItem.risk.recommendedAction}</p>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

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
