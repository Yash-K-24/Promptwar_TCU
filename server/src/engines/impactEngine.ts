import type {
  ExpectedImpact,
  FacilityCriticality,
  MedicineCriticality,
  StockoutForecast,
} from '../types/domain.js';
import { roundTo } from '../utils/mathUtils.js';
import { assessStockoutRisk } from './riskEngine.js';

const EMERGENCY_PROCUREMENT_PREMIUM = 1.45;

export function calculateRedistributionImpact(params: {
  destinationForecast: StockoutForecast;
  transferQuantity: number;
  unitsSavedFromExpiry: number;
  unitCostInr: number;
  medicineCriticality: MedicineCriticality;
  facilityCriticality: FacilityCriticality;
  supplierReliability: number;
}): ExpectedImpact {
  const { destinationForecast, transferQuantity, unitsSavedFromExpiry, unitCostInr } = params;
  const newStock = destinationForecast.currentStock + transferQuantity;
  const newCoverageDays =
    destinationForecast.forecastDailyDemand > 0.01
      ? roundTo(newStock / destinationForecast.forecastDailyDemand, 1)
      : destinationForecast.effectiveCoverageDays;

  const afterRisk = assessStockoutRisk({
    currentStock: newStock,
    forecastDailyDemand: destinationForecast.forecastDailyDemand,
    effectiveCoverageDays: newCoverageDays,
    safetyStock: destinationForecast.safetyStock,
    supplierLeadTimeDays: destinationForecast.supplierLeadTimeDays,
    incomingQuantity: destinationForecast.incomingQuantity,
    demandTrend: destinationForecast.demandTrend,
    demandTrendPercent: destinationForecast.demandTrendPercent,
    coefficientOfVariation: destinationForecast.coefficientOfVariation,
    supplierReliability: params.supplierReliability,
    medicineCriticality: params.medicineCriticality,
    facilityCriticality: params.facilityCriticality,
    anomaly: destinationForecast.anomaly,
  });

  const additionalCoverageDays =
    destinationForecast.forecastDailyDemand > 0.01
      ? roundTo(transferQuantity / destinationForecast.forecastDailyDemand, 1)
      : 0;

  const wastageAvoidedInr = roundTo(unitsSavedFromExpiry * unitCostInr, 0);
  const emergencyProcurementAvoidedInr = roundTo(
    transferQuantity * unitCostInr * EMERGENCY_PROCUREMENT_PREMIUM,
    0
  );

  return {
    riskBefore: destinationForecast.risk.category,
    riskAfter: afterRisk.category,
    riskScoreReduction: Math.max(0, destinationForecast.risk.score - afterRisk.score),
    unitsSavedFromExpiry,
    facilitiesProtected: 1,
    additionalCoverageDays,
    emergencyProcurementAvoidedInr,
    wastageAvoidedInr,
    summary: `Risk ${destinationForecast.risk.category} → ${afterRisk.category} (+${additionalCoverageDays}d coverage${unitsSavedFromExpiry > 0 ? `, ${unitsSavedFromExpiry} near-expiry units saved` : ''}).`,
  };
}

export function calculateProcurementImpact(params: {
  forecast: StockoutForecast;
  orderQuantity: number;
  inboundTransferQuantity: number;
  unitCostInr: number;
  medicineCriticality: MedicineCriticality;
  facilityCriticality: FacilityCriticality;
  supplierReliability: number;
}): ExpectedImpact {
  const { forecast, orderQuantity, inboundTransferQuantity, unitCostInr } = params;
  const projectedStock =
    forecast.currentStock + forecast.incomingQuantity + inboundTransferQuantity + orderQuantity;
  const newCoverageDays =
    forecast.forecastDailyDemand > 0.01
      ? roundTo(projectedStock / forecast.forecastDailyDemand, 1)
      : forecast.effectiveCoverageDays;

  const afterRisk = assessStockoutRisk({
    currentStock: projectedStock,
    forecastDailyDemand: forecast.forecastDailyDemand,
    effectiveCoverageDays: newCoverageDays,
    safetyStock: forecast.safetyStock,
    supplierLeadTimeDays: forecast.supplierLeadTimeDays,
    incomingQuantity: forecast.incomingQuantity,
    demandTrend: forecast.demandTrend,
    demandTrendPercent: forecast.demandTrendPercent,
    coefficientOfVariation: forecast.coefficientOfVariation,
    supplierReliability: params.supplierReliability,
    medicineCriticality: params.medicineCriticality,
    facilityCriticality: params.facilityCriticality,
    anomaly: forecast.anomaly,
  });

  const additionalCoverageDays =
    forecast.forecastDailyDemand > 0.01
      ? roundTo(orderQuantity / forecast.forecastDailyDemand, 1)
      : 0;

  // Timely scheduled/standard procurement avoids paying the 45% emergency spot surcharge
  const emergencyProcurementAvoidedInr = roundTo(
    orderQuantity * unitCostInr * (EMERGENCY_PROCUREMENT_PREMIUM - 1),
    0
  );

  return {
    riskBefore: forecast.risk.category,
    riskAfter: afterRisk.category,
    riskScoreReduction: Math.max(0, forecast.risk.score - afterRisk.score),
    unitsSavedFromExpiry: 0,
    facilitiesProtected: 1,
    additionalCoverageDays,
    emergencyProcurementAvoidedInr,
    wastageAvoidedInr: 0,
    summary: `Post-replenishment risk ${forecast.risk.category} → ${afterRisk.category} (+${additionalCoverageDays}d coverage).`,
  };
}
