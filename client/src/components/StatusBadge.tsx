import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, Info } from 'lucide-react';
import type { ExpiryStatus, RiskLevel } from '../types/api';

interface RiskBadgeProps {
  level: RiskLevel;
  suffix?: string;
}

const RISK_STYLES: Record<RiskLevel, string> = {
  CRITICAL: 'bg-red-50 text-red-900 border-red-300',
  HIGH: 'bg-orange-50 text-orange-900 border-orange-300',
  MODERATE: 'bg-amber-50 text-amber-900 border-amber-300',
  LOW: 'bg-emerald-50 text-emerald-900 border-emerald-300',
};

export function RiskBadge({ level, suffix }: RiskBadgeProps) {
  const Icon =
    level === 'CRITICAL'
      ? AlertOctagon
      : level === 'HIGH'
        ? AlertTriangle
        : level === 'MODERATE'
          ? Info
          : CheckCircle2;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${RISK_STYLES[level]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {level}
        {suffix ? ` — ${suffix}` : ''}
      </span>
    </span>
  );
}

const EXPIRY_STYLES: Record<ExpiryStatus, string> = {
  EXPIRED: 'bg-red-100 text-red-950 border-red-400',
  CRITICAL_EXPIRY: 'bg-red-50 text-red-900 border-red-300',
  HIGH_EXPIRY_RISK: 'bg-orange-50 text-orange-900 border-orange-300',
  MODERATE_EXPIRY_RISK: 'bg-amber-50 text-amber-900 border-amber-300',
  SAFE: 'bg-emerald-50 text-emerald-900 border-emerald-300',
};

const EXPIRY_LABELS: Record<ExpiryStatus, string> = {
  EXPIRED: 'Expired',
  CRITICAL_EXPIRY: 'Critical Expiry',
  HIGH_EXPIRY_RISK: 'High Expiry Risk',
  MODERATE_EXPIRY_RISK: 'Moderate Expiry',
  SAFE: 'Safe Shelf Life',
};

export function ExpiryBadge({
  status,
  daysToExpiry,
}: {
  status: ExpiryStatus;
  daysToExpiry?: number;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${EXPIRY_STYLES[status]}`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {EXPIRY_LABELS[status]}
        {daysToExpiry !== undefined && daysToExpiry > -500
          ? daysToExpiry < 0
            ? ` (${Math.abs(daysToExpiry)}d ago)`
            : ` (${daysToExpiry}d)`
          : ''}
      </span>
    </span>
  );
}
