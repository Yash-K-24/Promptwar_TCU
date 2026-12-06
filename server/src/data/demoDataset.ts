import type {
  ConsumptionRecord,
  ExistingTransfer,
  Facility,
  IncomingShipment,
  InventoryBatch,
  Medicine,
  Supplier,
  SupplyChainDataset,
} from '../types/domain.js';
import { addDaysIso } from '../utils/dateUtils.js';

/**
 * Deterministic linear congruential PRNG so demo data is reproducible across runs
 * without committing large static JSON files.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export const DEMO_FACILITIES: Facility[] = [
  {
    id: 'fac-a',
    name: 'Metro General Hospital (Facility A)',
    type: 'hospital',
    location: 'Central District',
    latitude: 19.076,
    longitude: 72.8777,
    capacity: 12000,
    criticality: 'critical',
  },
  {
    id: 'fac-b',
    name: 'Central Medical Depot (Facility B)',
    type: 'depot',
    location: 'North Logistics Zone',
    latitude: 19.2183,
    longitude: 72.9781,
    capacity: 45000,
    criticality: 'high',
  },
  {
    id: 'fac-c',
    name: 'South Maternal Care Hospital (Facility C)',
    type: 'hospital',
    location: 'South Harbor',
    latitude: 18.922,
    longitude: 72.8347,
    capacity: 8500,
    criticality: 'critical',
  },
  {
    id: 'fac-d',
    name: 'North Rural Health Center (Facility D)',
    type: 'health_center',
    location: 'Hillside Rural Block',
    latitude: 20.0059,
    longitude: 73.7898,
    capacity: 5000,
    criticality: 'high',
  },
  {
    id: 'fac-e',
    name: 'East Community Clinic (Facility E)',
    type: 'clinic',
    location: 'Eastern Suburb',
    latitude: 18.5204,
    longitude: 73.8567,
    capacity: 4200,
    criticality: 'standard',
  },
  {
    id: 'fac-f',
    name: 'West Primary Health Unit (Facility F)',
    type: 'health_center',
    location: 'Coastal Belt',
    latitude: 19.4564,
    longitude: 72.7925,
    capacity: 4800,
    criticality: 'high',
  },
];

export const DEMO_MEDICINES: Medicine[] = [
  {
    id: 'med-amox',
    name: 'Amoxicillin 500mg',
    genericName: 'Amoxicillin Trihydrate',
    category: 'Antibiotics',
    unit: 'capsules',
    criticality: 'essential',
    unitCostInr: 8,
    shelfLifeDays: 730,
  },
  {
    id: 'med-ins',
    name: 'Insulin Glargine 100IU/mL',
    genericName: 'Insulin Glargine',
    category: 'Endocrine',
    unit: 'vials',
    criticality: 'vital',
    unitCostInr: 420,
    shelfLifeDays: 540,
  },
  {
    id: 'med-ceft',
    name: 'Ceftriaxone 1g Injection',
    genericName: 'Ceftriaxone Sodium',
    category: 'Antibiotics',
    unit: 'vials',
    criticality: 'vital',
    unitCostInr: 95,
    shelfLifeDays: 730,
  },
  {
    id: 'med-epi',
    name: 'Epinephrine 1mg/mL',
    genericName: 'Adrenaline Bitartrate',
    category: 'Emergency Care',
    unit: 'ampoules',
    criticality: 'vital',
    unitCostInr: 65,
    shelfLifeDays: 540,
  },
  {
    id: 'med-oxy',
    name: 'Oxytocin 10IU/mL',
    genericName: 'Oxytocin',
    category: 'Maternal Care',
    unit: 'ampoules',
    criticality: 'vital',
    unitCostInr: 35,
    shelfLifeDays: 365,
  },
  {
    id: 'med-ors',
    name: 'Oral Rehydration Salts (WHO)',
    genericName: 'ORS Glucose-Electrolyte',
    category: 'Pediatrics',
    unit: 'sachets',
    criticality: 'essential',
    unitCostInr: 12,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-par',
    name: 'Paracetamol 500mg',
    genericName: 'Acetaminophen',
    category: 'Analgesics',
    unit: 'tablets',
    criticality: 'standard',
    unitCostInr: 2,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-met',
    name: 'Metformin 500mg',
    genericName: 'Metformin Hydrochloride',
    category: 'Endocrine',
    unit: 'tablets',
    criticality: 'essential',
    unitCostInr: 4,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-aml',
    name: 'Amlodipine 5mg',
    genericName: 'Amlodipine Besylate',
    category: 'Cardiovascular',
    unit: 'tablets',
    criticality: 'essential',
    unitCostInr: 5,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-sal',
    name: 'Salbutamol Inhaler 100mcg',
    genericName: 'Albuterol Sulfate',
    category: 'Respiratory',
    unit: 'inhalers',
    criticality: 'essential',
    unitCostInr: 145,
    shelfLifeDays: 730,
  },
  {
    id: 'med-azith',
    name: 'Azithromycin 500mg',
    genericName: 'Azithromycin Dihydrate',
    category: 'Antibiotics',
    unit: 'tablets',
    criticality: 'essential',
    unitCostInr: 22,
    shelfLifeDays: 730,
  },
  {
    id: 'med-art',
    name: 'Artemether-Lumefantrine',
    genericName: 'Artemether 20mg / Lumefantrine 120mg',
    category: 'Antimalarials',
    unit: 'blister packs',
    criticality: 'vital',
    unitCostInr: 110,
    shelfLifeDays: 730,
  },
  {
    id: 'med-ns',
    name: 'Normal Saline 0.9% 500mL',
    genericName: 'Sodium Chloride IV',
    category: 'IV Fluids',
    unit: 'bottles',
    criticality: 'vital',
    unitCostInr: 42,
    shelfLifeDays: 730,
  },
  {
    id: 'med-rl',
    name: 'Ringer Lactate 500mL',
    genericName: 'Compound Sodium Lactate',
    category: 'IV Fluids',
    unit: 'bottles',
    criticality: 'essential',
    unitCostInr: 48,
    shelfLifeDays: 730,
  },
  {
    id: 'med-hep',
    name: 'Heparin 5000IU/mL',
    genericName: 'Heparin Sodium',
    category: 'Cardiovascular',
    unit: 'vials',
    criticality: 'vital',
    unitCostInr: 190,
    shelfLifeDays: 540,
  },
  {
    id: 'med-ome',
    name: 'Omeprazole 20mg',
    genericName: 'Omeprazole',
    category: 'Gastrointestinal',
    unit: 'capsules',
    criticality: 'standard',
    unitCostInr: 6,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-ator',
    name: 'Atorvastatin 20mg',
    genericName: 'Atorvastatin Calcium',
    category: 'Cardiovascular',
    unit: 'tablets',
    criticality: 'standard',
    unitCostInr: 9,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-mag',
    name: 'Magnesium Sulfate 50%',
    genericName: 'Magnesium Sulfate Heptahydrate',
    category: 'Maternal Care',
    unit: 'ampoules',
    criticality: 'vital',
    unitCostInr: 38,
    shelfLifeDays: 730,
  },
  {
    id: 'med-zinc',
    name: 'Zinc Sulfate 20mg',
    genericName: 'Zinc Sulfate Dispersible',
    category: 'Pediatrics',
    unit: 'tablets',
    criticality: 'standard',
    unitCostInr: 3,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-dox',
    name: 'Doxycycline 100mg',
    genericName: 'Doxycycline Hyclate',
    category: 'Antibiotics',
    unit: 'capsules',
    criticality: 'essential',
    unitCostInr: 7,
    shelfLifeDays: 730,
  },
  {
    id: 'med-furo',
    name: 'Furosemide 40mg',
    genericName: 'Furosemide',
    category: 'Cardiovascular',
    unit: 'tablets',
    criticality: 'essential',
    unitCostInr: 4,
    shelfLifeDays: 1095,
  },
  {
    id: 'med-tet',
    name: 'Tetanus Toxoid Vaccine',
    genericName: 'Tetanus Adsorbed Vaccine',
    category: 'Vaccines',
    unit: 'doses',
    criticality: 'vital',
    unitCostInr: 55,
    shelfLifeDays: 365,
  },
];

export const DEMO_SUPPLIERS: Supplier[] = [
  {
    id: 'sup-apex',
    name: 'Apex BioPharma Distributors',
    medicineIds: [
      'med-amox',
      'med-ceft',
      'med-azith',
      'med-dox',
      'med-par',
      'med-ome',
    ],
    leadTimeDays: 8,
    reliability: 0.94,
    location: 'Bhiwandi Pharma Hub',
  },
  {
    id: 'sup-vita',
    name: 'VitaCold Chain Logistics',
    medicineIds: ['med-ins', 'med-oxy', 'med-tet', 'med-hep', 'med-epi'],
    leadTimeDays: 11,
    reliability: 0.89,
    location: 'Pune Biotech Park',
  },
  {
    id: 'sup-medline',
    name: 'MedLine Essential Care',
    medicineIds: [
      'med-ors',
      'med-met',
      'med-aml',
      'med-sal',
      'med-ator',
      'med-furo',
      'med-zinc',
    ],
    leadTimeDays: 6,
    reliability: 0.96,
    location: 'Thane Industrial Estate',
  },
  {
    id: 'sup-relief',
    name: 'ReliefCare Critical Generics',
    medicineIds: ['med-art', 'med-ns', 'med-rl', 'med-mag', 'med-amox', 'med-epi'],
    leadTimeDays: 14,
    reliability: 0.81,
    location: 'Nashik Supply Corridor',
  },
];

interface StockProfile {
  facilityId: string;
  medicineId: string;
  batches: Array<{ qty: number; daysToExpiry: number; receivedDaysAgo: number }>;
  baseDailyDemand: number;
  trendSlopePerDay?: number;
  volatilityRatio?: number;
  spikeLastDays?: number;
  spikeMultiplier?: number;
  historyDays?: number;
}

const DEFAULT_PROFILES: StockProfile[] = [
  // Critical shortage at Facility A (Amoxicillin: 40 units, 10/day -> 4 days vs 8d lead time)
  {
    facilityId: 'fac-a',
    medicineId: 'med-amox',
    batches: [{ qty: 40, daysToExpiry: 140, receivedDaysAgo: 45 }],
    baseDailyDemand: 10,
    volatilityRatio: 0.18,
  },
  // Facility B has safe surplus of Amoxicillin
  {
    facilityId: 'fac-b',
    medicineId: 'med-amox',
    batches: [
      { qty: 180, daysToExpiry: 95, receivedDaysAgo: 60 },
      { qty: 240, daysToExpiry: 320, receivedDaysAgo: 15 },
    ],
    baseDailyDemand: 8,
    volatilityRatio: 0.12,
  },
  // Facility C has near-expiry Amoxicillin surplus!
  {
    facilityId: 'fac-c',
    medicineId: 'med-amox',
    batches: [
      { qty: 100, daysToExpiry: 12, receivedDaysAgo: 180 },
      { qty: 90, daysToExpiry: 210, receivedDaysAgo: 20 },
    ],
    baseDailyDemand: 5,
    volatilityRatio: 0.15,
  },
  // Insulin Glargine critical shortage at Facility A & Facility D; surplus at B
  {
    facilityId: 'fac-a',
    medicineId: 'med-ins',
    batches: [{ qty: 18, daysToExpiry: 90, receivedDaysAgo: 30 }],
    baseDailyDemand: 6,
    trendSlopePerDay: 0.04,
    volatilityRatio: 0.2,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-ins',
    batches: [
      { qty: 110, daysToExpiry: 180, receivedDaysAgo: 25 },
      { qty: 75, daysToExpiry: 300, receivedDaysAgo: 10 },
    ],
    baseDailyDemand: 4,
    volatilityRatio: 0.12,
  },
  {
    facilityId: 'fac-d',
    medicineId: 'med-ins',
    batches: [{ qty: 14, daysToExpiry: 75, receivedDaysAgo: 40 }],
    baseDailyDemand: 3,
    volatilityRatio: 0.22,
  },
  // Ceftriaxone: Facility C has near-expiry batch (14 days, 90 units vs 4/day -> 34 units waste risk)
  {
    facilityId: 'fac-c',
    medicineId: 'med-ceft',
    batches: [
      { qty: 90, daysToExpiry: 14, receivedDaysAgo: 220 },
      { qty: 60, daysToExpiry: 240, receivedDaysAgo: 15 },
    ],
    baseDailyDemand: 4,
    volatilityRatio: 0.16,
  },
  {
    facilityId: 'fac-d',
    medicineId: 'med-ceft',
    batches: [{ qty: 24, daysToExpiry: 110, receivedDaysAgo: 35 }],
    baseDailyDemand: 7,
    volatilityRatio: 0.2,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-ceft',
    batches: [{ qty: 160, daysToExpiry: 220, receivedDaysAgo: 20 }],
    baseDailyDemand: 5,
    volatilityRatio: 0.14,
  },
  // Epinephrine: Zero stock at Facility F! Needs urgent transfer/procurement
  {
    facilityId: 'fac-f',
    medicineId: 'med-epi',
    batches: [{ qty: 0, daysToExpiry: 180, receivedDaysAgo: 60 }],
    baseDailyDemand: 4,
    volatilityRatio: 0.25,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-epi',
    batches: [{ qty: 95, daysToExpiry: 260, receivedDaysAgo: 20 }],
    baseDailyDemand: 2,
    volatilityRatio: 0.15,
  },
  // Oxytocin: Near-expiry + already expired edge case at Facility E
  {
    facilityId: 'fac-c',
    medicineId: 'med-oxy',
    batches: [
      { qty: 85, daysToExpiry: 18, receivedDaysAgo: 190 },
      { qty: 120, daysToExpiry: 180, receivedDaysAgo: 25 },
    ],
    baseDailyDemand: 6,
    volatilityRatio: 0.15,
  },
  {
    facilityId: 'fac-e',
    medicineId: 'med-oxy',
    batches: [
      { qty: 15, daysToExpiry: -4, receivedDaysAgo: 370 }, // Expired batch
      { qty: 22, daysToExpiry: 110, receivedDaysAgo: 30 },
    ],
    baseDailyDemand: 4,
    volatilityRatio: 0.18,
  },
  // ORS at Facility D with sudden demand spike anomaly! (normal 22/day -> last 3 days 88/day)
  {
    facilityId: 'fac-d',
    medicineId: 'med-ors',
    batches: [{ qty: 260, daysToExpiry: 290, receivedDaysAgo: 40 }],
    baseDailyDemand: 22,
    volatilityRatio: 0.12,
    spikeLastDays: 3,
    spikeMultiplier: 4.0,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-ors',
    batches: [{ qty: 1400, daysToExpiry: 420, receivedDaysAgo: 30 }],
    baseDailyDemand: 20,
    volatilityRatio: 0.1,
  },
  // Artemether-Lumefantrine at Facility D (short history -> lower confidence!)
  {
    facilityId: 'fac-d',
    medicineId: 'med-art',
    batches: [{ qty: 30, daysToExpiry: 160, receivedDaysAgo: 10 }],
    baseDailyDemand: 6,
    volatilityRatio: 0.3,
    historyDays: 6,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-art',
    batches: [{ qty: 220, daysToExpiry: 310, receivedDaysAgo: 25 }],
    baseDailyDemand: 5,
    volatilityRatio: 0.15,
  },
  // Normal Saline & Ringer Lactate across facilities
  {
    facilityId: 'fac-a',
    medicineId: 'med-ns',
    batches: [
      { qty: 140, daysToExpiry: 210, receivedDaysAgo: 30 },
      { qty: 220, daysToExpiry: 340, receivedDaysAgo: 10 },
    ],
    baseDailyDemand: 18,
    volatilityRatio: 0.12,
  },
  {
    facilityId: 'fac-e',
    medicineId: 'med-ns',
    batches: [{ qty: 65, daysToExpiry: 150, receivedDaysAgo: 45 }],
    baseDailyDemand: 14,
    volatilityRatio: 0.16,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-ns',
    batches: [{ qty: 850, daysToExpiry: 390, receivedDaysAgo: 20 }],
    baseDailyDemand: 16,
    volatilityRatio: 0.1,
  },
  {
    facilityId: 'fac-a',
    medicineId: 'med-rl',
    batches: [{ qty: 210, daysToExpiry: 240, receivedDaysAgo: 20 }],
    baseDailyDemand: 12,
    volatilityRatio: 0.14,
  },
  // Paracetamol, Metformin, Amlodipine, Salbutamol, Azithromycin, Heparin, Omeprazole, Atorvastatin, Mag Sulfate, Zinc, Doxy, Furosemide, Tetanus
  {
    facilityId: 'fac-a',
    medicineId: 'med-par',
    batches: [{ qty: 2800, daysToExpiry: 520, receivedDaysAgo: 35 }],
    baseDailyDemand: 65,
    volatilityRatio: 0.1,
  },
  {
    facilityId: 'fac-e',
    medicineId: 'med-par',
    batches: [{ qty: 1100, daysToExpiry: 480, receivedDaysAgo: 40 }],
    baseDailyDemand: 35,
    volatilityRatio: 0.12,
  },
  {
    facilityId: 'fac-a',
    medicineId: 'med-met',
    batches: [{ qty: 950, daysToExpiry: 410, receivedDaysAgo: 30 }],
    baseDailyDemand: 28,
    volatilityRatio: 0.08,
  },
  {
    facilityId: 'fac-f',
    medicineId: 'med-met',
    batches: [{ qty: 180, daysToExpiry: 310, receivedDaysAgo: 25 }],
    baseDailyDemand: 24,
    volatilityRatio: 0.15,
  },
  {
    facilityId: 'fac-a',
    medicineId: 'med-aml',
    batches: [{ qty: 820, daysToExpiry: 490, receivedDaysAgo: 30 }],
    baseDailyDemand: 20,
    volatilityRatio: 0.09,
  },
  {
    facilityId: 'fac-c',
    medicineId: 'med-sal',
    batches: [{ qty: 42, daysToExpiry: 260, receivedDaysAgo: 35 }],
    baseDailyDemand: 6,
    volatilityRatio: 0.2,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-sal',
    batches: [{ qty: 210, daysToExpiry: 380, receivedDaysAgo: 20 }],
    baseDailyDemand: 4,
    volatilityRatio: 0.12,
  },
  {
    facilityId: 'fac-e',
    medicineId: 'med-azith',
    batches: [
      { qty: 140, daysToExpiry: 16, receivedDaysAgo: 280 },
      { qty: 80, daysToExpiry: 290, receivedDaysAgo: 20 },
    ],
    baseDailyDemand: 5,
    volatilityRatio: 0.16,
  },
  {
    facilityId: 'fac-f',
    medicineId: 'med-azith',
    batches: [{ qty: 25, daysToExpiry: 190, receivedDaysAgo: 35 }],
    baseDailyDemand: 8,
    volatilityRatio: 0.2,
  },
  {
    facilityId: 'fac-a',
    medicineId: 'med-hep',
    batches: [{ qty: 35, daysToExpiry: 120, receivedDaysAgo: 40 }],
    baseDailyDemand: 5,
    volatilityRatio: 0.22,
  },
  {
    facilityId: 'fac-b',
    medicineId: 'med-hep',
    batches: [{ qty: 140, daysToExpiry: 280, receivedDaysAgo: 15 }],
    baseDailyDemand: 3,
    volatilityRatio: 0.12,
  },
  {
    facilityId: 'fac-e',
    medicineId: 'med-ome',
    batches: [
      { qty: 220, daysToExpiry: 260, receivedDaysAgo: 90 },
      { qty: 200, daysToExpiry: 600, receivedDaysAgo: 30 },
    ],
    baseDailyDemand: 10,
    volatilityRatio: 0.12,
  },
  {
    facilityId: 'fac-f',
    medicineId: 'med-ator',
    batches: [
      { qty: 180, daysToExpiry: 240, receivedDaysAgo: 80 },
      { qty: 180, daysToExpiry: 520, receivedDaysAgo: 40 },
    ],
    baseDailyDemand: 12,
    volatilityRatio: 0.1,
  },
  {
    facilityId: 'fac-c',
    medicineId: 'med-mag',
    batches: [
      { qty: 35, daysToExpiry: 110, receivedDaysAgo: 60 },
      { qty: 40, daysToExpiry: 220, receivedDaysAgo: 25 },
    ],
    baseDailyDemand: 4,
    volatilityRatio: 0.18,
  },
  {
    facilityId: 'fac-d',
    medicineId: 'med-zinc',
    batches: [
      { qty: 240, daysToExpiry: 180, receivedDaysAgo: 90 },
      { qty: 300, daysToExpiry: 450, receivedDaysAgo: 30 },
    ],
    baseDailyDemand: 16,
    volatilityRatio: 0.14,
  },
  {
    facilityId: 'fac-f',
    medicineId: 'med-dox',
    batches: [
      { qty: 45, daysToExpiry: 95, receivedDaysAgo: 70 },
      { qty: 45, daysToExpiry: 180, receivedDaysAgo: 35 },
    ],
    baseDailyDemand: 9,
    volatilityRatio: 0.18,
  },
  {
    facilityId: 'fac-a',
    medicineId: 'med-furo',
    batches: [
      { qty: 150, daysToExpiry: 190, receivedDaysAgo: 60 },
      { qty: 160, daysToExpiry: 360, receivedDaysAgo: 30 },
    ],
    baseDailyDemand: 11,
    volatilityRatio: 0.12,
  },
  // Zero-consumption edge case in active inventory
  {
    facilityId: 'fac-e',
    medicineId: 'med-tet',
    batches: [{ qty: 120, daysToExpiry: 24, receivedDaysAgo: 210 }],
    baseDailyDemand: 0,
    volatilityRatio: 0,
  },
  {
    facilityId: 'fac-d',
    medicineId: 'med-tet',
    batches: [{ qty: 40, daysToExpiry: 160, receivedDaysAgo: 30 }],
    baseDailyDemand: 5,
    volatilityRatio: 0.15,
  },
];

function buildDatasetFromProfiles(
  scenarioName: string,
  referenceDate: string,
  profiles: StockProfile[],
  seed: number
): SupplyChainDataset {
  const rng = createSeededRng(seed);
  const batches: InventoryBatch[] = [];
  const consumption: ConsumptionRecord[] = [];
  let batchCounter = 1;
  let consumptionCounter = 1;

  for (const profile of profiles) {
    for (const b of profile.batches) {
      const batchId = `bat-${String(batchCounter).padStart(3, '0')}`;
      const batchCode = `${profile.medicineId.replace('med-', '').toUpperCase()}-${String(100 + batchCounter)}`;
      batches.push({
        id: batchId,
        facilityId: profile.facilityId,
        medicineId: profile.medicineId,
        batchNumber: batchCode,
        quantity: b.qty,
        expiryDate: addDaysIso(referenceDate, b.daysToExpiry),
        receivedDate: addDaysIso(referenceDate, -b.receivedDaysAgo),
      });
      batchCounter += 1;
    }

    const days = profile.historyDays ?? 90;
    const volatility = profile.volatilityRatio ?? 0.12;
    const slope = profile.trendSlopePerDay ?? 0;

    for (let dayOffset = days - 1; dayOffset >= 0; dayOffset -= 1) {
      const recordDate = addDaysIso(referenceDate, -dayOffset);
      const dayIndex = days - 1 - dayOffset;
      let expected = Math.max(0, profile.baseDailyDemand + slope * (dayIndex - days / 2));

      if (profile.spikeLastDays && dayOffset < profile.spikeLastDays && profile.spikeMultiplier) {
        expected *= profile.spikeMultiplier;
      }

      const noise = (rng() * 2 - 1) * volatility * Math.max(1, expected);
      const quantityUsed =
        profile.baseDailyDemand === 0 ? 0 : Math.max(0, Math.round(expected + noise));

      consumption.push({
        id: `con-${String(consumptionCounter).padStart(5, '0')}`,
        facilityId: profile.facilityId,
        medicineId: profile.medicineId,
        date: recordDate,
        quantityUsed,
      });
      consumptionCounter += 1;
    }
  }

  const incomingShipments: IncomingShipment[] = [
    {
      id: 'inc-001',
      facilityId: 'fac-a',
      medicineId: 'med-ns',
      supplierId: 'sup-relief',
      quantity: 200,
      expectedArrivalDate: addDaysIso(referenceDate, 4),
    },
    {
      id: 'inc-002',
      facilityId: 'fac-e',
      medicineId: 'med-par',
      supplierId: 'sup-apex',
      quantity: 500,
      expectedArrivalDate: addDaysIso(referenceDate, 3),
    },
  ];

  const existingTransfers: ExistingTransfer[] = [
    {
      id: 'trf-ext-001',
      sourceFacilityId: 'fac-b',
      destinationFacilityId: 'fac-e',
      medicineId: 'med-met',
      quantity: 120,
      transportDays: 2,
      status: 'in_transit',
    },
  ];

  return {
    scenarioName,
    referenceDate,
    facilities: DEMO_FACILITIES,
    medicines: DEMO_MEDICINES,
    batches,
    consumption,
    suppliers: DEMO_SUPPLIERS,
    incomingShipments,
    existingTransfers,
  };
}

export function buildDemoDataset(referenceDate = '2026-12-06'): SupplyChainDataset {
  return buildDatasetFromProfiles('Standard Healthcare Network Demo', referenceDate, DEFAULT_PROFILES, 4242);
}

/**
 * Dedicated Module 17 Evaluation Scenario:
 * - Facility A has critical predicted shortage (Amoxicillin: 40 units, 10/day = 4d vs 8d lead time)
 * - Facility B has safe surplus (260 units)
 * - Facility C has near-expiry Amoxicillin (100 units expiring in 12d, 5/day -> 40u waste risk)
 * - Plus Insulin & Epinephrine secondary multi-facility pressures
 */
export function buildCriticalSupplyScenarioDataset(
  referenceDate = '2026-12-06'
): SupplyChainDataset {
  const criticalProfiles: StockProfile[] = DEFAULT_PROFILES.map((p) => {
    if (p.facilityId === 'fac-a' && p.medicineId === 'med-amox') {
      return {
        ...p,
        batches: [{ qty: 40, daysToExpiry: 120, receivedDaysAgo: 45 }],
        baseDailyDemand: 10,
        trendSlopePerDay: 0.03,
      };
    }
    if (p.facilityId === 'fac-b' && p.medicineId === 'med-amox') {
      return {
        ...p,
        batches: [
          { qty: 260, daysToExpiry: 190, receivedDaysAgo: 30 },
          { qty: 180, daysToExpiry: 340, receivedDaysAgo: 10 },
        ],
        baseDailyDemand: 7,
      };
    }
    if (p.facilityId === 'fac-c' && p.medicineId === 'med-amox') {
      return {
        ...p,
        batches: [{ qty: 100, daysToExpiry: 12, receivedDaysAgo: 180 }],
        baseDailyDemand: 5,
      };
    }
    if (p.facilityId === 'fac-a' && p.medicineId === 'med-hep') {
      return {
        ...p,
        batches: [{ qty: 12, daysToExpiry: 85, receivedDaysAgo: 45 }],
        baseDailyDemand: 5,
      };
    }
    return p;
  });

  return buildDatasetFromProfiles(
    'Critical Supply Evaluation Scenario',
    referenceDate,
    criticalProfiles,
    9001
  );
}
