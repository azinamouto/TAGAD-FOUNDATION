# R2.1 — Canonical GAD-SDD dashboard and CSV export

Date: 2026-12-01 (Asia/Shanghai). Local engineering qualification only; no production access, deployment, push or merge.

## Baseline and preservation

Entry HEAD was `bc6fe10a7e7718e9b04028264c87484b10497778` on `feat/dashboard-barangay-refinement`. `git cat-file -t bc6fe10` returned `commit`; the required audit is the local baseline, not an assumed remote state. No branch switch, reset or destructive database operation was used.

Read `WORKSPACE.md`, `AGENT/agent.md`, `AGENT/skills.md`, R2 audit/implementation plan, `OPEN_DECISIONS.md`, and Increment 4/5 qualification evidence. There is no applicable `AGENTS.md` in this repository or its ancestor directories. The current R2.1 request supersedes the earlier plan's XLSX default, branch-creation proposal and later-phase features.

Pre-existing modified files were preserved and excluded from these commits: `WORKSPACE.md`, `backend/docs/audit-integrity.md`, `backend/docs/manual-deployment.md`, `backend/package.json`, `backend/scripts/qualify-insertion-recovery.ts`, `docs/realignment/REQUIREMENTS_TRACEABILITY.md`, `frontend/scripts/qualify-insertion-browser.mjs`, and `frontend/tests/browser/integration-hardening.spec.ts`.

Pre-existing untracked paths were also retained: `backend/docs/audits/`, `backend/scripts/check-database.ts`, `backend/scripts/migration-guidance.mjs`, `docs/audits/`, `docs/realignment/INCREMENT_5_PILOT_READINESS.md`, `docs/realignment/UI_REFINEMENT_INCREMENT_3.md`, and `docs/realignment/increment5-evidence/`.

## Implemented behavior

The primary dashboard renders the existing provisional statistics view in read-only mode, before an explicitly separate beneficiary-registry/program section. Manual entry and CSV/XLSX ingestion remain on their existing route. No alternate analytics engine, registry population estimate, schema change or migration was introduced.

Select exactly one source series and one annual, quarterly or monthly period. A native datalist offers recorded periods; an exact period can also be entered to inspect missing data. Summary cards, chart and accessible table use the same statistics response. Source reference, owning-office reference, period and provisional status remain visible. Coverage states recorded eligible versus available eligible barangays, missing records, and historical recorded rows whose references are now inactive. Available roster evidence is never represented as certification of a complete Talibon roster. Missing totals remain null; recorded zero remains zero.

Selections persist per user in tab-session storage, containing only series ID and period. Successful saves select the saved period when a batch has exactly one period and notify statistics subscribers. Multi-period batches do not choose or combine periods. Navigation back to the dashboard fetches fresh committed statistics for the retained selection; window focus also refreshes. Failed or changing requests clear old results and disable export. Context, statistics, period-list and export failures are retryable; blob error responses are decoded for their existing safe message.

## API contract

All routes remain under `/api/provisional-gad` with existing authentication, revocation checks, rate limiting and active-account/active-office requirements. Readers include existing VIEWER accounts within the same authorized office/barangay scope. Even ADMIN/SUPER_ADMIN cannot export another office's series through these routes. Synthetic references remain excluded outside test mode.

| Route | Contract |
| --- | --- |
| `GET /statistics?seriesId=<uuid>&period=<exact>` | Existing response retained, with additive `rows[].code`, `scope: {owningOfficeId, barangayId}` and `coverage: {eligible, recorded, missing, recordedEligible, inactiveRecorded}`. `missing` remains available at the original location. Totals include recorded authorized rows only, including retained historical rows with inactive references. |
| `GET /periods?seriesId=<uuid>` | Distinct persisted exact periods, descending, using the same office/barangay/synthetic entry predicate. A period occurring only outside the user's barangay is not disclosed. |
| `GET /export?seriesId=<uuid>&period=<exact>&format=csv` | CSV; `format` is optional and other formats are rejected. Calls `statistics()` directly and serializes that result. Repeated/array/object selection parameters, missing selections and invalid periods return 422. |

Existing error envelopes remain in use: unauthenticated 401, forbidden scope 403, invalid selection 422, storage/audit failure 503 (`PROVISIONAL_STORAGE_UNAVAILABLE`). When the database is unavailable, the existing router availability gate returns 503 before authentication. Empty authorized selections return 200 with missing rows and null totals; the CSV contains blank counts and a summary row. Responses are marked `Cache-Control: no-store`.

CSV is UTF-8 with BOM, CRLF records and quoted/escaped fields. Columns carry record type, series identity/provenance, office/barangay scope, exact period, barangay code/name, eligibility/synthetic flags, male/female/derived total, row source, coverage and a provisional notice. `record_type=barangay` rows are followed by one `record_type=summary` row; consumers must not add the summary back into the barangay totals. Missing counts are empty cells, never `0`. This is a working export, not the five-column ingestion template or an official report.

Text beginning with spreadsheet formula markers (including whitespace/control prefixes) is prefixed with an apostrophe before CSV quoting. Numeric zero is preserved. Filenames allow only ASCII letters, digits, underscores and hyphens from the series code plus the validated period. A durable `PROVISIONAL_GAD_EXPORT` audit records actor, series, exact period, scope, coverage and row count before response delivery; audit failure returns JSON 503, never a file. An audit confirms generation authorization, not successful receipt by a client. Separate requests can observe later committed data; this is refresh-on-read, not an immutable snapshot download.

## Changed files

- Backend: `server/services/ProvisionalGadService.ts`, `server/routes/provisionalGad.ts`, new `server/lib/gadStatisticsCsv.ts`, new `tests/canonicalGad.test.ts`, and `scripts/qualify-provisional-gad.ts`.
- Frontend: `src/pages/Dashboard.tsx`, `src/pages/BarangayStatistics.tsx`, new `scripts/qualify-canonical-gad-browser.mjs`, new `tests/browser/canonical-dashboard.spec.ts`, and period/context fixture updates in `provisional-gad.spec.ts`, `portal-refinement.spec.ts`, `scope-reduction.spec.ts`.
- Documentation: this report and the selected verification evidence file.

## Qualification

Logs are ignored local artifacts; selected results and hashes are retained in `r21-evidence.txt`.

Executed from the repository root unless `workdir` is specified:

```powershell
# Backend workdir; deliberately unusable synthetic database for ordinary tests.
$env:DATABASE_URL='postgresql://postgres@127.0.0.1:1/synthetic_unreachable'
$env:DIRECT_URL=$env:DATABASE_URL
$env:DATABASE_PROBE_DISABLED='true'
node --import tsx --test tests/canonicalGad.test.ts tests/provisionalGad.test.ts
node --import tsx --test --test-concurrency=2 tests/**/*.test.ts
npm run typecheck
npm run build

# Frontend workdir.
npm test
npm run typecheck
npm run build
$env:PLAYWRIGHT_CHANNEL='msedge'
$env:PLAYWRIGHT_PORT='5187'
node node_modules/@playwright/test/cli.js test --workers=1 --timeout=90000
# After layout fixes and deterministic test synchronization:
node node_modules/@playwright/test/cli.js test portal-refinement.spec.ts canonical-dashboard.spec.ts --workers=1 --timeout=90000

# Backend workdir; this runner overrides both database URLs with a fresh
# loopback PostgreSQL cluster, replays SQL there, and cleans up its own directory.
$env:GAD_BROWSER='1'
$env:PLAYWRIGHT_CHANNEL='msedge'
node scripts/run-provisional-qualification.mjs

# Repository root.
git diff --check
```

The initial `npm test` backend run was interrupted due to concurrent resource contention, then the entire test glob was executed with two workers and the package's `tsc` build was run explicitly. An initial two-worker browser run was also interrupted after timeouts; the complete suite was rerun with one worker. These interrupted runs are not counted as passes.

The first PostgreSQL run passed its API checks but timed out loading the cold Vite page at 30 seconds. Subsequent runs passed real manual/CSV/XLSX browser persistence and chart/table/export comparisons, then failed the mobile overflow assertion. The new registry wrapper lacked `min-width: 0`, allowing the registry chart's minimum content width to expand the dashboard. After that fix, element-width diagnostics exposed a second cause: a hidden canonical-chart tooltip retained a desktop position after resizing, expanding the 390-pixel document to 426 pixels. The chart now contains tooltip overflow. Desktop/mobile width assertions remain, including a hover-then-resize regression. Polling permits Recharts' asynchronous resize but does not relax the width requirement.

The browser harness keeps its isolated Vite cache under `node_modules` to avoid Babel treating optimized vendor files as application source and allows 120 seconds for initial navigation. Existing browser tests also exposed two timing assumptions: reopening the mobile drawer before React committed a hash-route change, and observing loading after a fixed 250 ms mocked response. Tests now wait for the committed active link and explicitly release the first response after checking loading. Existing accessibility/navigation/error assertions and all data assertions were retained.

### Executed results

| Check | Observed result |
| --- | --- |
| Focused backend validation/CSV tests | 7/7 passed, including control-character period rejection, CSV quoting/formula protection, scoped predicates, zero/missing/inactive coverage. |
| Complete backend test glob | 282/282 tests, 70 suites, zero failures/skips. |
| Backend typecheck and package build | Passed; the existing build is `tsc` with `noEmit` in the repository configuration. |
| Complete frontend unit suite | 19/19 passed, zero failures/skips. |
| Final frontend typecheck / production build | Both passed. Existing >500 kB chunk warning remains. |
| Complete intercepted Playwright suite | 51/54 passed in the full run; three portal layout/navigation checks failed before correction/synchronization. A first focused recheck passed 7/9 and exposed the loading timing assumption. |
| Final affected browser rerun | 9/9 passed: canonical dashboard plus all portal/accessibility cases at 320, 390, 768, 1024 and 1440 pixels. Includes all previously failing scenarios. This is not claimed as a separate clean full-suite run. |
| Real PostgreSQL qualification | 23/23 named scenarios passed after replaying the existing SQL history into a fresh PostgreSQL 18 cluster. Actual HTTP manual/CSV/XLSX commit/readback, scope restrictions, exact-period/series isolation, duplicate/invalid rejection, zero/missing semantics, CSV values/formula protection, export audit success/failure, RLS/Data API grants and unavailable storage are covered. |
| Real Edge + API + PostgreSQL | Manual, CSV and XLSX form submissions each persist 12 male + 13 female = 25 total; dashboard summaries, chart tooltips, table and downloaded CSV agree. Each persisted entry has exactly one creation audit. Navigation, reload, and 390/1280-pixel layouts pass with no runtime errors. No API interception is used in this harness. |
| Whitespace / preservation | `git diff --check` passed. Only task files were staged; the eight pre-existing modified files and untracked paths listed above remain outside the commits. |

There are no remaining policy-independent R2.1 implementation blockers. Earlier failures and interrupted attempts are retained in the evidence hashes and explained above; they are not silently counted as passes. Screenshots from the final real-browser run were inspected and remain in ignored `frontend/test-results/r21/` output.

### Commits

| SHA | Completed change |
| --- | --- |
| `3a21bc241d22cf9d5237315bcb3404e04612100e` | `feat(gad): add authorized statistics CSV export` — shared scope/coverage/period contract, CSV and audit, focused backend tests. |
| `947e795494e05524636f035f2d33b4dbebfce6bf` | `feat(gad): integrate canonical dashboard statistics` — shared dashboard/intake presentation, selections, refresh, export action and browser coverage. |
| `5f710e35e37a1f023578273f506b46bc4bc0ae82` | `test(gad): verify dashboard and export integrity` — real database/browser qualification, strict period regression, responsive fixes and deterministic browser synchronization. |

This report and `r21-evidence.txt` are delivered by the subsequent `docs(gad): record R2.1 qualification` commit. Its self-referential SHA is available through `git log -1 --format=%H -- docs/realignment/R2_1_CANONICAL_DASHBOARD.md` and is included in the delivery response.

## Remaining boundaries and next increment

D01–D13 remain OPEN. This work does not approve geographic/source references, institutional export personas, privacy/public-release policy, official report templates, correction rules, production configuration or pilot acceptance. The unrelated registry authorization findings in Increment 5 remain outside this change; canonical GAD reads/exports retain their own narrower office/barangay checks.

No production data or approved LGU fixtures were accessed. Real-browser qualification uses a signed token for an actual synthetic PostgreSQL user; existing authentication reloads that account. It does not independently qualify the interactive login form. Coverage is against the available authorized roster, not an invented denominator of 25. No clusters, maps, trends, cross-series reconciliation, corrections or CBMS expansion were added.

Recommended next increment: **R2.2 — Approved-source pilot qualification**. Obtain named D02/D05 export/scope authority, D07/D08 reference/source evidence, D10 isolated pilot environment ownership and D12 acceptance participants; then repeat these same intake/dashboard/export scenarios with the approved scope and fixtures in a separately authorized pilot environment. Correction/amendment implementation remains gated by D04/D08 decisions and separate migration review.
