# MediFlow AI

**Predict shortages. Prevent wastage. Optimize every medicine.**

Built for **PromptWars x Technical Community University (TCU)** — _The Last-Mile Healthcare Crisis: Preventing Essential Medicine Stockouts Before They Happen_.

> [!IMPORTANT]
> **Simulation & Clinical Advisory Notice:** All facility names, inventory batches, consumption records, supplier lead times, and unit cost figures (`₹`) in MediFlow AI are **simulated for hackathon evaluation**. No real patient data or personally identifiable health information (PHI) is stored or processed. MediFlow AI is an advisory decision-support prototype; it is **not clinically validated** and does **not** replace licensed pharmacists, clinicians, or supply-chain officers.

---

## 1. Project Overview

MediFlow AI is a full-stack healthcare medicine supply intelligence platform that shifts last-mile healthcare networks from reactive emergency purchasing to proactive shortage prevention and expiry-waste reduction. Every displayed metric, stockout prediction, risk score, FEFO transfer plan, procurement recommendation, and what-if simulation is computed server-side by transparent deterministic engines.

## 2. Challenge Statement

Last-mile clinics, rural health centers, and public hospitals frequently suffer simultaneous **essential medicine stockouts** at one facility and **near-expiry wastage** at another due to fragmented visibility, delayed supplier lead times, and unmonitored demand spikes.

## 3. Solution

MediFlow AI executes an end-to-end 9-stage intelligence pipeline on every data snapshot:

```
DATA
  ↓
VALIDATION (Zod runtime schemas + strict date/number guards)
  ↓
DETERMINISTIC INTELLIGENCE (Stockout, Anomaly, Confidence, FEFO Expiry)
  ↓
RISK ANALYSIS (0–100 weighted stockout risk scoring)
  ↓
OPTIMIZATION (Multi-facility redistribution + safety-stock enforcement)
  ↓
RECOMMENDATION (FEFO transfers + net procurement planning)
  ↓
AI EXPLANATION (Server-side Gemini advisory grounded in verified facts + deterministic fallback)
  ↓
EXPECTED IMPACT (Risk reduction, expiry units saved, emergency spend avoided)
  ↓
AUDIT TRAIL (Timestamped non-PHI decision evidence log)
```

## 4. Architecture

```text
client/
  src/
    charts/           # Accessible Recharts visualizations with textual summaries
    components/       # Reusable badges, KPI cards, AI dialog, state views
    hooks/            # Shared UI state hooks (AI explanation drawer)
    layouts/          # Responsive AppLayout with skip links & scenario triggers
    pages/            # 6 views: Dashboard, Inventory, Logistics, Network Map, Simulator, Audit/Health
    services/         # Typed REST client
    types/            # Type-only API DTO contracts
    utils/            # Presentation formatters
server/
  src/
    ai/               # Server-side Gemini client + deterministic rule-based fallback
    cache/            # Snapshot-keyed in-memory pipeline cache
    data/             # Seeded deterministic demo & Critical Supply scenario generators
    engines/          # Core deterministic intelligence (stockout, risk, anomaly, expiry, redistribution, procurement, impact, audit, simulation)
    middleware/       # Helmet CSP, CORS, rate limiting, safe error handling
    routes/           # Express 5 REST router
    services/         # Application orchestration service
    types/            # Strict TypeScript domain models
    utils/            # Strict UTC date math, statistics, Haversine transport, benchmark
    validators/       # Zod request & payload schemas
tests/
  unit/               # Core engine, validator, and React Testing Library UI tests
  integration/        # Supertest REST API tests
```

Business logic lives strictly in `server/src/engines/`, API communication lives in `client/src/services/`, and UI components remain purely presentational.

## 5. Technology Stack

- **Frontend:** React 19, TypeScript (strict mode), Vite, Tailwind CSS v4, React Router v7, Recharts, Lucide Icons
- **Backend:** Node.js, Express 5, TypeScript (strict mode), Zod, Helmet, CORS, express-rate-limit
- **AI Layer:** Google Gemini REST API (server-side only, timeout-guarded) + deterministic rule-based fallback
- **Testing & Quality:** Vitest, React Testing Library, Supertest, `@vitest/coverage-v8`, ESLint (`jsx-a11y`, `react-hooks`, `typescript-eslint`)

## 6. Features

- **Executive Command Dashboard:** Live calculated KPIs, Supply Risk Overview, Critical Stockout Alerts, Expiry Watchlist, Redistribution & Procurement summaries, 30-day Demand Trends, Network Health, Recent Audited Decisions, and multi-axis filters.
- **Medicine Inventory Intelligence:** Searchable, filterable, sortable, paginated batch inventory table with detailed per-medicine stockout, anomaly, confidence, and FEFO breakdown modal.
- **Predictive Stockout & Demand Anomaly Intelligence:** 7/30/90-day averages, trend detection, statistical surge/drop anomaly detection, safety stock, reorder points, lead-time gaps, and data-quality confidence indicators.
- **FEFO Expiry & Wastage Engine:** First-Expire-First-Out consumption simulation identifying expired batches, critical expiry risk, and rescuable surplus.
- **Smart Redistribution Optimizer & Procurement Planning:** Multi-factor inter-facility transfer optimization preserving source safety stock, plus net procurement planning with replenishment-gap detection.
- **Interactive Supply Network Map:** Accessible SVG topology of facilities, suppliers, and transfer corridors with keyboard-navigable facility inspection.
- **What-If Simulator & Disruption Scenarios:** Custom parameter sliders plus 6 predefined disruption presets powered by the exact same core engines.
- **Decision Audit Trail & System Health:** Evidence-backed decision records and live platform diagnostics.

## 7. Intelligence Methodology

All quantitative predictions and recommendations are deterministic and reproducible. Missing consumption days, zero stock, zero demand, negative batch values, and malformed expiry dates are explicitly guarded so the system never emits `NaN` or `Infinity`.

## 8. Stockout Prediction Logic

- **Averages & Trend:** Computes `avg7Day`, `avg30Day`, and `avg90Day`. Compares 7-day vs 30-day consumption (`>= +12%` increasing, `<= -12%` decreasing).
- **Anomaly Detection (`anomalyEngine.ts`):** Compares recent 3-day average against baseline `mean ± 2 * effectiveStd` (with a 15% relative / 1-unit minimum std floor). Detected spikes weight `forecastDailyDemand` upward (`0.55 * baseForecast + 0.45 * observedSpike`).
- **Days to Stockout:** `currentStock / forecastDailyDemand` (or `0` when stock is zero; `null` with explicit `"No active burn"` label when demand is zero).
- **Safety Stock:** `Z * demandVolatility * sqrt(leadTimeDays)` (`Z = 1.65` for vital/essential medicines, `1.28` for standard), with a conservative `0.25 * forecastDailyDemand * sqrt(leadTimeDays)` floor for sparse history.
- **Reorder Point:** `(forecastDailyDemand * leadTimeDays) + safetyStock`.
- **Risk Score (0–100, `riskEngine.ts`):**
  - Stock Coverage vs Supplier Lead Time: `0–55 pts` (offset by confirmed incoming shipments)
  - Safety Stock & Reorder Gap: `0–15 pts`
  - Demand Trend & Surge Anomaly: `0–12 pts`
  - Volatility & Supplier Reliability Risk: `0–8 pts`
  - Clinical & Facility Criticality: `0–10 pts`
  - Thresholds: `0–24 LOW`, `25–49 MODERATE`, `50–74 HIGH`, `75–100 CRITICAL`.

## 9. Expiry Logic

`expiryEngine.ts` groups batches per facility and medicine in ascending `expiryDate` order (FEFO). Earlier batches absorb local daily demand first over their remaining shelf life (`min(quantity, remainingWindowDays * dailyDemand)`). Unconsumed remaining units at expiry are flagged as `potentialWastageQuantity` and scored `0–100`. Expired batches (`daysToExpiry < 0`) are excluded from usable stock.

## 10. Redistribution Algorithm

`redistributionEngine.ts` pools transferable surplus strictly above `max(safetyStock, 3 * dailyDemand) + leadTimeCushion` and evaluates feasible `(source, destination)` corridors:

- **Hard Constraints:** Never transfer expired batches; never transfer batches expiring before `transportDays + 2`; never violate source safety stock; reject corridors slower than `supplierLeadTimeDays` or slower than imminent `daysToStockout` (when stock > 0).
- **Scoring (0–100):** Combines destination urgency (30), shortage coverage ratio (20), source surplus margin (20), transit speed advantage vs supplier lead time (15), and FEFO expiry-rescue bonus (15).
- **Greedy Multi-Facility Allocation:** Allocates highest-scoring transfers iteratively and deducts from source pools to prevent double-counting surplus.

## 11. Procurement Logic

`procurementEngine.ts` accounts for existing stock, incoming shipments, and recommended inbound transfers:

```
Target Stock = Forecast Daily Demand * (Lead Time + 14-day Review Cycle) + Safety Stock
Recommended Order = max(0, ceil(Target Stock - Current Stock - Incoming - Inbound Transfers))
```

When post-transfer stock coverage is shorter than `supplierLeadTimeDays`, `replenishmentGapDetected` is flagged and timing escalates to `IMMEDIATE_EMERGENCY` or `ORDER_NOW`.

## 12. AI Architecture

`geminiService.ts` runs **exclusively server-side**. Before any model call, the deterministic service assembles a `verifiedFacts` JSON object from the pipeline output. Gemini receives a strict grounding prompt forbidding invented numbers, contradictions, or external recommendations, and outputs validated JSON (`Zod`) rendered as plain text in React (never raw HTML).

## 13. Fallback AI

If `GEMINI_API_KEY` is absent, times out, returns an error, or fails schema validation, `fallbackExplainer.ts` deterministically builds a clear natural-language explanation from `verifiedFacts` and marks the response with:

> _"AI explanation unavailable — using verified rule-based explanation."_

## 14. Security

- `GEMINI_API_KEY` loaded via environment variables on the server only (`.env` is gitignored; `.env.example` provided).
- Strict runtime validation via Zod on all query parameters and POST payloads.
- `helmet` security headers with Content Security Policy, strict `cors` origin allowance, `256kb` JSON body limit, and `express-rate-limit` on API and AI/simulation endpoints.
- Safe production error handler (no stack traces leaked) and zero `eval` or unsafe HTML injection.

## 15. Accessibility

Designed against WCAG 2.2 AA principles:

- Skip-to-main-content link, semantic landmarks (`header`, `nav`, `main`, `aside`), and `aria-current="page"`.
- Keyboard-accessible modals (`Escape` to close, `aria-modal="true"`), labeled form inputs, and keyboard-selectable facility nodes on the Network Map.
- Status never communicated by color alone (badges pair icons + explicit text, e.g., `CRITICAL — 4d (86/100)`).
- Charts include descriptive `aria-label`s and `<figcaption>` textual summaries; `prefers-reduced-motion` respected in CSS.

## 16. Testing

Run the full test suite and coverage report:

```bash
npm test
npm run test:coverage
```

Measured results after final edits:

- **4 test files, 26/26 tests passing** (`validators.test.ts`, `engines.test.ts`, `api.test.ts`, `ui.test.tsx`).
- **Core intelligence coverage (`vitest --coverage`):** `98.48%` statements / lines, `100%` functions, `75%` branches across configured engines, validators, and fallback explainer (`98.44%` lines across `server/src/engines/`, `100%` across `server/src/validators/`).

## 17. Performance

- Snapshot-keyed in-memory caching (`SnapshotCache`) prevents redundant pipeline recomputation across dashboard, inventory, forecast, and network views.
- Lightweight benchmark (`npm run benchmark`) measured across 25 iterations on the 6-facility, 22-medicine, 54-batch, 3,516-consumption-record demo dataset:
  - **Average:** `22.53 ms` (`min: 15.01 ms`, `max: 30.32 ms`).

## 18. Demo Scenario

Two one-click scenarios are available in the top header:

1. **Load Demo Scenario:** 6 facilities, 22 medicines, 54 inventory batches, 90 days of seeded consumption history, 4 suppliers, active shortages, near-expiry batches, expired-stock edge case, zero-consumption edge case, and a 4x consumption spike anomaly.
2. **Run Critical Supply Scenario:** Demonstrates Facility A (`Metro General Hospital`) facing a 4-day stockout on `Amoxicillin 500mg` against an 8-day supplier lead time, Facility B (`Central Medical Depot`) holding safe surplus, Facility C (`South Maternal Care Hospital`) holding near-expiry surplus (12 days to expiry), triggering FEFO redistribution, procurement planning, expected impact, and audit trail logging simultaneously.

## 19. Setup Instructions

```bash
# 1. Install dependencies
npm install

# 2. Optional: configure environment variables
cp .env.example .env

# 3. Run development servers (Express API on :4000, Vite client on :5173)
npm run dev

# 4. Or build and run production server
npm run build
npm start
```

Quality verification commands:

```bash
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run benchmark
npm run build
```

## 20. Environment Variables

See `.env.example`:

- `PORT` (default `4000`)
- `NODE_ENV` (`development` | `production`)
- `CLIENT_ORIGIN` (default `http://localhost:5173`)
- `GEMINI_API_KEY` (optional; server-side only; deterministic fallback activates automatically if omitted)
- `GEMINI_MODEL` (default `gemini-2.0-flash`)
- `AI_TIMEOUT_MS` (default `8000`)

## 21. API Overview

| Method | Endpoint                              | Purpose                                                         |
| ------ | ------------------------------------- | --------------------------------------------------------------- |
| `GET`  | `/api/dashboard`                      | Filtered executive metrics, alerts, trends, and recommendations |
| `GET`  | `/api/facilities`                     | Facility directory                                              |
| `GET`  | `/api/medicines`                      | Essential medicine catalog                                      |
| `GET`  | `/api/inventory`                      | Searchable, filterable, sortable, paginated batch inventory     |
| `GET`  | `/api/forecast/stockouts`             | Deterministic stockout, anomaly, confidence & risk forecasts    |
| `GET`  | `/api/expiry/risks`                   | Batch-level FEFO expiry & wastage risk analysis                 |
| `GET`  | `/api/redistribution/recommendations` | Optimized inter-facility FEFO transfer recommendations          |
| `GET`  | `/api/procurement/recommendations`    | Net procurement plans & replenishment gap alerts                |
| `GET`  | `/api/network`                        | Facility/supplier nodes and transfer/supply edges               |
| `GET`  | `/api/simulation/presets`             | 6 predefined supply disruption scenarios                        |
| `POST` | `/api/simulation/run`                 | What-if simulation returning Before vs After comparison         |
| `POST` | `/api/demo/load`                      | Load `default` or `critical-supply` scenario                    |
| `POST` | `/api/ai/explain`                     | Grounded Gemini explanation with deterministic fallback         |
| `GET`  | `/api/audit`                          | Decision audit trail with verified evidence                     |
| `GET`  | `/api/health`                         | API, engine, cache, and AI availability status                  |

## 22. Limitations

- Uses an in-memory simulated dataset rather than persistent relational storage (PostgreSQL/FHIR EHR integration).
- Pairwise transport days are estimated from Haversine coordinates rather than live road/cold-chain telematics.
- Statistical forecasting uses weighted moving averages and Z-score safety stock rather than seasonal ARIMA/ML models trained on multi-year hospital EHR feeds.

## 23. Future Improvements

- Persistent database backing (PostgreSQL) with role-based access control and multi-tenant regional health authority views.
- Integration with real-time cold-chain IoT temperature telemetry and logistics dispatch APIs.
- Interactive batch-level CSV/FHIR import and manual order-execution workflow hooks.
