import type { AiExplanationRequest, AiExplanationResult } from '../types/domain.js';

export function generateDeterministicExplanation(
  targetType: AiExplanationRequest['targetType'],
  facts: Record<string, string | number | boolean | null>,
  reasonNote = 'AI explanation unavailable — using verified rule-based explanation.'
): AiExplanationResult {
  const medicine = String(facts.medicine ?? 'Selected medicine');
  const facility = String(facts.facility ?? 'Selected facility');

  let headline = `${medicine} supply intelligence summary`;
  let explanation = '';
  const keyFactors: string[] = [];
  let recommendedNextStep = 'Review deterministic action plan and confirm execution.';

  if (targetType === 'redistribution') {
    const source = String(facts.sourceFacility ?? 'Surplus facility');
    const qty = Number(facts.recommendedTransfer ?? 0);
    const unit = String(facts.unit ?? 'units');
    const coverage = facts.daysToStockout ?? 'critical';
    const leadTime = Number(facts.supplierLeadTime ?? 0);
    const transportDays = Number(facts.transportDays ?? 1);
    const saved = Number(facts.unitsSavedFromExpiry ?? 0);

    headline = `Transfer ${qty} ${unit} of ${medicine} from ${source} to ${facility}`;
    explanation =
      `${facility} is at ${String(facts.risk ?? 'HIGH')} stockout risk because current inventory covers approximately ` +
      `${String(coverage)} days while supplier replenishment requires ${leadTime} days. ` +
      `${source} holds sufficient safe surplus above its safety stock, so transferring ${qty} ${unit} ` +
      `(transit: ${transportDays} day(s)) bridges the gap safely.` +
      (saved > 0
        ? ` This FEFO transfer also rescues ${saved} near-expiry ${unit} from wastage.`
        : '');

    keyFactors.push(
      `Destination coverage: ${String(coverage)} days vs ${leadTime}d supplier lead time`
    );
    keyFactors.push(
      `Source surplus verified above safety stock (${String(facts.sourceSafetyStock ?? 0)} ${unit} protected)`
    );
    keyFactors.push(`Expected impact: ${String(facts.impactSummary ?? 'Reduces stockout risk')}`);
    recommendedNextStep = `Dispatch ${qty} ${unit} via inter-facility transfer from ${source} using FEFO batch allocation.`;
  } else if (targetType === 'procurement') {
    const orderQty = Number(facts.recommendedOrder ?? 0);
    const unit = String(facts.unit ?? 'units');
    const supplier = String(facts.supplier ?? 'assigned supplier');
    const timing = String(facts.suggestedTiming ?? 'ORDER_NOW');
    const gap = Boolean(facts.replenishmentGapDetected);

    headline = `${timing.replaceAll('_', ' ')}: Order ${orderQty} ${unit} of ${medicine}`;
    explanation =
      `${facility} requires ${orderQty} ${unit} of ${medicine} from ${supplier} because projected consumption ` +
      `during the ${String(facts.leadTimeDays ?? 0)}-day replenishment window plus safety stock (${String(facts.safetyStock ?? 0)} ${unit}) ` +
      `exceeds effective inventory (${String(facts.currentStock ?? 0)} on hand, ${String(facts.incomingQuantity ?? 0)} incoming, ` +
      `${String(facts.inboundTransferQuantity ?? 0)} inbound transfer).` +
      (gap
        ? ' Replenishment gap detected: supplier lead time exceeds current stock coverage.'
        : '');

    keyFactors.push(
      `Current stock: ${String(facts.currentStock ?? 0)} ${unit}; Reorder point: ${String(facts.reorderPoint ?? 0)} ${unit}`
    );
    keyFactors.push(`Forecast daily consumption: ${String(facts.dailyDemand ?? 0)} ${unit}/day`);
    keyFactors.push(
      `Estimated order value: ₹${Number(facts.estimatedCostInr ?? 0).toLocaleString('en-IN')}`
    );
    recommendedNextStep = gap
      ? `Trigger immediate emergency order with ${supplier} and prioritize inbound redistribution.`
      : `Issue standard purchase order of ${orderQty} ${unit} to ${supplier}.`;
  } else if (targetType === 'expiry') {
    const batch = String(facts.batchNumber ?? 'Batch');
    const daysToExpiry = Number(facts.daysToExpiry ?? 0);
    const wasteQty = Number(facts.potentialWastageQuantity ?? 0);
    const unit = String(facts.unit ?? 'units');

    headline = `Expiry Risk: ${batch} (${medicine}) at ${facility}`;
    explanation =
      daysToExpiry < 0
        ? `Batch ${batch} (${String(facts.quantity ?? 0)} ${unit}) expired ${Math.abs(daysToExpiry)} days ago and has been excluded from usable stock.`
        : `Batch ${batch} expires in ${daysToExpiry} days. At current demand (${String(facts.dailyDemand ?? 0)} ${unit}/day), ` +
          `approximately ${String(facts.expectedConsumptionBeforeExpiry ?? 0)} ${unit} will be consumed locally, ` +
          `leaving ${wasteQty} ${unit} at potential expiry wastage risk.`;

    keyFactors.push(`FEFO Rank: #${String(facts.fefoRank ?? 1)}`);
    keyFactors.push(
      `Potential wastage value: ₹${Number(facts.potentialWastageValueInr ?? 0).toLocaleString('en-IN')}`
    );
    recommendedNextStep = String(
      facts.recommendation ?? 'Prioritize FEFO dispensing or redistribute surplus.'
    );
  } else if (targetType === 'simulation') {
    headline = `Simulation Impact: ${String(facts.scenarioName ?? 'What-If Scenario')}`;
    explanation =
      `Under the simulated disruption (demand ${Number(facts.demandChangePercent ?? 0) >= 0 ? '+' : ''}${String(facts.demandChangePercent ?? 0)}%, ` +
      `lead time ${Number(facts.leadTimeDeltaDays ?? 0) >= 0 ? '+' : ''}${String(facts.leadTimeDeltaDays ?? 0)} days), ` +
      `critical stockout risks changed from ${String(facts.criticalBefore ?? 0)} to ${String(facts.criticalAfter ?? 0)}. ` +
      `The optimization engines updated transfer recommendations (${String(facts.transfersBefore ?? 0)} → ${String(facts.transfersAfter ?? 0)}) ` +
      `and procurement volume accordingly.`;

    keyFactors.push(
      `Critical risks: ${String(facts.criticalBefore ?? 0)} → ${String(facts.criticalAfter ?? 0)}`
    );
    keyFactors.push(
      `Additional procurement needed: ${String(facts.additionalProcurementUnits ?? 0)} units`
    );
    recommendedNextStep =
      'Pre-position surplus transfers and adjust reorder triggers before disruption onset.';
  } else {
    const coverage = facts.daysToStockout ?? 'N/A';
    const leadTime = Number(facts.supplierLeadTime ?? 0);
    headline = `${String(facts.risk ?? 'MODERATE')} Risk: ${medicine} at ${facility}`;
    explanation =
      `${facility} holds ${String(facts.currentStock ?? 0)} ${String(facts.unit ?? 'units')} of ${medicine} ` +
      `against a forecast demand of ${String(facts.dailyDemand ?? 0)}/day, providing approximately ${String(coverage)} days of coverage ` +
      `compared to a ${leadTime}-day supplier lead time (Risk Score: ${String(facts.riskScore ?? 0)}/100).`;

    keyFactors.push(
      `Confidence: ${String(facts.confidenceLevel ?? 'MEDIUM')} (${String(facts.historyDays ?? 0)}d history)`
    );
    keyFactors.push(
      `Safety stock threshold: ${String(facts.safetyStock ?? 0)} ${String(facts.unit ?? 'units')}`
    );
    if (facts.anomalyDetected) {
      keyFactors.push(`Demand anomaly detected: ${String(facts.anomalySummary ?? '')}`);
    }
    recommendedNextStep = String(
      facts.recommendedAction ?? 'Monitor consumption and initiate replenishment.'
    );
  }

  return {
    status: 'fallback',
    model: 'deterministic-rule-engine-v1',
    notice: reasonNote,
    headline,
    explanation,
    keyFactors,
    recommendedNextStep,
    verifiedFacts: facts,
    generatedAt: new Date().toISOString(),
  };
}
