import type { ExpiryStatus, RiskLevel } from '../types/api';

export function formatInr(value: number): string {
  if (!Number.isFinite(value)) return '₹0';
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function formatDaysRemaining(days: number | null): string {
  if (days === null) return 'No active burn (0/day)';
  if (!Number.isFinite(days)) return 'N/A';
  if (days <= 0) return '0 days (Out of stock)';
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function formatExpiryLabel(status: ExpiryStatus, daysToExpiry: number): string {
  if (daysToExpiry < -500) return 'Invalid expiry date';
  if (status === 'EXPIRED') return `Expired (${Math.abs(daysToExpiry)}d ago)`;
  if (daysToExpiry === 0) return 'Expires today';
  return `${daysToExpiry}d to expiry`;
}

export function riskLabelText(level: RiskLevel, days: number | null): string {
  if (days === null) return `${level} — No active burn`;
  return `${level} — ${days}d remaining`;
}
