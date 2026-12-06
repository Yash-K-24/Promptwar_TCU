import type { DemandAnomaly } from '../types/domain.js';
import { mean, roundTo, sanitizeNonNegative, standardDeviation } from '../utils/mathUtils.js';

/**
 * Statistical demand anomaly detector using baseline mean +/- 2 standard deviations
 * with a minimum variance floor to prevent false positives on steady low-volume items.
 */
export function detectDemandAnomaly(dailySeries: number[]): DemandAnomaly {
  const cleanSeries = dailySeries.map(sanitizeNonNegative);

  if (cleanSeries.length < 7) {
    return {
      detected: false,
      type: 'none',
      observedValue: cleanSeries.length > 0 ? roundTo(mean(cleanSeries), 2) : 0,
      expectedRange: { min: 0, max: 0 },
      deviationPercent: 0,
      zScore: 0,
      impactOnPrediction: 'Insufficient history (<7 days) for statistical anomaly detection.',
    };
  }

  // Compare recent 3-day window against preceding baseline window
  const recentWindowSize = Math.min(3, Math.floor(cleanSeries.length / 3));
  const baseline = cleanSeries.slice(0, cleanSeries.length - recentWindowSize);
  const recent = cleanSeries.slice(cleanSeries.length - recentWindowSize);

  const baselineMean = mean(baseline);
  const baselineStd = standardDeviation(baseline);
  const recentMean = mean(recent);

  // Effective standard deviation includes a 15% relative floor (and >= 1 unit) for low-noise series
  const effectiveStd = Math.max(baselineStd, baselineMean * 0.15, 1);
  const expectedMin = Math.max(0, roundTo(baselineMean - 2 * effectiveStd, 1));
  const expectedMax = roundTo(baselineMean + 2 * effectiveStd, 1);
  const zScore = roundTo((recentMean - baselineMean) / effectiveStd, 2);

  const deviationPercent =
    baselineMean > 0
      ? roundTo(((recentMean - baselineMean) / baselineMean) * 100, 1)
      : recentMean > 0
        ? 100
        : 0;

  if (recentMean > expectedMax && recentMean - baselineMean >= 2 && deviationPercent >= 35) {
    return {
      detected: true,
      type: 'spike',
      observedValue: roundTo(recentMean, 1),
      expectedRange: { min: expectedMin, max: expectedMax },
      deviationPercent,
      zScore,
      impactOnPrediction: `Surge detected (${roundTo(recentMean, 1)} vs expected ${expectedMin}–${expectedMax} units/day, +${deviationPercent}%). Forecast demand adjusted upward.`,
    };
  }

  if (
    baselineMean >= 3 &&
    recentMean < expectedMin &&
    baselineMean - recentMean >= 2 &&
    deviationPercent <= -40
  ) {
    return {
      detected: true,
      type: 'drop',
      observedValue: roundTo(recentMean, 1),
      expectedRange: { min: expectedMin, max: expectedMax },
      deviationPercent,
      zScore,
      impactOnPrediction: `Demand drop detected (${roundTo(recentMean, 1)} vs expected ${expectedMin}–${expectedMax} units/day, ${deviationPercent}%). Monitor for reduced usage or reporting lag.`,
    };
  }

  return {
    detected: false,
    type: 'none',
    observedValue: roundTo(recentMean, 1),
    expectedRange: { min: expectedMin, max: expectedMax },
    deviationPercent,
    zScore,
    impactOnPrediction: 'Recent consumption is within expected statistical bounds.',
  };
}
