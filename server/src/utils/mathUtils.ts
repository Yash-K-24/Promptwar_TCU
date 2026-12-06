export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function sanitizeNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

export function mean(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const v of values) {
    sum += sanitizeNonNegative(v);
  }
  return sum / values.length;
}

export function standardDeviation(values: number[]): number {
  if (values.length <= 1) {
    return 0;
  }
  const avg = mean(values);
  let squaredDiffSum = 0;
  for (const v of values) {
    const clean = sanitizeNonNegative(v);
    squaredDiffSum += (clean - avg) ** 2;
  }
  // Sample standard deviation (n - 1) for realistic demand variability estimation
  return Math.sqrt(squaredDiffSum / (values.length - 1));
}

/**
 * Computes Haversine distance in km and converts to deterministic inter-facility transport days.
 */
export function calculateTransportDays(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (lat1 === lat2 && lon1 === lon2) {
    return 1;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = earthRadiusKm * c;

  if (distanceKm <= 40) return 1;
  if (distanceKm <= 160) return 2;
  if (distanceKm <= 380) return 3;
  return 4;
}
