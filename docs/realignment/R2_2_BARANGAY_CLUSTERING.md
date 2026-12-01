# R2.2 — Multi-barangay clustering

Date: 2026-12-01 (Asia/Shanghai). Local implementation and synthetic qualification only. No push, merge, deployment or production access was performed. No schema or migration files were changed.

## Initial Git state and resumed baseline

Branch: `feat/dashboard-barangay-refinement`. Entry HEAD: `95273481480ae8678d6e4a4412e98bedf46b9e8c` (R2.1). There were no R2.2 changes at entry.

The eight pre-existing modified files were preserved and excluded from this increment's commits:

- `WORKSPACE.md`
- `backend/docs/audit-integrity.md`
- `backend/docs/manual-deployment.md`
- `backend/package.json`
- `backend/scripts/qualify-insertion-recovery.ts`
- `docs/realignment/REQUIREMENTS_TRACEABILITY.md`
- `frontend/scripts/qualify-insertion-browser.mjs`
- `frontend/tests/browser/integration-hardening.spec.ts`

Pre-existing untracked paths were also retained: `backend/docs/audits/`, `backend/scripts/check-database.ts`, `backend/scripts/migration-guidance.mjs`, `docs/audits/`, `docs/realignment/INCREMENT_5_PILOT_READINESS.md`, `docs/realignment/UI_REFINEMENT_INCREMENT_3.md`, and `docs/realignment/increment5-evidence/`.

On inspection, `r22-baseline-browser.log` had reached test 41 and Playwright PID 27212, worker PID 36136 and Vite PID 36844 were still active. No duplicate suite was started. The same process completed naturally: **54/54 passed in 2.7 minutes**; subsequent process inspection confirmed it had exited. There were no baseline application failures, test failures or environment failures to repair. The `NO_COLOR`/`FORCE_COLOR` warning is non-fatal; PowerShell renders native stderr as `NativeCommandError`, but the run completed successfully.

The completed R2 audit was not repeated. The R2.1 delivery report and the affected service, route, dashboard and qualification scripts supplied the implementation context.

## Implemented behavior

The existing dashboard/intake statistics component now has a searchable checkbox group, Select All and Clear Selection. Search matches names and codes without changing selected rows. Native checkboxes, labels, fieldset/legend, a live selection status, keyboard Tab/Shift+Tab, Space and button Enter support keyboard and assistive-technology use. The list scrolls vertically, labels wrap and buttons wrap at narrow widths.

The default All view includes every available authorized barangay for the source and period, including R2.1's retained historical records with inactive references. Selecting one checkbox gives a single-barangay view; selecting multiple gives a cluster view. Clearing produces an explicit empty selection: no barangay rows, no chart, null totals displayed as “No data”, zero selected coverage, and a CSV containing only its header and empty summary. It never restores All implicitly.

Source series and exact reporting period remain independent filters. Barangay changes do not alter either. Changing source or period resets the barangay selection to All, as disclosed beside the controls, so historical-only selections cannot leak across datasets. R2.1's per-user tab-session persistence of source/period remains; clusters themselves are temporary and reset on remount. A single-period successful intake also resets to All when selecting the saved period.

Summary cards, chart, table, missing-data disclosure and coverage use the same server statistics response. No client aggregation engine was added. Counts are sums of recorded selected rows in exactly one series and period. Missing rows stay null; a recorded male/female zero remains numeric zero. Coverage is selected recorded eligible / selected eligible, with missing eligible and retained inactive recorded counts disclosed separately. It is not certification of a complete Talibon roster.

Response state is keyed to the full series/period/selection tuple. Changing it hides stale results and disables export immediately; cancelled requests cannot restore older counts. Source/period changes hide the prior options. A 403 clears previously displayed options and counts, with Select All still available to request current authorized options. Failed reads remain retryable.

## API, authorization and export consistency

Both existing `GET /api/provisional-gad/statistics` and `GET /api/provisional-gad/export` accept an optional `barangayIds` query parameter containing one JSON array of UUID strings:

| Input | Meaning |
| --- | --- |
| Parameter omitted | All available authorized barangays |
| `barangayIds=[]` | Explicit empty selection |
| `barangayIds=["uuid"]` | Single barangay |
| `barangayIds=["uuid1","uuid2"]` | Multiple barangays |

Values must be URL encoded in requests. Repeated/array/object parameters, non-array JSON, malformed identifiers, duplicate identifiers and more than 1,000 identifiers receive 422. Validation also runs at the service boundary, not only in the HTTP parser. Any unavailable identifier, including one mixed with valid IDs, rejects the entire request with 403; it is never silently dropped.

Authorization still reloads the active actor/office and requires series ownership by that office. Available identities are the union of authorized active references and historical identities from an entry query already restricted by `entryScope()` and the exact period. This preliminary query selects identity/name/code only, not counts. Every requested ID is checked against that authorized set before the statistics count query. The count query retains the original office, assigned-barangay, series and non-test synthetic exclusion predicates and intersects them with `AND barangayId IN (...)`. The selected active references determine missing rows. Database uniqueness and the existing union by barangay ID prevent double counting.

The additive response fields are `selection.barangayIds` (null for All, array otherwise) and `availableBarangays` (authorized ID/code/name/eligibility options for that source/period). The options list does not contribute to totals or export rows.

Export receives the exact same selection as the displayed request, calls the same `statistics()` method, and retains R2.1's CSV serializer, formula protection, missing-value blanks, filename protection, no-store response, and durable pre-delivery audit. Audit state now records the barangay selection as well as scope, coverage, period and row count. Rejected selections produce no export audit or file. The CSV contract remains one row per selected available barangay followed by a summary; consumers must not add the summary into the barangay totals.

As in R2.1, export is a fresh authorized read, not an immutable snapshot: a concurrent committed intake may change values between the displayed read and a later download. No cross-series or cross-period reconciliation was introduced.

## Exact files changed

- `backend/server/lib/gadBarangaySelection.ts` — new strict shared selection parsing/validation.
- `backend/server/routes/provisionalGad.ts` — pass the filter through existing statistics/export routes.
- `backend/server/services/ProvisionalGadService.ts` — authorized options, selected database query, shared aggregation and export audit selection.
- `backend/tests/barangayClustering.test.ts` — selection, authorization, counts, coverage and CSV unit tests.
- `backend/scripts/qualify-provisional-gad.ts` — real PostgreSQL/HTTP cluster qualification.
- `frontend/src/components/BarangaySelection.tsx` — new accessible searchable selection controls.
- `frontend/src/pages/BarangayStatistics.tsx` — synchronized selection, results, coverage and export parameters.
- `frontend/tests/browser/barangay-clustering.spec.ts` — mocked browser interaction, accessibility, races and responsive tests.
- `frontend/scripts/qualify-canonical-gad-browser.mjs` — live database/API/browser cluster download and layout checks.
- `docs/realignment/R2_2_BARANGAY_CLUSTERING.md` — this report.
- `docs/realignment/r22-evidence.txt` — preserved baseline/failure evidence, final check summaries and log hashes.

## Verification

Ordinary backend tests use an intentionally unreachable synthetic database URL; they are not real database integration. Intercepted Playwright tests mock API responses. The isolated qualification runner separately creates a fresh loopback PostgreSQL 18 cluster, replays the existing SQL history, runs actual Prisma/HTTP checks and real Edge browser operations without API interception, and shuts down/removes only its verified scratch directory.

Executed commands (backend/frontend working directory as indicated):

```powershell
# Backend ordinary tests; no configured database is used.
$env:DATABASE_URL='postgresql://postgres@127.0.0.1:1/synthetic_unreachable'
$env:DIRECT_URL=$env:DATABASE_URL
$env:DATABASE_PROBE_DISABLED='true'
node --import tsx --test tests/canonicalGad.test.ts tests/provisionalGad.test.ts
node --import tsx --test tests/barangayClustering.test.ts tests/canonicalGad.test.ts tests/provisionalGad.test.ts
node --import tsx --test --test-concurrency=2 tests/**/*.test.ts
npm run typecheck
npm run build

# Frontend
npm test
npm run typecheck
npm run build
$env:PLAYWRIGHT_CHANNEL='msedge'
$env:PLAYWRIGHT_PORT='5187'
node node_modules/@playwright/test/cli.js test barangay-clustering.spec.ts canonical-dashboard.spec.ts provisional-gad.spec.ts --workers=1 --timeout=90000
node node_modules/@playwright/test/cli.js test barangay-clustering.spec.ts --workers=1 --timeout=90000
node node_modules/@playwright/test/cli.js test --grep 'selection changes discard|management pages and forms are usable at 390px' --workers=1 --timeout=90000
node node_modules/@playwright/test/cli.js test --workers=1 --timeout=90000

# Backend disposable PostgreSQL runner overrides both database URLs.
$env:GAD_BROWSER='1'
$env:PLAYWRIGHT_CHANNEL='msedge'
node scripts/run-provisional-qualification.mjs

# Repository root
git diff --check
```

| Check | Exact outcome |
| --- | --- |
| Resumed pre-existing browser baseline | **54/54 passed**, 2.7 minutes; no failures. |
| Initial canonical/provisional backend checks | **7/7 passed**. |
| Focused backend cluster/canonical/provisional checks | **10/10 passed** initially and in the final recheck, including an additional two-nonzero-barangay aggregation case. |
| Full backend suite | **285/285 tests passed**, 70 suites, zero failures, cancellations or skips (87.7 seconds). |
| Backend typecheck/build | Passed; final typecheck also passed after qualification-test additions. The existing package build is `tsc`. |
| Frontend unit suite | **19/19 passed**, zero failures, cancellations or skips. |
| Frontend final typecheck/production build | Both passed, exit 0. Existing >500 kB bundle warning remains. |
| First focused intercepted browser run | **14/15 passed**; new test assertion mistake described below. |
| Corrected focused cluster suite | **8/8 passed**, including five axe checks at 320, 390, 768, 1024 and 1440 pixels. |
| First full R2.2 intercepted browser run | **60/62 passed**, 6.4 minutes; rejection timing and unchanged management-dialog failures described below. |
| Focused rejection/management recheck | **2/2 passed**, 20.4 seconds. |
| Final full intercepted browser suite | **62/62 passed**, 3.4 minutes, exit 0, with source files held fixed. |
| Disposable real PostgreSQL 18 qualification | **25/25 named scenarios passed**, exit 0, after replaying existing migrations. Includes HTTP CSV comparisons for all/single/multiple/empty/zero/missing selections; correct selected coverage; two nonzero rows summing to 17 male / 28 female / 45 total; exact source/annual/quarterly/monthly separation; retained inactive records; malformed/duplicate/mixed unauthorized rejection; assigned-barangay and foreign-office restrictions; non-test synthetic exclusion; audit success/failure; and original intake/RLS/outage checks. |
| Real Edge + authenticated API + PostgreSQL | Existing manual/CSV/XLSX intake checks pass. Five cluster modes (all, single, recorded zero, empty, multiple) agree across table, chart presence/tooltip, summary and actual downloaded CSV. All five 320–1440px layouts pass. No API interception or browser runtime errors. |
| Cleanup, visual review and whitespace | PostgreSQL shut down successfully and its scratch directory was removed. The captured 320px mocked and 1440px real dashboard screenshots were visually inspected; layout assertions cover all five widths. `git diff --check` passed. |

The first focused browser run passed 14/15. Its sole failure was a new test-authoring mistake: a whole zero-count row was asserted not to contain “No data,” but its unprovided source reference correctly displayed that text. The numeric cells were already `0`, `0`, `0`. The assertion was narrowed to require those exact three values, preserving the missing-versus-zero requirement. The corrected new browser suite passed 8/8. No production logic or existing assertion was weakened to obtain a pass. Original failure evidence is retained.

The first full R2.2 run passed 60/62. After adding the 403 option-clearing behavior, the new rejection test's instant mock response removed its checkbox before Playwright's `check()` finished verifying the checked state. The snapshot showed the correct rejection message, no options, no counts, and disabled export. This is a test timing failure: the fixture now holds the rejection until the checkbox action completes, and explicitly awaits completion of the older delayed response before verifying that its totals remain hidden. The existing 390px management test also timed out waiting for Cancel after its dialog disappeared. That coincided with editing the frontend test file during the Vite run, consistent with a development-server reload; the precise reload cause was not instrumented. It is classified as unreproduced test/environment instability, not a confirmed application regression. The management implementation and assertions were left unchanged. Both cases passed a focused recheck (2/2), followed by a full run with source files held fixed. The full earlier log and both failure contexts are preserved.

## Commits

| SHA | Completed change |
| --- | --- |
| `3d1e574d56111e5b1fdf1fa53f4aa898fc10a1bb` | `feat(gad): synchronize cluster analytics and exports` — shared validated filter, authorized database predicates, export audit and focused backend tests. |
| `a47c220d8ebc9dc0181a73ee46c30607e510913a` | `feat(gad): add multi-barangay selection` — accessible controls, synchronized canonical presentation/export, stale-response protection and browser tests. |
| `4717e89f641e51991ed589094c3713316359c7a7` | `test(gad): verify grouped statistics` — real PostgreSQL/HTTP/browser qualification, CSV and responsive evidence. |

The documentation commit's self-referential SHA is available with `git log -1 --format=%H -- docs/realignment/R2_2_BARANGAY_CLUSTERING.md` and in the delivery response.

## Remaining blockers and boundaries

No R2.2 implementation or local qualification blockers remain. There are no unresolved confirmed application regressions from these runs. Earlier failed attempts remain documented and are not counted as passes. The production-build bundle-size warning is pre-existing and non-blocking. Raw logs and screenshots remain in ignored local output; selected evidence and SHA-256 log hashes are committed in `r22-evidence.txt`.

This increment does not resolve the existing D01–D13 institutional decisions or authorize real-data pilot acceptance, official source certification, release personas, production configuration or official reporting. Qualification uses synthetic records in a disposable local database. The existing signed synthetic-user harness verifies actual authenticated account/scope reloads; it does not qualify the interactive login form. Unrelated local edits and prior documented registry authorization concerns remain outside R2.2.
