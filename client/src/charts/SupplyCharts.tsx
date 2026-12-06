import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardMetrics, DemandTrendPoint } from '../types/api';

export function DemandTrendChart({ data }: { data: DemandTrendPoint[] }) {
  const latest = data[data.length - 1];
  const earliest = data[0];

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Network Daily Demand Trend (30 Days)</h3>
          <p className="text-xs text-slate-600">
            Aggregate daily unit consumption vs 7-day rolling average
          </p>
        </div>
        {latest ? (
          <span className="text-xs font-semibold text-teal-800">
            Latest: {latest.totalConsumption} units (7d avg: {latest.movingAverage7d})
          </span>
        ) : null}
      </div>

      {data.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-600">
          No consumption records match the selected date range.
        </p>
      ) : (
        <div
          className="mt-3 h-60 w-full"
          role="img"
          aria-label="30-day network medicine consumption trend chart"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(val: string) => val.slice(5)}
              />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="totalConsumption"
                name="Daily Consumption"
                stroke="#0f766e"
                fill="#ccfbf1"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="movingAverage7d"
                name="7-Day Moving Avg"
                stroke="#1e40af"
                fill="none"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <figcaption className="mt-2 text-xs text-slate-600">
        {latest && earliest
          ? `Summary: Consumption moved from ${earliest.totalConsumption} units (${earliest.date}) to ${latest.totalConsumption} units (${latest.date}), with a 7-day moving average of ${latest.movingAverage7d} units/day.`
          : 'No trend data available.'}
      </figcaption>
    </figure>
  );
}

export function RiskDistributionChart({ metrics }: { metrics: DashboardMetrics }) {
  const chartData = [
    { level: 'CRITICAL', count: metrics.criticalStockoutRisks, fill: '#b91c1c' },
    { level: 'HIGH', count: metrics.highRiskMedicines, fill: '#c2410c' },
    { level: 'MODERATE', count: metrics.moderateRiskMedicines, fill: '#b45309' },
    { level: 'LOW', count: metrics.lowRiskMedicines, fill: '#047857' },
  ];

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <h3 className="text-sm font-bold text-slate-900">Supply Risk Overview</h3>
      <p className="text-xs text-slate-600">
        Facility-medicine pairs segmented by deterministic 0–100 risk score
      </p>

      <div
        className="mt-3 h-60 w-full"
        role="img"
        aria-label="Bar chart of medicine risk level distribution"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#334155' }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
            <Tooltip />
            <Bar dataKey="count" name="Tracked Pairs" radius={[6, 6, 0, 0]}>
              {chartData.map((entry) => (
                <Cell key={entry.level} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <figcaption className="mt-2 text-xs text-slate-600">
        Summary: {metrics.criticalStockoutRisks} Critical, {metrics.highRiskMedicines} High,{' '}
        {metrics.moderateRiskMedicines} Moderate, and {metrics.lowRiskMedicines} Low risk items.
      </figcaption>
    </figure>
  );
}
