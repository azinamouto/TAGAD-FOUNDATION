# R2 — Implementation Plan

**Date:** 2026-12-01 (Asia/Manila).<br>
**Companion:** [R2_SCOPE_REDUCTION_AUDIT.md](R2_SCOPE_REDUCTION_AUDIT.md).<br>
**Branch:** `feat/dashboard-barangay-refinement` (HEAD `a912b4f`).<br>
**Authority:** R2 mission statement and audit findings.
**Constraint:** No code changes in this document. Implementation requires separate authorization.

---

## Phased Approach

Four phases, ordered by dependency and risk. Each phase has explicit acceptance tests and can be delivered independently.

---

## Phase 1 — Export and Dashboard Integration

**Goal:** Close the two highest-priority R2 gaps — users can export provisional GAD data and the dashboard shows aggregate source-series data alongside registry summaries.

**Estimated effort:** 2–3 days.

### 1.1 Provisional GAD Export Endpoint

| Item | Detail |
| --- | --- |
| New route | `GET /provisional-gad/export` |
| Parameters | `seriesId` (required), `period` (required), `format` (`xlsx` default, `csv` optional) |
| Auth | Same `actor()` check as `statistics()` — active user with explicit office |
| Implementation | Reuse `ProvisionalGadService.statistics()` result. Build ExcelJS workbook with: sheet name = series code + period; columns = Barangay, Male, Female, Total, Source/Reference; summary row with totals; metadata header with series name, period, generation timestamp, actor. |
| Audit | Log `PROVISIONAL_GAD_EXPORT` with actor, series, period, row count |
| File | `backend/server/routes/provisionalGad.ts` — add route handler |
| Service | `backend/server/services/ProvisionalGadService.ts` — add `export()` method |

### 1.2 Dashboard Provisional GAD Panel

| Item | Detail |
| --- | --- |
| Goal | Add a "Source-Series Barangay Counts" panel to the authenticated dashboard |
| Data source | `ProvisionalGadService.statistics()` or a new lightweight query |
| UI | Series selector, period input, summary cards (total male / total female / coverage), Recharts bar chart (reuse `BarangayStatistics` chart pattern) |
| Separation | Clearly label as "Provisional source-series data" vs. existing "Beneficiary registry" panel |
| Files | `frontend/src/pages/Dashboard.tsx`, possibly a new `DashboardProvisionalPanel.tsx` component |
| Backend | Optionally add `GET /api/dashboard/provisional-summary` that queries `ProvisionalGadEntry` with office scope |

### 1.3 Frontend Export Button

| Item | Detail |
| --- | --- |
| Goal | Add "Export to Excel" button on `BarangayStatistics.tsx` |
| Trigger | Visible when `stats` is loaded and has data |
| Action | `GET /provisional-gad/export?seriesId=...&period=...&format=xlsx`, trigger browser download |
| File | `frontend/src/pages/BarangayStatistics.tsx` |

### Phase 1 Acceptance Tests

| Test | Method | Pass Criteria |
| --- | --- | --- |
| P1-AT01 Export produces valid XLSX | Backend integration test | Downloaded file opens in ExcelJS, contains correct column headers, row count matches `statistics()`, totals row sums correctly |
| P1-AT02 Export respects office scope | Backend test with two office accounts | Each account exports only their office's series data; cross-office series returns 403 |
| P1-AT03 Export is audit-logged | Backend test | `PROVISIONAL_GAD_EXPORT` audit log created with correct actor/series/period |
| P1-AT04 Dashboard shows provisional panel | Playwright browser test | Dashboard loads, provisional panel renders with series selector, period input and chart |
| P1-AT05 Dashboard provisional data matches statistics | Manual or automated comparison | Numbers in dashboard panel equal `GET /provisional-gad/statistics` response |
| P1-AT06 Export button on BarangayStatistics | Playwright browser test | Button visible when data loaded, click triggers download |
| P1-AT07 Typecheck and build | CI | `npm run typecheck` and `npm run build` pass for both frontend and backend |

---

## Phase 2 — Corrections and Amendments

**Goal:** Allow authorized users to correct previously persisted entries while preserving audit trail.

**Estimated effort:** 2–3 days. **Prerequisite:** None (can run parallel with Phase 1).

### 2.1 Entry Correction Model

| Item | Detail |
| --- | --- |
| Schema change | Add `is_superseded` Boolean (default false) and `superseded_by` nullable UUID FK on `tagad_provisional_gad_entries`. Add `superseded_at` timestamp. |
| Migration | New SQL migration file in `backend/supabase/migrations/` |
| Unique constraint | Modify `@@unique([seriesId, barangayId, period])` to include `is_superseded = false` via a partial unique index in SQL |
| Prisma | Update `schema.prisma` with new fields |

### 2.2 Correction Service

| Item | Detail |
| --- | --- |
| New method | `ProvisionalGadService.correct(actorId, entryId, correctedRows, req)` |
| Behavior | Mark existing entry as superseded; create new entry with same series/barangay/period; audit both actions in one transaction |
| Validation | Same `validate()` pipeline; skip duplicate check for the entry being superseded |
| Authorization | Same office scope; VIEWER cannot correct |

### 2.3 Correction UI

| Item | Detail |
| --- | --- |
| Table action | Add "Correct" button per row in statistics table on `BarangayStatistics.tsx` |
| Flow | Opens inline editor with current values pre-filled; preview → confirm → persist (same pattern as new entry) |
| History | Add "View history" link showing superseded values and timestamps |

### Phase 2 Acceptance Tests

| Test | Pass Criteria |
| --- | --- |
| P2-AT01 Correction supersedes old entry | Old entry has `is_superseded=true`; new entry is active; statistics returns new values |
| P2-AT02 Audit trail preserved | Both `PROVISIONAL_GAD_ENTRY_SUPERSEDED` and `PROVISIONAL_GAD_ENTRY_CREATED` logged in same transaction |
| P2-AT03 Duplicate prevention still works | Cannot create a second active entry for same series/barangay/period |
| P2-AT04 Correction respects office scope | Cannot correct another office's entries |
| P2-AT05 History view shows chain | UI shows original → correction with timestamps |
| P2-AT06 Migration is reversible | Down migration restores original unique constraint |

---

## Phase 3 — Barangay Cluster Aggregation

**Goal:** Allow selection and aggregation across barangay groups for sub-municipal analysis.

**Estimated effort:** 3–4 days. **Prerequisite:** Phase 1 complete.<br>
**Decision dependency:** D07 partial (approved grouping names, not boundary geometry).

### 3.1 Client-Side Multi-Select (Immediate)

| Item | Detail |
| --- | --- |
| UI change | Add multi-select checkbox column to statistics table; "Selected totals" summary row |
| Chart | Filter bar chart to selected barangays; show comparison |
| Implementation | Pure frontend state; no API change |
| File | `frontend/src/pages/BarangayStatistics.tsx` |

### 3.2 Persistent Cluster Model (Post-D07)

| Item | Detail |
| --- | --- |
| New table | `tagad_barangay_clusters` (id, name, code, description, created_at) |
| Junction | `tagad_barangay_cluster_members` (cluster_id, barangay_id) |
| API | `GET /api/barangay-clusters`, `POST /api/barangay-clusters` (admin only) |
| Statistics | `GET /provisional-gad/statistics?clusterId=...` aggregates across member barangays |
| Migration | New SQL migration |

### Phase 3 Acceptance Tests

| Test | Pass Criteria |
| --- | --- |
| P3-AT01 Multi-select sums correctly | Selected barangay totals equal sum of individual rows |
| P3-AT02 Chart filters to selection | Bar chart shows only selected barangays |
| P3-AT03 (Post-D07) Cluster aggregation | `GET /statistics?clusterId=X` returns correct cross-barangay totals |
| P3-AT04 (Post-D07) Cluster management | Admin can create/edit clusters; non-admin cannot |

---

## Phase 4 — Multi-Period Comparison and Municipal Roll-Up

**Goal:** Enable period-over-period comparison and municipality-wide totals across series.

**Estimated effort:** 2–3 days. **Prerequisite:** Phase 1 complete.

### 4.1 Multi-Period View

| Item | Detail |
| --- | --- |
| UI | Period range selector (from/to); side-by-side or stacked bar chart |
| API | `GET /provisional-gad/statistics-range?seriesId=...&periodFrom=...&periodTo=...` |
| Service | Query entries within period range; group by period then barangay |

### 4.2 Municipal Totals

| Item | Detail |
| --- | --- |
| Goal | Cross-series aggregation for the entire municipality |
| Challenge | Different series may count different populations (e.g., education vs. health); summing is statistically invalid without D04 counting rules |
| Interim | Display per-series municipal totals side by side; never auto-sum across series |
| Label | "Municipal totals by source series — these are not combined population counts" |

### Phase 4 Acceptance Tests

| Test | Pass Criteria |
| --- | --- |
| P4-AT01 Period range returns correct data | Each period in range has its own barangay breakdown |
| P4-AT02 Municipal totals per series | Total male + total female across all barangays for one series matches sum of individual rows |
| P4-AT03 Cross-series sums not auto-computed | UI does not display a single combined municipal total; each series total shown separately |
| P4-AT04 Empty periods shown as missing | Periods with no data display "No data", not zero |

---

## Implementation Boundaries

### Must Not Change in Any Phase

- Existing route paths, API contracts or response shapes (additive only)
- Database records or historical data
- Authentication/authorization model (extend, do not replace)
- D01–D13 decisions (all remain OPEN)
- Production infrastructure or deployed databases

### Testing Standards Per Phase

- Backend: integration tests against disposable PostgreSQL (existing runner pattern)
- Frontend: Playwright browser tests with real API (Edge channel)
- Full suite: `npm test`, `npm run typecheck`, `npm run build` for both frontend and backend
- `git diff --check` passes
- Each phase delivered on a dedicated branch; PR against `feat/dashboard-barangay-refinement`

---

## Risk Register

| Risk | Mitigation |
| --- | --- |
| Registry-derived dashboard numbers contradict provisional GAD totals | Clear labeling distinguishing "registry entries" from "source-series aggregate counts" |
| Correction workflow introduces data integrity edge cases | Serializable transactions with supersede-then-create pattern; extensive test coverage |
| Barangay cluster groupings are politically sensitive | Gate on D07; client-side multi-select is interim and user-controlled |
| ExcelJS adds bundle size | ExcelJS is already a backend dependency; no frontend bundle impact |
| Cross-series municipal totals misinterpreted | Explicit labels and separated display; never auto-sum |

---

## Phase Summary

| Phase | Effort | Dependencies | Deliverables |
| --- | --- | --- | --- |
| **1 — Export + Dashboard** | 2–3 days | None | Export endpoint, dashboard panel, export button |
| **2 — Corrections** | 2–3 days | None | Correction model, service, UI, audit trail |
| **3 — Clusters** | 3–4 days | Phase 1, D07 partial | Multi-select, cluster model (post-D07) |
| **4 — Comparison** | 2–3 days | Phase 1 | Period range, municipal totals by series |

**Total estimated effort:** 9–13 days across all four phases.

---

## Authorization Required Before Implementation

1. User authorization to begin Phase 1 implementation
2. D07 partial resolution before Phase 3.2 (persistent clusters)
3. D04 counting rules before Phase 4.2 (municipal totals across series)
4. Separate migration authorization before any schema changes (Phase 2, Phase 3.2)
