import { Building2, PackageCheck, ShieldAlert, TrendingUp } from 'lucide-react';
import type { DashboardMetrics } from '../../types/api';
import { formatInr } from '../../utils/formatters';
import { MetricCard } from '../MetricCard';

export function DashboardKpiGrid({ metrics: m }: { metrics: DashboardMetrics }) {
  return (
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
  );
}
