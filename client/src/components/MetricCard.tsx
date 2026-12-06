import type { ReactNode } from 'react';

interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'default' | 'critical' | 'warning' | 'positive';
  icon?: ReactNode;
}

const TONE_BORDER: Record<NonNullable<MetricCardProps['tone']>, string> = {
  default: 'border-slate-200 bg-white',
  critical: 'border-red-200 bg-red-50/40',
  warning: 'border-amber-200 bg-amber-50/40',
  positive: 'border-teal-200 bg-teal-50/40',
};

export function MetricCard({
  label,
  value,
  subtext,
  tone = 'default',
  icon,
}: MetricCardProps) {
  return (
    <div className={`rounded-xl border p-4 shadow-xs ${TONE_BORDER[tone]}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</p>
        {icon ? <span className="text-slate-600">{icon}</span> : null}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {subtext ? <p className="mt-1 text-xs text-slate-600">{subtext}</p> : null}
    </div>
  );
}
