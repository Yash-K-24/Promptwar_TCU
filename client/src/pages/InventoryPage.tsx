import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { AiExplanationDrawer } from '../components/AiExplanationDrawer';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { SupplyFilterSelects } from '../components/SupplyFilterSelects';
import { InventoryTable } from '../components/inventory/InventoryTable';
import { MedicineIntelligenceModal } from '../components/inventory/MedicineIntelligenceModal';
import { useAiExplanation } from '../hooks/useAiExplanation';
import { useSupplyMetadata } from '../hooks/useSupplyMetadata';
import { apiClient } from '../services/apiClient';
import type { InventoryResponse, InventoryRow, StockoutForecast } from '../types/api';

export function InventoryPage({ refreshSignal }: { refreshSignal: number }) {
  const [data, setData] = useState<InventoryResponse | null>(null);
  const [forecasts, setForecasts] = useState<StockoutForecast[]>([]);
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

  const { facilities, medicines } = useSupplyMetadata(refreshSignal);
  const ai = useAiExplanation();

  useEffect(() => {
    void apiClient
      .getStockouts()
      .then((res) => setForecasts(res.items))
      .catch(() => {
        // Error surfaced in primary inventory load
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

          <SupplyFilterSelects
            idPrefix="inv"
            facilities={facilities}
            medicines={medicines}
            facilityId={facilityId}
            medicineId={medicineId}
            riskLevel={riskLevel}
            onFacilityChange={(val) => {
              setFacilityId(val);
              setPage(1);
            }}
            onMedicineChange={(val) => {
              setMedicineId(val);
              setPage(1);
            }}
            onRiskChange={(val) => {
              setRiskLevel(val);
              setPage(1);
            }}
          />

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
        <InventoryTable data={data} page={page} onPageChange={setPage} onInspect={setSelectedRow} />
      )}

      <MedicineIntelligenceModal
        row={selectedRow}
        forecast={selectedForecast}
        onClose={() => setSelectedRow(null)}
        onExplain={(req) => void ai.requestExplanation(req)}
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
