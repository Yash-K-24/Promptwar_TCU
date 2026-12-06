import { ArrowRight, Bot, ShieldCheck } from 'lucide-react';
import type {
  AiExplanationRequest,
  ProcurementRecommendation,
  RedistributionRecommendation,
  StockoutForecast,
} from '../../types/api';
import { formatDaysRemaining, formatInr } from '../../utils/formatters';
import { RiskBadge } from '../StatusBadge';

interface PriorityInterventionBannerProps {
  topAlert?: StockoutForecast;
  topTransfer?: RedistributionRecommendation;
  topProcurement?: ProcurementRecommendation;
  onExplain: (req: AiExplanationRequest) => void;
}

/**
 * Surfaces the end-to-end prevention story at the top of the command view:
 * At-Risk Medicine -> Why/When -> Surplus Match -> Transfer -> Net Procurement -> Expected Impact.
 */
export function PriorityInterventionBanner({
  topAlert,
  topTransfer,
  topProcurement,
  onExplain,
}: PriorityInterventionBannerProps) {
  if (!topAlert && !topTransfer) {
    return null;
  }

  const focusMedicine = topTransfer?.medicineName ?? topAlert?.medicineName ?? 'Essential Medicine';
  const focusFacility =
    topTransfer?.destinationFacilityName ?? topAlert?.facilityName ?? 'Facility';
  const matchedProc = topTransfer ? topProcurement : topProcurement;

  return (
    <section
      aria-labelledby="priority-intervention-heading"
      className="rounded-xl border border-teal-200 bg-teal-50/50 p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-teal-800" aria-hidden="true" />
          <div>
            <h2 id="priority-intervention-heading" className="text-base font-bold text-slate-900">
              Priority Stockout Prevention Plan: {focusMedicine} at {focusFacility}
            </h2>
            <p className="text-xs text-slate-700">
              Predict shortage → Detect expiry & surplus → Redistribute first → Procure net gap →
              Verify impact
            </p>
          </div>
        </div>
        {topTransfer ? (
          <button
            type="button"
            onClick={() =>
              onExplain({
                targetType: 'redistribution',
                targetId: topTransfer.id,
                facilityId: topTransfer.destinationFacilityId,
                medicineId: topTransfer.medicineId,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-50"
          >
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            Explain Priority Plan
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 text-xs md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="font-bold uppercase tracking-wide text-slate-600">1. Risk & Evidence</p>
          {topAlert ? (
            <>
              <div className="mt-1.5">
                <RiskBadge
                  level={topAlert.risk.category}
                  suffix={formatDaysRemaining(topAlert.daysToStockout)}
                />
              </div>
              <p className="mt-1.5 text-slate-700">
                Stock:{' '}
                <span className="font-semibold">
                  {topAlert.currentStock} {topAlert.unit}
                </span>{' '}
                · Burn: <span className="font-semibold">{topAlert.forecastDailyDemand}/day</span> (
                {topAlert.demandTrend}) · Lead time:{' '}
                <span className="font-semibold">{topAlert.supplierLeadTimeDays}d</span>
              </p>
            </>
          ) : (
            <p className="mt-1.5 text-slate-700">
              No acute shortage detected under active filters.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="font-bold uppercase tracking-wide text-slate-600">
            2. Redistribution Action
          </p>
          {topTransfer ? (
            <>
              <p className="mt-1.5 flex flex-wrap items-center gap-1 font-semibold text-slate-900">
                <span>{topTransfer.sourceFacilityName}</span>
                <ArrowRight className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>{topTransfer.destinationFacilityName}</span>
              </p>
              <p className="mt-1 text-slate-700">
                Transfer{' '}
                <span className="font-bold text-teal-900">
                  {topTransfer.recommendedQuantity} {topTransfer.unit}
                </span>{' '}
                ({topTransfer.transportDays}d transit). Source safety stock (
                {topTransfer.sourceSafetyStock} {topTransfer.unit}) remains protected.
              </p>
            </>
          ) : (
            <p className="mt-1.5 text-slate-700">
              No feasible source surplus found; supplier procurement required.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="font-bold uppercase tracking-wide text-slate-600">3. Net Procurement</p>
          {matchedProc ? (
            <>
              <p className="mt-1.5 font-semibold text-slate-900">
                Order {matchedProc.recommendedQuantity} {matchedProc.unit} of{' '}
                {matchedProc.medicineName}
              </p>
              <p className="mt-1 text-slate-700">
                {matchedProc.suggestedOrderTiming.replaceAll('_', ' ')} via{' '}
                {matchedProc.supplierName}
                {matchedProc.inboundTransferQuantity > 0
                  ? ` (net after ${matchedProc.inboundTransferQuantity} inbound transfer)`
                  : ''}
              </p>
            </>
          ) : (
            <p className="mt-1.5 text-slate-700">
              Redistribution covers immediate gap without additional supplier order.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-teal-200 bg-white p-3">
          <p className="font-bold uppercase tracking-wide text-teal-900">4. Expected Impact</p>
          {topTransfer ? (
            <>
              <p className="mt-1.5 font-semibold text-slate-900">
                {topTransfer.expectedImpact.summary}
              </p>
              <p className="mt-1 text-slate-700">
                Emergency spend avoided:{' '}
                <span className="font-bold text-teal-900">
                  {formatInr(topTransfer.expectedImpact.emergencyProcurementAvoidedInr)}
                </span>
                {topTransfer.expectedImpact.unitsSavedFromExpiry > 0
                  ? ` · ${topTransfer.expectedImpact.unitsSavedFromExpiry} expiry units rescued`
                  : ''}
              </p>
            </>
          ) : matchedProc ? (
            <p className="mt-1.5 text-slate-700">{matchedProc.expectedImpact.summary}</p>
          ) : (
            <p className="mt-1.5 text-slate-700">Network coverage maintained.</p>
          )}
        </div>
      </div>
    </section>
  );
}
