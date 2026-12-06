import type { Facility, Medicine } from '../types/api';

interface SupplyFilterSelectsProps {
  idPrefix: string;
  facilities: Facility[];
  medicines: Medicine[];
  facilityId: string;
  medicineId: string;
  riskLevel: string;
  onFacilityChange: (value: string) => void;
  onMedicineChange: (value: string) => void;
  onRiskChange: (value: string) => void;
  includeScoreRangesInRisk?: boolean;
}

export function SupplyFilterSelects({
  idPrefix,
  facilities,
  medicines,
  facilityId,
  medicineId,
  riskLevel,
  onFacilityChange,
  onMedicineChange,
  onRiskChange,
  includeScoreRangesInRisk = false,
}: SupplyFilterSelectsProps) {
  return (
    <>
      <div>
        <label
          htmlFor={`${idPrefix}-facility`}
          className="block text-xs font-semibold text-slate-700"
        >
          Facility
        </label>
        <select
          id={`${idPrefix}-facility`}
          value={facilityId}
          onChange={(e) => onFacilityChange(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
        >
          <option value="">All Facilities</option>
          {facilities.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-medicine`}
          className="block text-xs font-semibold text-slate-700"
        >
          Medicine
        </label>
        <select
          id={`${idPrefix}-medicine`}
          value={medicineId}
          onChange={(e) => onMedicineChange(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
        >
          <option value="">All Medicines</option>
          {medicines.map((med) => (
            <option key={med.id} value={med.id}>
              {med.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-risk`} className="block text-xs font-semibold text-slate-700">
          Risk Level
        </label>
        <select
          id={`${idPrefix}-risk`}
          value={riskLevel}
          onChange={(e) => onRiskChange(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
        >
          <option value="">All Risk Levels</option>
          <option value="CRITICAL">
            {includeScoreRangesInRisk ? 'CRITICAL (75–100)' : 'CRITICAL'}
          </option>
          <option value="HIGH">{includeScoreRangesInRisk ? 'HIGH (50–74)' : 'HIGH'}</option>
          <option value="MODERATE">
            {includeScoreRangesInRisk ? 'MODERATE (25–49)' : 'MODERATE'}
          </option>
          <option value="LOW">{includeScoreRangesInRisk ? 'LOW (0–24)' : 'LOW'}</option>
        </select>
      </div>
    </>
  );
}
