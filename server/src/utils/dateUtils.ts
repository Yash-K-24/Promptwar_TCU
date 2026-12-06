const MS_PER_DAY = 86_400_000;

/**
 * Parses an ISO date string (YYYY-MM-DD or full ISO timestamp) strictly into UTC midnight Date.
 * Returns null for invalid or malformed dates rather than producing NaN Dates.
 */
export function parseIsoDateStrict(value: string | undefined | null): Date | null {
  if (!value || typeof value !== 'string') {
    return null;
  }
  const datePart = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return null;
  }
  const [yearStr, monthStr, dayStr] = datePart.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/**
 * Returns whole day difference (target - reference) in UTC days.
 * Returns null if either date is invalid.
 */
export function diffDaysUtc(targetIso: string, referenceIso: string): number | null {
  const target = parseIsoDateStrict(targetIso);
  const reference = parseIsoDateStrict(referenceIso);
  if (!target || !reference) {
    return null;
  }
  return Math.round((target.getTime() - reference.getTime()) / MS_PER_DAY);
}

/**
 * Adds a whole number of days to an ISO YYYY-MM-DD date string.
 */
export function addDaysIso(baseIso: string, days: number): string {
  const parsed = parseIsoDateStrict(baseIso);
  if (!parsed) {
    return baseIso;
  }
  const next = new Date(parsed.getTime() + Math.round(days) * MS_PER_DAY);
  return next.toISOString().slice(0, 10);
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
