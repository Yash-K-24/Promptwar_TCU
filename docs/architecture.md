# MediFlow AI Architecture

## 1. Overall Data Flow

```text
Inventory & Consumption Data (Simulated Healthcare Network)
  → Zod Runtime Validation & Strict Date/Number Sanitization
  → Deterministic Intelligence (Stockout, Anomaly, Confidence, FEFO Expiry)
  → Risk Scoring (0–100 Weighted Stockout & Wastage Risk)
  → Multi-Facility Optimization (Safety-Stock-Safe Redistribution + Net Procurement)
  → Advisory AI Explanation (Server-Side Gemini or Verified Rule-Based Fallback)
  → Expected Impact & Non-PHI Audit Trail
```

All quantitative calculations execute deterministically in TypeScript on the server. AI never performs arithmetic, overrides safety-stock rules, or fabricates figures.

---

## 2. Frontend Architecture (`client/src/`)

**Pages → Reusable Domain Components & Hooks → Typed API Layer**

- **Layouts (`layouts/AppLayout.tsx`):** Provides semantic landmarks (`header`, `nav`, `main`), skip links, live status announcements (`aria-live`), and one-click scenario triggers (`Load Demo Scenario`, `Run Critical Supply Scenario`).
- **Pages (`pages/`):**
  - `DashboardPage.tsx`: Executive command view summarizing priority prevention actions, KPI cards, risk/demand charts, critical alerts, redistribution/procurement columns, and watchlists.
  - `InventoryPage.tsx`: Searchable, filterable, sortable, paginated batch inventory and detailed medicine intelligence modal.
  - `LogisticsPage.tsx`: Inter-facility FEFO transfer plans, net procurement orders, and expiry wastage analysis.
  - `NetworkMapPage.tsx`: Interactive SVG facility-supplier topology paired with a keyboard-accessible facility inspector.
  - `SimulatorPage.tsx`: Custom parameter controls and 6 predefined disruption scenarios comparing Before vs. After metrics.
  - `AuditAndHealthPage.tsx`: Verifiable non-PHI decision audit log and system diagnostics.
- **Shared Hooks & Components (`hooks/`, `components/`, `charts/`):**
  - `useSupplyMetadata.ts` and `useAiExplanation.ts` centralize catalog loading and AI dialog state.
  - `SupplyFilterSelects.tsx`, `StatusBadge.tsx`, `StateView.tsx`, `MetricCard.tsx`, and `dashboard/` + `inventory/` + `network/` modules keep UI pages focused and avoid duplicated filters/tables.
- **API Client (`services/apiClient.ts`):** Handles all `/api/*` REST calls and error parsing; UI components contain zero business or fetch logic.

---

## 3. Backend Architecture (`server/src/`)

**Routes → Validation → Services & Cache → Deterministic Engines**

- **HTTP Entry (`app.ts`, `index.ts`, `api/index.ts`):** Express 5 server with `trust proxy`, Helmet CSP, strict CORS (same-host + `CLIENT_ORIGIN`), JSON size limit (`256kb`), rate limiting, and safe production error handling (`middleware/security.ts`).
- **Routing & Validation (`routes/apiRoutes.ts`, `validators/schemas.ts`):** Validates every query parameter and request body with Zod schemas before calling `SupplyIntelligenceService`.
- **Service & Projection Layer (`services/`):**
  - `supplyService.ts`: Coordinates scenario loading, snapshot caching (`cache/snapshotCache.ts`), simulation runs, and audit overrides.
  - `dashboardFilterService.ts`: Applies facility, medicine, risk, and date-range filters and recalculates scoped metrics.
  - `inventoryQueryService.ts`: Joins batches with forecasts and expiry data for search, filter, sort, and pagination.
  - `networkTopologyService.ts`: Builds facility/supplier nodes and supply/transfer edges.
  - `aiFactsBuilder.ts`: Extracts verified deterministic fact payloads prior to AI explanation.

---

## 4. Intelligence Pipeline (`server/src/engines/`)

`pipelineEngine.ts` runs the deterministic stages in order:

1. **Stockout & Demand (`stockoutEngine.ts` + `anomalyEngine.ts`):** Computes 7/30/90-day averages, trend (`increasing` / `decreasing` / `stable`), statistical spike/drop anomalies (`mean ± 2σ`), Z-score safety stock, reorder point, lead-time gap, and history confidence without `NaN` or `Infinity`.
2. **Risk Scoring (`riskEngine.ts`):** Evaluates a transparent 0–100 score (`LOW`, `MODERATE`, `HIGH`, `CRITICAL`) across coverage vs. lead time, safety/reorder deficit, trend/anomaly pressure, volatility/supplier reliability, and clinical/facility criticality.
3. **FEFO Expiry (`expiryEngine.ts`):** Sorts batches per facility-medicine by ascending `expiryDate`, allocates local demand to earlier-expiring batches first, flags expired batches for exclusion, and estimates potential wastage units/value (`₹`).
4. **Redistribution Optimizer (`redistributionEngine.ts`):** Identifies surplus strictly above `max(safetyStock, 3d demand) + leadTimeCushion`, enforces transit-before-stockout and post-transit shelf-life constraints, prioritizes near-expiry rescue (FEFO), and prevents double-allocating source surplus.
5. **Procurement Planning (`procurementEngine.ts`):** Calculates net order quantities after deducting current stock, incoming shipments, and inbound recommended transfers, flagging replenishment gaps when coverage is shorter than supplier lead time.
6. **Expected Impact & Audit (`impactEngine.ts`, `auditEngine.ts`):** Re-scores post-action risk, estimates expiry units saved and emergency spend avoided (`₹`), and writes non-PHI audit entries.
7. **What-If Simulation (`simulationEngine.ts`):** Perturbs an isolated clone of the dataset and invokes `runIntelligencePipeline` directly with zero duplicated business logic.

---

## 5. AI Explanation & Fallback (`server/src/ai/`)

- `geminiService.ts` runs exclusively on the server using `GEMINI_API_KEY` from environment variables.
- It passes only `verifiedFacts` from `aiFactsBuilder.ts` under a strict grounding prompt and validates the response against a Zod schema before returning plain text to the client.
- If `GEMINI_API_KEY` is missing, times out, or fails validation, `fallbackExplainer.ts` generates a deterministic rule-based explanation from the exact same `verifiedFacts` and marks the notice accordingly.
