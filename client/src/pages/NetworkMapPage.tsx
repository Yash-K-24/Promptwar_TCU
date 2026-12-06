import { useCallback, useEffect, useState } from 'react';
import { Building2, Truck } from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { RiskBadge } from '../components/StatusBadge';
import { apiClient } from '../services/apiClient';
import type { NetworkFacilityNode, NetworkResponse } from '../types/api';
import { formatDaysRemaining } from '../utils/formatters';

function projectCoords(
  lat: number,
  lng: number,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number }
): { x: number; y: number } {
  const padX = 85;
  const padY = 65;
  const width = 760 - padX * 2;
  const height = 430 - padY * 2;
  const xRatio = (lng - bounds.minLng) / Math.max(0.1, bounds.maxLng - bounds.minLng);
  const yRatio = 1 - (lat - bounds.minLat) / Math.max(0.1, bounds.maxLat - bounds.minLat);
  return {
    x: Math.round(padX + xRatio * width),
    y: Math.round(padY + yRatio * height),
  };
}

const STATUS_META: Record<
  NetworkFacilityNode['healthStatus'],
  { fill: string; stroke: string; text: string }
> = {
  CRITICAL: { fill: '#fef2f2', stroke: '#b91c1c', text: 'CRITICAL' },
  HIGH_RISK: { fill: '#fff7ed', stroke: '#c2410c', text: 'HIGH RISK' },
  SURPLUS: { fill: '#ecfeff', stroke: '#0e7490', text: 'SURPLUS' },
  HEALTHY: { fill: '#ecfdf5', stroke: '#047857', text: 'HEALTHY' },
};

export function NetworkMapPage({ refreshSignal }: { refreshSignal: number }) {
  const [network, setNetwork] = useState<NetworkResponse | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNetwork = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getNetwork();
      setNetwork(res);
      if (res.facilityNodes.length > 0) {
        setSelectedFacilityId((prev) => prev || res.facilityNodes[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load supply network.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNetwork();
  }, [loadNetwork, refreshSignal]);

  if (loading && !network) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={loadNetwork} />;
  if (!network || network.facilityNodes.length === 0) {
    return (
      <EmptyState
        title="No network topology available"
        description="Load the demo scenario to inspect facilities, suppliers, and transfer corridors."
      />
    );
  }

  const allNodes = [...network.facilityNodes, ...network.supplierNodes];
  const bounds = {
    minLat: Math.min(...allNodes.map((n) => n.latitude)) - 0.15,
    maxLat: Math.max(...allNodes.map((n) => n.latitude)) + 0.15,
    minLng: Math.min(...allNodes.map((n) => n.longitude)) - 0.15,
    maxLng: Math.max(...allNodes.map((n) => n.longitude)) + 0.15,
  };

  const positions = new Map<string, { x: number; y: number }>();
  for (const node of allNodes) {
    positions.set(node.id, projectCoords(node.latitude, node.longitude, bounds));
  }

  const selectedFacility =
    network.facilityNodes.find((f) => f.id === selectedFacilityId) ?? network.facilityNodes[0]!;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Interactive Supply Network Map
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Facilities, suppliers, active routes, and recommended FEFO redistribution corridors. Select any facility node or list button to inspect live health.
        </p>
      </div>

      {/* Accessible Legend */}
      <div
        aria-label="Network Map Status Legend"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold"
      >
        <span className="inline-flex items-center gap-1.5 text-red-900">
          <span className="h-3 w-3 rounded-full border-2 border-red-700 bg-red-100" aria-hidden="true" />
          Critical Facility
        </span>
        <span className="inline-flex items-center gap-1.5 text-orange-900">
          <span className="h-3 w-3 rounded-full border-2 border-orange-700 bg-orange-100" aria-hidden="true" />
          High-Risk Facility
        </span>
        <span className="inline-flex items-center gap-1.5 text-cyan-900">
          <span className="h-3 w-3 rounded-full border-2 border-cyan-700 bg-cyan-100" aria-hidden="true" />
          Surplus Source Facility
        </span>
        <span className="inline-flex items-center gap-1.5 text-emerald-900">
          <span className="h-3 w-3 rounded-full border-2 border-emerald-700 bg-emerald-100" aria-hidden="true" />
          Healthy Facility
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 border-2 border-slate-600 bg-slate-100" aria-hidden="true" />
          Supplier Hub
        </span>
        <span className="inline-flex items-center gap-1.5 text-teal-900">
          <span className="inline-block h-0.5 w-5 bg-teal-700" aria-hidden="true" />
          Recommended Transfer
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Interactive SVG + Keyboard-accessible Node Selector */}
        <div className="space-y-4 xl:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <svg
              viewBox="0 0 760 430"
              className="h-auto w-full rounded-lg bg-slate-50"
              role="img"
              aria-label="Healthcare facility and supplier supply-chain network diagram"
            >
              <defs>
                <marker
                  id="arrow-transfer"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,0 L8,4 L0,8 Z" fill="#0f766e" />
                </marker>
                <marker
                  id="arrow-route"
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0 L7,3.5 L0,7 Z" fill="#64748b" />
                </marker>
              </defs>

              {/* Edges */}
              {network.edges.map((edge) => {
                const src = positions.get(edge.sourceId);
                const dst = positions.get(edge.targetId);
                if (!src || !dst) return null;
                const isRecommended = edge.edgeType === 'recommended_transfer';
                const isExisting = edge.edgeType === 'existing_transfer';
                return (
                  <g key={edge.id}>
                    <line
                      x1={src.x}
                      y1={src.y}
                      x2={dst.x}
                      y2={dst.y}
                      stroke={isRecommended ? '#0f766e' : isExisting ? '#2563eb' : '#94a3b8'}
                      strokeWidth={isRecommended ? 2.5 : 1.5}
                      strokeDasharray={isRecommended ? undefined : '5 4'}
                      markerEnd={isRecommended ? 'url(#arrow-transfer)' : 'url(#arrow-route)'}
                    />
                  </g>
                );
              })}

              {/* Suppliers (Squares) */}
              {network.supplierNodes.map((sup) => {
                const pos = positions.get(sup.id);
                if (!pos) return null;
                return (
                  <g key={sup.id} transform={`translate(${pos.x}, ${pos.y})`}>
                    <rect
                      x={-14}
                      y={-14}
                      width={28}
                      height={28}
                      rx={4}
                      fill="#f1f5f9"
                      stroke="#475569"
                      strokeWidth={2}
                    />
                    <text
                      y={-20}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="#334155"
                    >
                      {sup.name.split(' ')[0]} ({sup.leadTimeDays}d)
                    </text>
                  </g>
                );
              })}

              {/* Facilities (Interactive Circles) */}
              {network.facilityNodes.map((fac) => {
                const pos = positions.get(fac.id);
                if (!pos) return null;
                const meta = STATUS_META[fac.healthStatus];
                const isSelected = fac.id === selectedFacility.id;
                return (
                  <g
                    key={fac.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedFacilityId(fac.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      r={isSelected ? 24 : 20}
                      fill={meta.fill}
                      stroke={meta.stroke}
                      strokeWidth={isSelected ? 4 : 2.5}
                    />
                    <text
                      y={4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#0f172a"
                    >
                      {fac.healthScore}
                    </text>
                    <text
                      y={36}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#0f172a"
                    >
                      {fac.name.replace(/ \(Facility [A-F]\)/, '')}
                    </text>
                    <text
                      y={48}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill={meta.stroke}
                    >
                      {meta.text}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Keyboard-accessible facility buttons */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Select Facility to Inspect (Keyboard Accessible)
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {network.facilityNodes.map((fac) => {
                const isSelected = fac.id === selectedFacility.id;
                return (
                  <button
                    key={fac.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedFacilityId(fac.id)}
                    className={`rounded-lg border p-3 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-teal-800 bg-teal-50 ring-2 ring-teal-700'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p className="font-bold text-slate-900">{fac.name}</p>
                    <p className="mt-1 text-slate-600">
                      Status: <span className="font-semibold">{fac.healthStatus.replaceAll('_', ' ')}</span> · Health {fac.healthScore}/100
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Facility Inspector Panel */}
        <aside
          aria-label="Selected Facility Details"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-start gap-2.5 border-b border-slate-200 pb-3">
            <Building2 className="mt-0.5 h-5 w-5 text-teal-800" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">{selectedFacility.name}</h2>
              <p className="text-xs text-slate-600">
                {selectedFacility.location} · Score {selectedFacility.healthScore}/100 (
                {selectedFacility.healthStatus.replaceAll('_', ' ')})
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-4 text-xs">
            <div>
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                Critical & High-Risk Medicines ({selectedFacility.criticalMedicines.length})
              </h3>
              {selectedFacility.criticalMedicines.length === 0 ? (
                <p className="mt-1 text-slate-600">No critical or high-risk shortages here.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {selectedFacility.criticalMedicines.map((cm) => (
                    <li
                      key={cm.medicineId}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200 p-2"
                    >
                      <span className="font-semibold text-slate-900">{cm.medicineName}</span>
                      <RiskBadge
                        level={cm.riskCategory}
                        suffix={formatDaysRemaining(cm.daysToStockout)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                Expiry Risks ({selectedFacility.expiryRisks.length})
              </h3>
              {selectedFacility.expiryRisks.length === 0 ? (
                <p className="mt-1 text-slate-600">No near-expiry wastage risks at this facility.</p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {selectedFacility.expiryRisks.map((er) => (
                    <li key={er.batchId} className="rounded-md border border-amber-200 bg-amber-50/60 p-2">
                      <span className="font-semibold text-slate-900">
                        {er.medicineName} ({er.batchNumber})
                      </span>
                      <p className="text-slate-700">
                        {er.potentialWastageQuantity} {er.unit} at risk ({er.daysToExpiry}d left)
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="flex items-center gap-1 font-bold uppercase tracking-wide text-slate-700">
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                Transfer Corridors ({selectedFacility.pendingTransfers.length})
              </h3>
              {selectedFacility.pendingTransfers.length === 0 ? (
                <p className="mt-1 text-slate-600">No pending recommended transfers.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {selectedFacility.pendingTransfers.map((trf) => (
                    <li key={trf.id} className="rounded-md border border-teal-200 bg-teal-50/50 p-2">
                      <p className="font-semibold text-slate-900">
                        {trf.medicineName}: {trf.recommendedQuantity} {trf.unit}
                      </p>
                      <p className="text-slate-700">
                        {trf.sourceFacilityId === selectedFacility.id
                          ? `Outbound to ${trf.destinationFacilityName}`
                          : `Inbound from ${trf.sourceFacilityName}`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                Procurement Actions ({selectedFacility.procurementRecommendations.length})
              </h3>
              {selectedFacility.procurementRecommendations.length === 0 ? (
                <p className="mt-1 text-slate-600">No procurement orders pending.</p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {selectedFacility.procurementRecommendations.map((p) => (
                    <li key={p.id} className="rounded-md border border-slate-200 p-2">
                      <span className="font-semibold text-slate-900">
                        {p.medicineName}: Order {p.recommendedQuantity} {p.unit}
                      </span>
                      <p className="text-slate-600">
                        {p.suggestedOrderTiming.replaceAll('_', ' ')} · {p.supplierName}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
