import type {
  DemandAnomaly,
  DemandTrend,
  FacilityCriticality,
  MedicineCriticality,
  RiskAssessment,
  RiskFactor,
  RiskLevel,
} from '../types/domain.js';
import { clamp, roundTo } from '../utils/mathUtils.js';

export interface RiskScoringInput {
  currentStock: number;
  forecastDailyDemand: number;
  effectiveCoverageDays: number;
  safetyStock: number;
  supplierLeadTimeDays: number;
  incomingQuantity: number;
  demandTrend: DemandTrend;
  demandTrendPercent: number;
  coefficientOfVariation: number;
  supplierReliability: number;
  medicineCriticality: MedicineCriticality;
  facilityCriticality: FacilityCriticality;
  anomaly: DemandAnomaly;
}

export function mapScoreToRiskLevel(score: number): RiskLevel {
  const normalized = clamp(Math.round(score), 0, 100);
  if (normalized >= 75) return 'CRITICAL';
  if (normalized >= 50) return 'HIGH';
  if (normalized >= 25) return 'MODERATE';
  return 'LOW';
}

/**
 * Deterministic 0-100 Stockout Risk Scoring Engine.
 *
 * Weight breakdown (100 points total):
 * 1. Coverage vs Supplier Lead Time (0-55 pts)
 * 2. Safety Stock & Lead-Time Buffer Deficit (0-15 pts)
 * 3. Demand Trend & Anomaly Pressure (0-12 pts)
 * 4. Volatility & Supplier Reliability (0-8 pts)
 * 5. Medicine & Facility Criticality (0-10 pts)
 */
export function assessStockoutRisk(input: RiskScoringInput): RiskAssessment {
  const factors: RiskFactor[] = [];
  const evidence: string[] = [];

  const hasActiveDemand = input.forecastDailyDemand > 0.01;

  // 1. Coverage vs Lead Time (0-55 pts)
  let coveragePoints = 0;
  if (!hasActiveDemand) {
    coveragePoints = input.currentStock <= 0 ? 12 : 0;
  } else if (input.currentStock <= 0) {
    coveragePoints = 55;
  } else {
    const ratio = input.effectiveCoverageDays / Math.max(1, input.supplierLeadTimeDays);
    if (ratio <= 0.35) coveragePoints = 54;
    else if (ratio <= 0.55) coveragePoints = 52;
    else if (ratio <= 0.75) coveragePoints = 46;
    else if (ratio <= 0.95) coveragePoints = 40;
    else if (ratio <= 1.15) coveragePoints = 32;
    else if (ratio <= 1.5) coveragePoints = 20;
    else if (ratio <= 2.2) coveragePoints = 9;
    else coveragePoints = 2;
  }

  // Incoming shipment credit (reduces risk when scheduled shipment meaningfully offsets coverage gap)
  if (hasActiveDemand && input.incomingQuantity > 0 && coveragePoints > 0) {
    const incomingDays = input.incomingQuantity / input.forecastDailyDemand;
    const credit = Math.min(14, Math.round(incomingDays * 0.9));
    coveragePoints = Math.max(0, coveragePoints - credit);
  }

  factors.push({
    name: 'Stock Coverage vs Lead Time',
    points: coveragePoints,
    maxPoints: 55,
    detail: hasActiveDemand
      ? `${roundTo(input.effectiveCoverageDays, 1)} days coverage vs ${input.supplierLeadTimeDays} days supplier lead time`
      : 'Zero active daily demand recorded',
  });

  // 2. Safety Stock & Lead-Time Buffer Deficit (0-15 pts)
  let safetyPoints = 0;
  if (hasActiveDemand) {
    const leadTimeDemand = input.forecastDailyDemand * input.supplierLeadTimeDays;
    const protectionThreshold = Math.max(input.safetyStock, leadTimeDemand);
    if (input.currentStock <= 0) {
      safetyPoints = 15;
    } else if (input.currentStock < input.safetyStock) {
      safetyPoints = 15;
    } else if (protectionThreshold > 0 && input.currentStock < protectionThreshold) {
      const deficitRatio = 1 - input.currentStock / protectionThreshold;
      safetyPoints = clamp(Math.round(deficitRatio * 15) + 4, 4, 15);
    }
  }
  factors.push({
    name: 'Safety Stock & Reorder Gap',
    points: safetyPoints,
    maxPoints: 15,
    detail:
      safetyPoints > 0
        ? `Stock (${input.currentStock}) is below lead-time/safety threshold (${roundTo(Math.max(input.safetyStock, input.forecastDailyDemand * input.supplierLeadTimeDays), 0)})`
        : 'Current stock covers lead-time demand and safety buffer',
  });

  // 3. Demand Trend & Anomaly Pressure (0-12 pts)
  let trendPoints = 0;
  if (hasActiveDemand) {
    if (input.demandTrend === 'increasing') {
      trendPoints += clamp(Math.round(input.demandTrendPercent / 5), 2, 6);
    }
    if (input.anomaly.detected && input.anomaly.type === 'spike') {
      trendPoints += 6;
    }
  }
  trendPoints = clamp(trendPoints, 0, 12);
  factors.push({
    name: 'Demand Trend & Surge Anomaly',
    points: trendPoints,
    maxPoints: 12,
    detail:
      input.anomaly.detected && input.anomaly.type === 'spike'
        ? `Demand spike (+${input.anomaly.deviationPercent}%) compounding trend (${input.demandTrend})`
        : `Demand trend: ${input.demandTrend} (${input.demandTrendPercent >= 0 ? '+' : ''}${input.demandTrendPercent}%)`,
  });

  // 4. Volatility & Supplier Reliability (0-8 pts)
  let reliabilityPoints = 0;
  if (hasActiveDemand) {
    const cvPoints = clamp(Math.round(input.coefficientOfVariation * 10), 0, 4);
    const supplierRiskPoints = clamp(Math.round((1 - input.supplierReliability) * 20), 0, 4);
    reliabilityPoints = clamp(cvPoints + supplierRiskPoints, 0, 8);
  }
  factors.push({
    name: 'Volatility & Supplier Risk',
    points: reliabilityPoints,
    maxPoints: 8,
    detail: `Demand CV ${roundTo(input.coefficientOfVariation, 2)}, supplier reliability ${Math.round(input.supplierReliability * 100)}%`,
  });

  // 5. Criticality Modifier (0-10 pts)
  let criticalityPoints = 0;
  const medWeight =
    input.medicineCriticality === 'vital' ? 5 : input.medicineCriticality === 'essential' ? 3 : 1;
  const facWeight =
    input.facilityCriticality === 'critical' ? 5 : input.facilityCriticality === 'high' ? 3 : 1;
  if (!hasActiveDemand && input.currentStock > 0) {
    criticalityPoints = 0;
  } else if (input.effectiveCoverageDays <= input.supplierLeadTimeDays * 2) {
    criticalityPoints = clamp(medWeight + facWeight, 0, 10);
  } else {
    criticalityPoints = Math.min(3, Math.round((medWeight + facWeight) / 3));
  }
  factors.push({
    name: 'Clinical & Facility Criticality',
    points: criticalityPoints,
    maxPoints: 10,
    detail: `${input.medicineCriticality} medicine at ${input.facilityCriticality}-priority facility`,
  });

  const rawScore = factors.reduce((sum, f) => sum + f.points, 0);
  const score = clamp(Math.round(rawScore), 0, 100);
  const category = mapScoreToRiskLevel(score);

  evidence.push(`Current usable stock: ${input.currentStock} units`);
  evidence.push(`Forecast daily demand: ${roundTo(input.forecastDailyDemand, 2)} units/day`);
  evidence.push(
    hasActiveDemand
      ? `Estimated coverage: ${roundTo(input.effectiveCoverageDays, 1)} days (lead time: ${input.supplierLeadTimeDays} days)`
      : 'No active daily demand recorded'
  );
  if (input.incomingQuantity > 0) {
    evidence.push(`Incoming scheduled shipment: ${input.incomingQuantity} units`);
  }
  if (input.anomaly.detected) {
    evidence.push(input.anomaly.impactOnPrediction);
  }

  let recommendedAction = 'Continue routine inventory monitoring.';
  if (category === 'CRITICAL') {
    recommendedAction =
      input.effectiveCoverageDays < input.supplierLeadTimeDays
        ? 'Immediate inter-facility redistribution and emergency supplier procurement required.'
        : 'Expedite procurement order and evaluate nearby surplus transfer.';
  } else if (category === 'HIGH') {
    recommendedAction = 'Place replenishment order immediately and monitor daily burn rate.';
  } else if (category === 'MODERATE') {
    recommendedAction = 'Schedule upcoming procurement before stock reaches reorder point.';
  }

  return {
    score,
    category,
    contributingFactors: factors,
    evidence,
    recommendedAction,
  };
}
