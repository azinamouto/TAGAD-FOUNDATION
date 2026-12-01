# R2.4 - GAD-SDD functional completion

Date: 2026-12-01 (Asia/Shanghai). Branch: `feat/dashboard-barangay-refinement`.

## Features completed

The active workspace now focuses on canonical, provisional GAD sex-disaggregated counts. Existing PostgreSQL persistence, authorization, intake validation, duplicate prevention, statistics, charts, CSV exports, record provenance and import history are reused. No schema, role, office scope, correction permission or publication policy was changed.

- Dashboard contains canonical GAD-SDD statistics only. Registry/program/budget analytics no longer appear in the active dashboard.
- Dashboard, Barangay Statistics and Reports share the existing statistics component and authorized statistics/export endpoints. Source, exact period and barangay selection persist within the user's browser session and pass through links to related views.
- All authorized barangays, one barangay and selected clusters support male/female totals, distribution percentages, comparisons, missing-record rows and coverage warnings. Recorded zero remains distinct from missing data.
- Data Encoding is the single active entry point for manual, CSV and XLSX intake and source-series creation. It explains required fields, count semantics, source ownership, preview and confirmation. Validation preview shows valid/error row counts; existing duplicate/conflict messages and insert-only transactions remain intact.
- CSV and XLSX templates are downloadable from the existing authenticated template endpoint. XLSX uses the existing ExcelJS dependency, one worksheet, the canonical five headers and text-formatted columns. Templates contain no fabricated sample records.
- Successful saves identify the inserted count and link directly to the persisted batch, including multi-period batches. The manual form resets after successful save.
- Record Management supports server-side search by barangay name/code, source reference and stored filename, applied before pagination. Records and import history retain source, exact period, origin, batch, provenance and creation-audit information.
- Statistics-to-record drilldowns carry source/period and single or multiple barangay selection. Each row also links to its individual barangay records. Explicit empty clusters remain empty; users can clear the cluster restriction.
- Existing administrator-only user management remains accessible as User Administration. Readers see a read-only explanation in Data Encoding. Server-side write authorization remains authoritative.

## Navigation and retained routes

| Main destination | Route |
| --- | --- |
| Dashboard | `/dashboard` |
| Barangay Statistics | `/barangay-statistics` |
| Data Encoding | `/data-encoding` |
| Record Management | `/barangay-statistics/records` |
| Reports | `/reports` |
| User Administration (existing admin restriction) | `/users` |

Duplicate statistics links and program, accomplishment, budget and beneficiary management links were removed from active navigation. Existing program/planning/accomplishment routes and data remain intact. The beneficiary screen remains at `/beneficiaries` and `/admin/beneficiaries`; its implementation is unchanged. The former dashboard and report implementations are retained as `LegacyDashboard.tsx` and `LegacyReports.tsx`, reachable through authenticated `/legacy/dashboard` and `/legacy/reports`. Existing `/admin/dashboard`, `/admin/data-encoding` and `/admin/reports` aliases use the focused screens. No historical data, API routes or tables were deleted.

## Functional workflows

1. **Review counts:** Open Dashboard, choose one source and an exact recorded or manually entered period. Choose all barangays, clear and select an individual barangay, or select a cluster. Charts, totals, missing rows and CSV export use the same selection. Annual, quarterly and monthly periods remain separate.
2. **Investigate:** Open Record Management from the selected statistics, or click a barangay row. Search across matching persisted records, refine origin/period/barangay, and paginate. Expand Record provenance for identifiers, original file attribution, creator reference and available creation audit. Import history lists persisted file-backed batches; View batch records retains matching filters.
3. **Encode:** Open Data Encoding. Select or create an authorized source series, fill every manual field or download a CSV/XLSX template and upload completed rows. Use exact eligible barangay codes. Review the preview, fix every validation error and confirm. Existing source/period/barangay coordinates cannot be overwritten. Follow View saved batch records after success.
4. **Report:** Open Reports directly or through Open report in statistics. Select source, period and scope, inspect coverage, export CSV or choose Print report. Browser printing can also save PDF where supported; this is not a new server PDF generation endpoint.

## Report capabilities and interpretation

Reports provide a municipal overview **within the current authorized office/barangay scope**, individual barangay statistics and selected cluster comparisons. They include source code/name/reference, exact period, selection scope, male/female/derived totals, recorded distribution percentages, coverage and missing records. Counts are never combined across sources or periods. Zero-total distribution is explicitly not applicable.

All reports remain provisional working reports, not approved LGU statistics or official municipal population totals. Even complete coverage of the available authorized roster does not certify complete municipal coverage. Inactive reference records retain the existing inclusion and disclosure behavior.

CSV uses the unchanged authorized export/statistics service and includes source/period/office scope, barangay rows, totals, coverage and provisional notices. Print CSS suppresses navigation, account controls, filters and the chart; it prints the report metadata, totals, coverage and the full table with repeating table headers. Print layout has been implemented but has not been visually qualified.

## API changes and security

- `GET /api/provisional-gad/template?format=xlsx` returns a header-only workbook; omitted format or `csv` retains the CSV template. Unsupported formats are rejected.
- Existing records/imports endpoints accept optional `search` (trimmed, 1-200 characters) and `barangayIds` (JSON array using the existing UUID/unique/maximum-1000 selection validator).
- Search and cluster predicates intersect existing source ownership, active account/office, assigned-barangay and synthetic-exclusion scope. Foreign/unavailable selected barangays are rejected. Existing pagination and scoped creation-audit projection remain unchanged.
- No correction mutation, additional dependency, migration, production access, push or deployment was introduced.

## Remaining blockers and limitations

- Corrections remain disabled until LGU decisions D02/D08/D09 approve authority, source ownership and review rules. Revision history and correction mutations remain a future policy-dependent increment.
- Official roster/source evidence, reconciliation and institutional approval remain external prerequisites. This increment cannot establish official population figures or expand municipality-wide access beyond existing office/barangay permissions.
- Import history still represents persisted file-backed entries only. Failed/cancelled/preview-only attempts are not fabricated as historical jobs. Legacy no-filename records retain qualified origin labels.
- Database-backed search performance, actual XLSX roundtrip, end-to-end saves, role-specific browser behavior, mobile/accessibility behavior and print pagination were not verified in this increment. Large-volume search/index optimization is deferred until measured.
- Existing legacy/public modules remain reachable at their retained routes; this task reduces active authenticated navigation rather than deleting those modules.

## Checks performed and deferred

| Check | Result |
| --- | --- |
| Initial Git status and branch | Expected branch; pre-existing local work identified and preserved |
| Frontend `npm --prefix frontend run typecheck` | Passed |
| Backend `npm --prefix backend run typecheck` | Passed after fixing the optional cluster filter's TypeScript union |
| Frontend `npm --prefix frontend run build` | Passed; Vite warned about chunks above 500 kB |
| `node --import tsx --test tests/gadManagement.test.ts` from backend | 6/6 passed; focused mocks/validation only, not PostgreSQL integration |
| `git diff --check` on changed implementation/test paths | Passed |
| Full regressions, PostgreSQL qualification, browser suites, visual/print/mobile/accessibility qualification | Deferred per increment scope |

The focused backend check used an unreachable loopback synthetic database URL and `DATABASE_PROBE_DISABLED=true`. No live database was accessed. Existing filter tests were extended for bounded search and cluster parsing; the scoped record-read test checks that search remains inside office/barangay constraints. These checks do not establish runtime or production acceptance.

Read repository guidance in `WORKSPACE.md`, `AGENT/agent.md`, `AGENT/skills.md` and the R2.3 handoff. No applicable `AGENTS.md` was found. Pre-existing tracked edits in WORKSPACE, backend deployment/audit docs, backend package/scripts, traceability and frontend qualification files remain excluded. Existing untracked audit/readiness/evidence files and database scripts were preserved. Final status after implementation commits matched that initial unrelated working set.

## Changes and commits

| Commit | Changes |
| --- | --- |
| `9323aa4b1e989849f38971577e4a37621eecc75a` | Scoped record search, cluster filters, URL drilldowns, focused management checks |
| `3a5b4d947e755f3b955536cd971cd0eef128db91` | Six-destination navigation, canonical dashboard/statistics/reports, printable layout, unified intake, CSV/XLSX templates, saved-batch links and retained legacy screens |

The documentation commit is available using `git log -1 --format=%H -- docs/realignment/R2_4_FUNCTIONAL_COMPLETION.md` and in the delivery response.

## Next development step

Manually accept the connected workflows in a development environment using authorized synthetic fixtures: save manual/CSV/XLSX input, inspect the saved batch, attempt duplicate/conflicting intake, compare dashboard/report/CSV selection and totals, print a multi-page report, and repeat with reader/encoder/admin and assigned-barangay accounts. Fix concrete findings before release. Obtain the correction authority matrix before implementing immutable revisions and corrections; do not infer permissions from administrator or encoder role names.
