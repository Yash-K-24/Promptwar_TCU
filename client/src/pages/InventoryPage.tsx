import { useCallback, useEffect, useState } from 'react';
import { Bot, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { AiExplanationDrawer } from '../components/AiExplanationDrawer';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { ExpiryBadge, RiskBadge } from '../components/StatusBadge';
import { useAiExplanation } from '../hooks/useAiExplanation';
import { apiClient } from '../services/apiClient';
import type {
  Facility,
  InventoryResponse,
  InventoryRow,
  Medicine,
  StockoutForecast,
} from '../types/api';
import { formatDaysRemaining } from '../utils/formatters';

export function InventoryPage({ refreshSignal }: { refreshSignal: number }) {
  const [data, setData] = useState<InventoryResponse | null>(null);
  const [forecasts, setForecasts] = useState<StockoutForecast[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [facilityId, setFacilityId] = useState('');
  const [medicineId, setMedicineId] = useState('');
  const [riskLevel, setRiskLevel] = useState('');
  const [expiryStatus, setExpiryStatus] = useState('');
  const [sortBy, setSortBy] = useState('riskScore');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [selectedRow, setSelectedRow] = useState<InventoryRow | null>(null);
  const ai = useAiExplanation();

  useEffect(() => {
    void Promise.all([
      apiClient.getFacilities(),
      apiClient.getMedicines(),
      apiClient.getStockouts(),
    ])
      .then(([f, m, s]) => {
        setFacilities(f.items);
        setMedicines(m.items);
        setForecasts(s.items);
      })
      .catch(() => {
        // Error surfaced in primary load
      });
  }, [refreshSignal]);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getInventory({
        search: search || undefined,
        facilityId: facilityId || undefined,
        medicineId: medicineId || undefined,
        riskLevel: riskLevel || undefined,
        expiryStatus: expiryStatus || undefined,
        sortBy,
        sortOrder,
        page,
        pageSize: 15,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [search, facilityId, medicineId, riskLevel, expiryStatus, sortBy, sortOrder, page]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory, refreshSignal]);

  const selectedForecast = selectedRow
    ? forecasts.find(
        (f) => f.facilityId === selectedRow.facilityId && f.medicineId === selectedRow.medicineId
      )
    : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Medicine Inventory Intelligence
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Batch-level FEFO tracking, consumption velocity, stockout risk, and supplier lead times.
        </p>
      </div>

      {/* Filters */}
      <section
        aria-label="Inventory Filters"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label htmlFor="inv-search" className="block text-xs font-semibold text-slate-700">
              Search Medicine, Batch, or Facility
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="inv-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g., Amoxicillin, AMX-101, Metro..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inv-facility" className="block text-xs font-semibold text-slate-700">
              Facility
            </label>
            <select
              id="inv-facility"
              value={facilityId}
              onChange={(e) => {
                setFacilityId(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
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
            <label htmlFor="inv-medicine" className="block text-xs font-semibold text-slate-700">
              Medicine
            </label>
            <select
              id="inv-medicine"
              value={medicineId}
              onChange={(e) => {
                setMedicineId(e.target.value);
                setPage(1);
              }}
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

          <div>
            <label htmlFor="inv-risk" className="block text-xs font-semibold text-slate-700">
              Risk Filter
            </label>
            <select
              id="inv-risk"
              value={riskLevel}
              onChange={(e) => {
                setRiskLevel(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
            >
              <option value="">All Risk Levels</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MODERATE">MODERATE</option>
              <option value="LOW">LOW</option>
            </select>
          </div>

          <div>
            <label htmlFor="inv-expiry" className="block text-xs font-semibold text-slate-700">
              Expiry Filter
            </label>
            <select
              id="inv-expiry"
              value={expiryStatus}
              onChange={(e) => {
                setExpiryStatus(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
            >
              <option value="">All Expiry States</option>
              <option value="EXPIRED">Expired</option>
              <option value="CRITICAL_EXPIRY">Critical Expiry</option>
              <option value="HIGH_EXPIRY_RISK">High Expiry Risk</option>
              <option value="MODERATE_EXPIRY_RISK">Moderate Expiry</option>
              <option value="SAFE">Safe Shelf Life</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="inv-sort" className="font-semibold text-slate-700">
              Sort by:
            </label>
            <select
              id="inv-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1"
            >
              <option value="riskScore">Risk Score</option>
              <option value="daysToStockout">Days Remaining</option>
              <option value="daysToExpiry">Days to Expiry</option>
              <option value="quantity">Batch Quantity</option>
              <option value="medicineName">Medicine Name</option>
              <option value="facilityName">Facility Name</option>
            </select>
            <button
              type="button"
              onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
              className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100"
            >
              Order: {sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            </button>
          </div>
          <p className="text-slate-600">
            {data ? `${data.total} batch records matched` : 'Loading...'}
          </p>
        </div>
      </section>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={loadInventory} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="No matching inventory batches found"
          description="Try clearing your search or broadening your facility, risk, or expiry filters."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                  <th className="px-4 py-3">Medicine / Category</th>
                  <th className="px-4 py-3">Facility & Batch</th>
                  <th className="px-4 py-3">Quantity & Incoming</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Daily Burn & Coverage</th>
                  <th className="px-4 py-3">Risk Level</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((row) => (
                  <tr key={row.batchId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{row.medicineName}</p>
                      <p className="text-xs text-slate-600">{row.medicineCategory}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{row.facilityName}</p>
                      <p className="text-xs text-slate-600">
                        Batch {row.batchNumber} · {row.supplierName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-bold text-slate-900">
                        {row.quantity} {row.unit}
                      </p>
                      <p className="text-slate-600">Incoming: {row.incomingQuantity}</p>
                    </td>
                    <td className="px-4 py-3">
                      <ExpiryBadge status={row.expiryStatus} daysToExpiry={row.daysToExpiry} />
                      <p className="mt-1 text-xs text-slate-600">Exp: {row.expiryDate}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-900">
                        {row.avgDailyConsumption} {row.unit}/day
                      </p>
                      <p className="text-slate-600">
                        {formatDaysRemaining(row.daysOfStockRemaining)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge level={row.riskLevel} suffix={`${row.riskScore}/100`} />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedRow(row)}
                        className="rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
            <span className="text-slate-600">
              Page {data.page} of {data.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Medicine Intelligence Modal */}
      {selectedRow ? (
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
                  {selectedRow.medicineName} — Intelligence Profile
                </h2>
                <p className="text-xs text-slate-600">
                  {selectedRow.facilityName} · Batch {selectedRow.batchNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                aria-label="Close medicine intelligence dialog"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {selectedForecast ? (
              <div className="mt-4 space-y-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <RiskBadge
                    level={selectedForecast.risk.category}
                    suffix={`Score ${selectedForecast.risk.score}/100`}
                  />
                  <ExpiryBadge
                    status={selectedRow.expiryStatus}
                    daysToExpiry={selectedRow.daysToExpiry}
                  />
                  <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    Confidence: {selectedForecast.confidence.level} (
                    {selectedForecast.confidence.historyDaysCount}d)
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-slate-500">Usable Stock</dt>
                    <dd className="font-bold text-slate-900">
                      {selectedForecast.currentStock} {selectedForecast.unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">7d / 30d / 90d Avg</dt>
                    <dd className="font-bold text-slate-900">
                      {selectedForecast.avg7Day} / {selectedForecast.avg30Day} /{' '}
                      {selectedForecast.avg90Day}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Safety / Reorder Pt</dt>
                    <dd className="font-bold text-slate-900">
                      {selectedForecast.safetyStock} / {selectedForecast.reorderPoint}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Coverage / Lead Time</dt>
                    <dd className="font-bold text-slate-900">
                      {formatDaysRemaining(selectedForecast.daysToStockout)} vs{' '}
                      {selectedForecast.supplierLeadTimeDays}d
                    </dd>
                  </div>
                </dl>

                {selectedForecast.anomaly.detected ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-950">
                    <p className="font-bold">Demand Anomaly Detected ({selectedForecast.anomaly.type.toUpperCase()})</p>
                    <p className="mt-1">{selectedForecast.anomaly.impactOnPrediction}</p>
                  </div>
                ) : null}

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Risk Score Contributing Factors
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {selectedForecast.risk.contributingFactors.map((factor) => (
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
                    {selectedForecast.confidence.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      void ai.requestExplanation({
                        targetType: 'stockout',
                        facilityId: selectedRow.facilityId,
                        medicineId: selectedRow.medicineId,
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
