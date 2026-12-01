# R2 — Scope Reduction Audit

**Date:** 2026-12-01 (Asia/Manila).<br>
**Branch:** `feat/dashboard-barangay-refinement` (HEAD `a912b4f`).<br>
**Baseline:** Increments 1–5 merged; 6 modified + 7 untracked files in working tree.<br>
**Authority:** User-supplied proposal I–XIII, D01–D13 decision register (all OPEN), and R2 mission statement.
**Scope:** Audit only — no code, schema, migration or test changes.

---

## 1. R2 Mission and Reduced Scope

TAGAD's R2 scope is a **sex-disaggregated data system** for male/female counts across the Municipality of Talibon, per barangay and selected barangay clusters. The core workflow is:

> Manual Entry / CSV / XLSX → Validate → Preview → Persist → Automatically Visualize → Filter → Export.

This audit determines which existing modules directly serve that workflow, which need simplification, and which are outside the reduced scope.

---

## 2. Git State and Working Tree

| Property | Value |
| --- | --- |
| HEAD | `a912b4f` — docs: record increment 4 persistence qualification and evidence |
| Branch | `feat/dashboard-barangay-refinement` |
| Modified (tracked) | `WORKSPACE.md`, `audit-integrity.md`, `manual-deployment.md`, `backend/package.json`, `qualify-insertion-recovery.ts`, `REQUIREMENTS_TRACEABILITY.md`, `integration-hardening.spec.ts` |
| Untracked | `backend/docs/audits/`, `backend/scripts/check-database.ts`, `backend/scripts/migration-guidance.mjs`, `docs/audits/`, `docs/realignment/INCREMENT_5_PILOT_READINESS.md`, `docs/realignment/UI_REFINEMENT_INCREMENT_3.md`, `docs/realignment/increment5-evidence/` |
| Local branches | 25 local, including `work/gad-sdd-scope-reduction`, `refactor/gad-sdd-realignment`, `main` |
| Remote | `origin` → `azinamouto/TAGAD-FOUNDATION`; `main` is default |

> [!IMPORTANT]
> All local edits are preserved. No destructive Git operations are performed.

---

## 3. Canonical Data Sources for Sex-Disaggregated Barangay Counts

Three distinct data stores hold male/female counts. They are **not interchangeable**.

| Data Store | Schema Table | Grain | Use in R2 |
| --- | --- | --- | --- |
| **Provisional GAD Entries** | `tagad_provisional_gad_entries` | Aggregate male/female per barangay per period per source series | **PRIMARY for R2.** Purpose-built for sex-disaggregated aggregate counts. Office-scoped, audit-logged, with provenance and roster evidence. |
| Beneficiary Registry | `tagad_beneficiaries` | Individual person records (name, sex, age, barangay) | **SECONDARY.** Dashboard currently derives its sex-by-barangay chart from this table. These are registry entries, not population or participation counts. |
| Statistical Observations | `tagad_statistical_observations` | Generic numeric observations by indicator/dataset/dimension | **DEFER.** General-purpose infrastructure; no curated GAD sex-disaggregation template exists yet. |

### Critical Architecture Gap

The existing **Dashboard** (`DashboardService.ts` lines 28–69) derives its male/female by-barangay totals from `tagad_beneficiaries.groupBy(['barangayId', 'sex'])`. This counts **registry entries**, not source-series aggregate data. Meanwhile, the **BarangayStatistics** page (`/barangay-statistics`) queries the **provisional GAD entries** via `ProvisionalGadService.statistics()` and renders a correct Recharts bar chart with per-barangay male/female breakdown.

**R2 Recommendation:** The provisional GAD entry system (`ProvisionalGadSeries` → `ProvisionalGadEntry` → `ProvisionalGadReference`) is the canonical data source for R2's sex-disaggregated barangay counts. The dashboard should be adapted to surface this data alongside or instead of registry-derived approximations.

---

## 4. Confirmed Capabilities (Increments 1–5)

| Capability | Evidence | Status |
| --- | --- | --- |
| Manual entry of male/female per barangay | `BarangayStatistics.tsx` form, `ProvisionalGadService.preview/commit` | ✅ Working |
| CSV import (5-column template) | `parseEntryFile()` CSV path, `/provisional-gad/preview` | ✅ Working |
| XLSX import (single worksheet) | `parseEntryFile()` XLSX path with ZIP validation | ✅ Working |
| Row-level validation (duplicates, roster evidence, counts) | `validateEntryRows()`, `rowSchema` | ✅ Working |
| Preview before persist | HMAC-signed confirmation token, 15-minute expiry | ✅ Working |
| Transactional persist with audit | `ProvisionalGadService.commit()`, serializable isolation, `AuditService.logActionTx` | ✅ Working |
| Automatic visualization | Recharts horizontal bar chart on `BarangayStatistics.tsx` | ✅ Working |
| Filter by series and period | Series selector + period input, automatic statistics refresh | ✅ Working |
| Barangay roster evidence gating | `ProvisionalGadReference` table, synthetic/active flags | ✅ Working |
| Office-scoped access control | `actor()` enforces active account + explicit office | ✅ Working |
| Source series management | Create series with code/name/sourceReference, office-locked | ✅ Working |
| Template download | `GET /provisional-gad/template` returns CSV header | ✅ Working |
| PostgreSQL persistence qualification | 16/16 recovery checks, 280/280 backend, 53/53 Playwright | ✅ Qualified |

### Not Yet Confirmed

| Gap | Dependency |
| --- | --- |
| Export of provisional GAD data to Excel/PDF | No export endpoint exists on `provisionalGad` routes |
| Dashboard integration with provisional GAD data | Dashboard reads beneficiary registry only |
| Barangay cluster/group aggregation | No grouping model in schema |
| Municipal totals from provisional data | `statistics()` returns per-series/period totals but no cross-series roll-up |
| Correction/amendment workflow | Overwriting is explicitly disallowed; no correction mechanism |
| Multi-period comparison / trend | Single-period view only |
| Public/external visualization | Provisional data is internal workspace only |

---

## 5. Dependency Map

```mermaid
flowchart LR
  BS["BarangayStatistics.tsx"] -->|GET /provisional-gad/context| PGR["provisionalGad routes"]
  BS -->|POST /provisional-gad/preview| PGR
  BS -->|POST /provisional-gad/commit| PGR
  BS -->|GET /provisional-gad/statistics| PGR
  BS -->|GET /provisional-gad/template| PGR
  PGR --> PGS["ProvisionalGadService"]
  PGS --> PRS["Prisma: ProvisionalGadSeries"]
  PGS --> PRE["Prisma: ProvisionalGadEntry"]
  PGS --> PRR["Prisma: ProvisionalGadReference"]
  PGS --> AUD["AuditService"]
  PGS --> BAR["Prisma: Barangay"]
  PGS --> USR["Prisma: User + Office"]

  DASH["Dashboard.tsx"] -->|GET /api/dashboard/stats| DSR["dashboard routes"]
  DSR --> DSS["DashboardService"]
  DSS --> BEN["Prisma: Beneficiary.groupBy(sex)"]
  DSS --> BAR
```

---

## 6. Module Classification

| Module | Path(s) | Disposition | Rationale |
| --- | --- | --- | --- |
| **Provisional GAD Entry** | `services/ProvisionalGadService.ts`, `routes/provisionalGad.ts`, `pages/BarangayStatistics.tsx` | **KEEP** | Core R2 workflow. Manual entry, CSV/XLSX import, preview, persist, visualize, filter — all working. |
| **Auth / Session / RBAC** | `middleware/authMiddleware.ts`, `services/AuthService.ts`, `modules/auth/*` | **KEEP** | Required foundation. Office-scoped access is R2 prerequisite. |
| **Barangay Reference** | `Barangay` model, `BarangayService.ts`, `ProvisionalGadReference` | **KEEP** | The 25-barangay roster is the geographic dimension for all R2 data. |
| **Office / User Management** | `services/UserService.ts`, `pages/UserManagement.tsx` | **KEEP** | Account provisioning and office assignment feed ProvisionalGadService actor context. |
| **Audit Logging** | `services/AuditService.ts`, `tagad_audit_logs` | **KEEP** | Provisional entries are audit-logged. Required for data governance. |
| **Dashboard** | `services/DashboardService.ts`, `pages/Dashboard.tsx` | **SIMPLIFY** | Currently shows registry-derived sex-by-barangay. R2 needs it to also (or instead) show provisional GAD entry data. Registry summary cards can remain. |
| **Beneficiary Registry** | `services/BeneficiaryService.ts`, `pages/DataEncoding.tsx`, ingestion module | **SIMPLIFY** | Registry CRUD and CSV import are working. R2 retains them but they are not the canonical source for sex-disaggregated aggregate counts. Clarify labels. |
| **Reports / Exports** | `controllers/reportController.ts`, `pages/Reports.tsx` | **SIMPLIFY** | Existing GPB/GAR/registry exports retained. Add provisional GAD data export (Excel). |
| **Programs / GAD Plans / Accomplishments** | Program/Plan/Accomplishment services and pages | **DEFER** | Full GAD planning workflow is outside the R2 sex-disaggregated data scope. Retain existing functionality; do not expand. |
| **Statistical Catalog / Data Grid / Table Builder** | Statistical services, catalog, grid, builder pages | **DEFER** | Generic statistical infrastructure. R2 uses the purpose-built provisional GAD system instead. Already hidden from sidebar navigation. |
| **Geography / GeoJSON / Map** | Barangay geo fields, boundary JSON | **DEFER** | Interactive map (S01) requires D07 boundary authority. Table/chart visualization suffices for R2. |
| **MOV Attachments** | `services/MOVAttachmentService.ts` | **DEFER** | Evidence storage supports program monitoring, not R2 core workflow. |
| **Citizen Feedback** | `services/FeedbackService.ts`, `pages/PublicFeedback.tsx` | **DEFER** | Public engagement feature; not R2 scope. |
| **HGDG Scoring / Budget Validation** | `services/HgdgScoringService.ts`, `services/GadBudgetValidator.ts` | **DEFER** | GAD planning tools; D06/D09 dependent. |
| **CBMS Reconciliation** | `services/reconcileCbmsCatalog.ts`, `data/cbmsSourceRows.ts` | **DEFER** | Comprehensive CBMS is outside R2 scope per existing assessment. |
| **Household Model** | `tagad_households` | **DEFER** | Household survey/linkage expansion deferred per D04/D05. |
| **Public Portal** (demographics, programs, accomplishments, plans) | `pages/public/*`, `publicController.ts` | **DEFER** | Public release requires D05 decision. R2 is an internal workspace tool. |
| **Gemini AI Integration** | `GEMINI_API_KEY` env var | **RETIRE** | No AI analytics implemented; env var referenced but unused in R2 scope. Remove reference from documentation only; do not change code. |
| **Old SQLite Artifact** | `backend/prisma/dev.db` | **RETIRE** | Historical artifact. Retention review recommended before deletion; do not delete in R2. |

> [!WARNING]
> **DEFER does not mean disable.** All routes, APIs, database tables and stored records are retained. DEFER means no R2 development effort is allocated to these modules. Existing functionality continues to work.

---

## 7. Barangay Cluster / Group Aggregation Gap

R2 specifies "selected barangay clusters." The current schema has no **barangay grouping** model. Each entry is per-barangay. To support cluster aggregation:

- **Option A:** Add a `BarangayCluster` model (many-to-many with `Barangay`), and a cluster-aware aggregate query. Requires D07 for approved groupings.
- **Option B:** Client-side aggregation over selected barangays in the statistics response. Simpler; no schema change.
- **Option C:** Defer to D07/D12 and display individual barangay data only.

**Recommendation:** Option B for R2 (client-side multi-select and sum), with Option A as a future migration when D07 provides official groupings.

---

## 8. Export Gap

The provisional GAD system has no export endpoint. The existing report infrastructure (`ExcelJS`, `PDFKit`) can be reused. Required:

- `GET /provisional-gad/export?seriesId=...&period=...&format=xlsx` — returns the same data as `statistics()` in a downloadable workbook.
- Audit the export action.
- PDF variant optional for R2.

---

## 9. Correction / Amendment Gap

`ProvisionalGadService.commit()` explicitly rejects duplicate `(seriesId, barangayId, period)` entries. There is no update or soft-delete mechanism. Options:

- **Option A:** Add an `updatedAt`-tracked amendment with audit trail and previous-value preservation.
- **Option B:** Allow deletion of a specific entry (with audit) followed by re-entry.
- **Option C:** Defer corrections to a later increment; existing data is append-only.

**Recommendation:** Option A is safest for data governance. Requires careful design to avoid orphaning audit records. Gate on D04/D08 counting rules.

---

## 10. Decisions Impacting R2

| Decision | R2 Impact | Blocking? |
| --- | --- | --- |
| D01 Scope/version | R2 narrows scope; does not need full D01 resolution | No |
| D02 Personas/scope | Office-scoped access is working; barangay isolation (U04) is a known gap | Partial |
| D03 Data dictionary | MALE/FEMALE binary is R2 scope; additional categories deferred | No |
| D04 Counting grain | Provisional entries are explicitly aggregate, not person-level | No |
| D05 Privacy/release | R2 is internal workspace; no public release | No |
| D06 Official reports | R2 exports are working outputs, not certified reports | No |
| D07 Geography | Barangay roster exists; boundary map deferred; cluster grouping needed | Partial |
| D08 Source intake | Provisional GAD series model provides source provenance | No |
| D09 Workflow/budget | R2 does not implement GAD approval workflow | No |
| D10 Operations | Local qualification done; deployment qualification remains | No for R2 dev |
| D11 Performance | Fetch-on-filter is R2 scope | No |
| D12 Pilot/rollout | R2 must produce pilot-ready output | Partial |
| D13 Budget | R2 fits within existing stack; no new infrastructure | No |

---

## 11. Database Migration Safety

The provisional GAD tables were added in migration `20261017000002_provisional_gad_entries.sql`. No schema changes are proposed for R2 Phase 1. Future phases (export endpoint, cluster aggregation) may require:

- A `tagad_barangay_clusters` junction table (Phase 3)
- An `updated_at` / `superseded_by` column on `tagad_provisional_gad_entries` for corrections (Phase 2)

> [!CAUTION]
> Any migration must be tested against the disposable PostgreSQL runner before deployment. No production migration is authorized by this audit.

---

## 12. Summary of R2 Readiness

**What works today for R2:**
- Complete manual entry → validate → preview → persist → visualize → filter cycle via `/barangay-statistics`
- CSV and XLSX import with template download
- Office-scoped access, audit logging, roster evidence gating
- PostgreSQL persistence qualified locally

**What is missing for R2:**
1. Export (Excel/PDF) of provisional GAD statistics
2. Dashboard integration with provisional GAD data (currently shows registry data)
3. Barangay cluster/group selection and aggregation
4. Correction/amendment workflow for persisted entries
5. Municipal-level cross-series totals
6. Multi-period comparison views

**What is explicitly outside R2:**
- GAD planning/budgeting/accomplishment workflows
- Generic statistical catalog/grid/builder expansion
- Interactive boundary map
- Official report certification
- Public data release
- Sensitive service data (WCPD/VAWC)
- Household survey linkage
- CBMS reconciliation expansion
