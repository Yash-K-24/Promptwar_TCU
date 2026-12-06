import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { InventoryResponse, InventoryRow } from '../../types/api';
import { formatDaysRemaining } from '../../utils/formatters';
import { ExpiryBadge, RiskBadge } from '../StatusBadge';

interface InventoryTableProps {
  data: InventoryResponse;
  page: number;
  onPageChange: (nextPage: number) => void;
  onInspect: (row: InventoryRow) => void;
}

export function InventoryTable({ data, page, onPageChange, onInspect }: InventoryTableProps) {
  return (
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
                  <p className="text-slate-600">{formatDaysRemaining(row.daysOfStockRemaining)}</p>
                </td>
                <td className="px-4 py-3">
                  <RiskBadge level={row.riskLevel} suffix={`${row.riskScore}/100`} />
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onInspect(row)}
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
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </button>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
