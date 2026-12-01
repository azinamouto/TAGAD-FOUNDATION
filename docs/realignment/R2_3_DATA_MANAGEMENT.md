# R2.3 — Data management and correction workflow

Date: 2026-12-01 (Asia/Shanghai). Branch: `feat/dashboard-barangay-refinement`.

Policy-independent implementation is complete: scoped read-only record management, persisted import history and improved duplicate feedback. Corrections remain disabled. No schema changes, migrations, production writes, push, merge or deployment were performed.

The user subsequently instructed: “DONT BOTHER IN TESTS. ILL DO IT MANUALLY, JUST IMPLEMENT THE TASKS. AND TELL ME WHAT TO DO NEXT”. Further test authoring and execution stopped. The already-running isolated database check completed normally and cleaned up. The limited results below are not a full regression or browser qualification claim.

## Baseline and pre-flight

Starting HEAD: `056e79d49e428fae5a6fb77dd930df198a882c37`. The four requested R2.2 commits are the immediate history: `3d1e574`, `a47c220`, `4717e89`, `056e79d`. No branch switch or destructive Git operations were needed.

Read `WORKSPACE.md`, `AGENT/agent.md`, `AGENT/skills.md`, the R2 scope audit, R2 implementation plan, R2.2 qualification report and `OPEN_DECISIONS.md`. No applicable `AGENTS.md` was found. Examination was limited to the provisional GAD service/routes/models, audit service, intake parser, canonical UI, routing and existing qualification harness.

Pre-existing tracked changes preserved and excluded from these commits:

- `WORKSPACE.md`
- `backend/docs/audit-integrity.md`
- `backend/docs/manual-deployment.md`
- `backend/package.json`
- `backend/scripts/qualify-insertion-recovery.ts`
- `docs/realignment/REQUIREMENTS_TRACEABILITY.md`
- `frontend/scripts/qualify-insertion-browser.mjs`
- `frontend/tests/browser/integration-hardening.spec.ts`

Pre-existing untracked paths preserved: `backend/docs/audits/`, `backend/scripts/check-database.ts`, `backend/scripts/migration-guidance.mjs`, `docs/audits/`, `docs/realignment/INCREMENT_5_PILOT_READINESS.md`, `docs/realignment/UI_REFINEMENT_INCREMENT_3.md`, `docs/realignment/increment5-evidence/`.

## Capability audit

These classifications describe the baseline, before R2.3.

| Capability | Classification | Evidence and R2.3 disposition |
| --- | --- | --- |
| Record identification and source ownership | IMPLEMENTED | Entry UUID, series/office composite relation, creator, source reference and timestamps; ownership does not follow later creator reassignment. New UI exposes these records. |
| Import batch provenance | IMPLEMENTED | Existing `batchId` and nullable `sourceFileName`; commit generates a batch UUID for manual and file intake. File type is inferred from the stored filename, not an independent verified origin field. |
| Duplicate detection | IMPLEMENTED | Unique `(seriesId, barangayId, period)`, preview and transactional revalidation. R2.3 distinguishes duplicate versus conflicting counts/references and points to Record management. |
| Historical record versions | MISSING | Creation audit contains initial values, but no revision model or supported correction chain exists. No versions or legacy batches were invented. |
| Atomic corrections | POLICY-BLOCKED | Existing serializable intake transactions and mandatory audit provide reusable infrastructure, not an authorized correction workflow. |
| Audit logging | IMPLEMENTED | `PROVISIONAL_GAD_ENTRY_CREATED` written in the same transaction as each entry; audit failures roll back intake. New read exposes only available creation audit ID, actor ID and timestamp. |
| Correction authorization | POLICY-BLOCKED | Active office, role and assigned-barangay checks exist for intake/read, but D02/D08/D09 do not designate correction authority or approvals. |
| Import history retrieval | MISSING | Provenance persisted but no dedicated retrieval. Now implemented as a scoped projection of committed file-backed entries. |
| Dashboard cache/query invalidation | IMPLEMENTED | R2.1/R2.2 no-store reads, save event, focus refresh and keyed/cancelled requests. Retained; new management view also refreshes on save/focus. No correction invalidation can be exercised while mutations are disabled. |

## Implemented behavior

Open `/barangay-statistics/records`, or click **Record management** from the dashboard/intake statistics panel. It is inside the existing authenticated layout and session-expiry path handling. The emerald/neutral workspace uses labelled native filters, readable tables with headers/captions, keyboard-focusable horizontal table scrolling, expandable provenance and live loading/result/error messages.

Records show barangay, exact reporting period, male/female counts, source reference, recorded filename/origin, creation time, record/batch/creator identifiers, stored update timestamp and creation audit metadata when available. Missing audit evidence is explicitly labelled. Numeric zero remains zero; missing records produce an empty-state message, not synthetic rows. Creation evidence is not presented as a correction version history.

Choose one source series. Period can be blank to list individual records across periods or an exact annual/quarterly/monthly value. Barangay options include authorized active references and retained historical identities. Origin filters are CSV filename, XLSX filename, other filename, or manual/no filename recorded. The latter is deliberately qualified: a null legacy filename alone does not establish manual entry.

Import history shows actual persisted file-backed batches, their UUIDs, recorded filenames/creator IDs, matching record counts, first/last matching creation times, and `Persisted` status. Pagination applies to batches; **View batch records** opens records under the same filters plus that batch ID. Counts/timestamps describe only the current authorized and filtered subset of a batch. Failed, cancelled and preview-only attempts were never persisted and are explicitly unavailable. Manual/no-file records remain visible in Records, not as fabricated imports.

UI reads are keyed by actor, source, period, barangay, origin, batch, view, page and refresh generation. Changing them immediately hides old results; aborted responses cannot restore previous rows. Errors replace rows with retry controls. Filters reset pagination and batch drilldown. No correction buttons or mutation endpoints were introduced.

## API, authorization and persistence

New endpoints:

- `GET /api/provisional-gad/records`
- `GET /api/provisional-gad/imports`

Both require `seriesId`; optional `period`, `barangayId`, `origin`, `batchId`, `page`, `limit`. Allowed origins: `manual`, `csv`, `xlsx`, `other`. Default page is 1, default limit 20, maximum limit 100. Page must be a positive decimal integer at most 100000. Unknown keys, repeated/object parameters, malformed identifiers, invalid exact periods and invalid pagination are rejected with 422. Foreign source or unavailable barangay filters are rejected with 403. Unknown/foreign batch IDs yield no matching records and disclose no batch information.

Each service read uses a repeatable-read transaction, reloads the active account and active owning office, and checks the source's persisted office ownership. Entry queries retain the existing office/assigned-barangay/source/non-test synthetic exclusion predicates. Filtering intersects that scope. Historical options, counts, batch grouping and provenance all use scoped queries. No ADMIN/SUPER_ADMIN office bypass was added. Creation-audit lookup is restricted to IDs on the already-authorized record page, and returns no raw JSON snapshot, IP address, user agent, email or actor profile.

Record pagination uses creation time descending plus ID ascending; import pagination uses latest matching creation time descending plus batch ID ascending. Within one response, rows/counts share the transaction snapshot. Separate pages are fresh reads, so newly committed intake can shift offsets between page requests. Batch totals currently enumerate scoped grouped IDs; large-volume performance has not been qualified. No new index or persistence was justified for this reduced increment.

The existing uniqueness constraint and insert-only commit path are unchanged. Duplicate queries now use the same entry scope as reads. Identical persisted values and conflicting counts/source references have distinct messages with record identity and next steps. Duplicate coordinates inside one input are rejected, with reconciliation guidance for conflicting values. Incomplete CSV rows identify their source row; existing CSV/XLSX validation continues to reject blank counts, invalid periods, formulas and unsupported files. No import can silently replace an existing record.

## Disabled correction contract and required decisions

This is a design contract only; no executable correction route, feature flag, migration or inferred role permission exists. The earlier R2 plan's proposed role defaults and superseded-entry design are not institutional approvals and have not been implemented.

Once authorized, a correction request should identify `entryId`, an expected immutable revision/version, proposed male/female counts, a required nonblank reason, supporting source evidence and an idempotency key. Actor and time must come from the authenticated server/database, never request-supplied authority fields. Source/office/barangay/period changes need a separately approved reclassification procedure, not unrestricted payload fields.

The future implementation must:

1. Reload current actor, scope, explicit correction capability and any required approval inside the transaction. Generic ADMIN/ENCODER labels are insufficient authority.
2. Validate counts without collapsing missing values into zero; require reason/evidence and record an approved decision reference where applicable.
3. Preserve an immutable original snapshot and append-only revisions containing before/after counts, reason, actor, time, source evidence and affected record identity. Preserve original intake provenance and historical audits.
4. Atomically check the expected revision and update the current projection with its new revision/audit. Concurrent or stale requests return 409 with no partial change; audit failure rolls everything back. Idempotent retries must not create duplicate revisions.
5. Retain uniqueness of the current source/period/barangay coordinate. Design and qualify reversible migration/rollback before enabling any endpoint; never roll back by deleting correction evidence.
6. After successful authorized application, refresh records, exact-source/exact-period statistics, available periods, selected clusters and exports using the existing shared read path/save notification. Failed or pending approvals must not alter dashboard counts.

Required institutional artifacts: D02 named capability and office/barangay scope matrix; D08 source ownership, correction responsibility, acceptable evidence and intake/release rules; D09 approval/delegation and post-approval correction transitions. D04 must settle counting/reconciliation semantics; D05 must settle history visibility, retention and holds; D10 must supply operational migration/backup authority. All D01–D13 remain open. This delivery resolves none by inference.

## Verification actually performed

Before the user's instruction to stop tests:

| Check | Result |
| --- | --- |
| Focused backend suite | **16/16 passed**, zero failures/skips/cancellations, 5757.6819 ms. Uses mocked database objects/unreachable synthetic URL, not PostgreSQL. |
| Backend typecheck | Passed, exit 0; run twice during implementation. The later qualification helper was executed through tsx, not subsequently typechecked. |
| Frontend typecheck | Passed, exit 0. Later changes were a title-map entry and explanatory text; no further typecheck was run after the stop instruction. |
| Already-running isolated PostgreSQL 18 qualification | **30/30 named scenarios passed**, exit 0. Real SQL migration replay, Prisma and authenticated HTTP; six new R2.3 scenarios cover pagination, provenance, scope, retained history, unchanged originals and disabled correction verbs. Temporary server shut down and scratch directory removed. `GAD_BROWSER=0`; no browser was launched. |
| Full regressions, frontend unit suite, browser/visual/accessibility tests, production builds | **Not run for R2.3**, per the user's revised instruction. No full-suite success is claimed. |

Commands already executed, working directory `backend` unless stated:

```powershell
$env:DATABASE_URL='postgresql://postgres@127.0.0.1:1/synthetic_unreachable'
$env:DIRECT_URL=$env:DATABASE_URL
$env:DATABASE_PROBE_DISABLED='true'
node --import tsx --test tests/gadManagement.test.ts tests/provisionalGad.test.ts tests/canonicalGad.test.ts tests/barangayClustering.test.ts
npm run typecheck
# frontend working directory
npm run typecheck
# backend working directory; runner overrides URLs with disposable loopback PostgreSQL
$env:GAD_BROWSER='0'
node scripts/run-provisional-qualification.mjs
```

Raw local logs: `r23-backend-focused.log`, `r23-postgres-focused.log` (ignored by Git). Existing R2.1/R2.2 database scenarios ran as part of the 30-scenario qualification, including intake transactions, audit rollback, concurrent submissions, zero/missing distinction, source/period isolation and grouped statistics/export consistency. Correction transaction/recalculation tests are inapplicable because corrections remain disabled.

## Manual handoff — what to do next

Use a development environment and synthetic fixtures within an authorized office/roster scope. This handoff does not authorize production test data or migrations.

1. Start the existing backend and frontend in separate PowerShell terminals: `npm --prefix backend run dev` and `npm --prefix frontend run dev`. Use the frontend URL printed by Vite and existing development configuration.
2. Sign in, open Dashboard or Provisional Barangay Counts, click **Record management**, and select a source series. Check source references, counts, record IDs and expanded creation evidence.
3. Try annual, quarterly and monthly periods separately, barangay and origin filters, empty results, and pagination with more than 20 records. Confirm zero counts display as `0`. Check phone-width layout and keyboard navigation.
4. Save a new synthetic manual entry, CSV and XLSX through the existing preview/confirm flow. Refresh management; file imports should appear in Import history with their actual filenames and batch IDs. Use **View batch records**. A preview without saving should not appear in history.
5. Retry an existing coordinate with identical values, then with changed counts/source reference. Check actionable duplicate/conflict errors, no save confirmation, and unchanged originals/dashboard counts.
6. Repeat reads with a viewer, another-office account and an assigned-barangay account. Confirm foreign records and batch totals do not appear. Check failed-read retry and switch filters quickly to look for stale results.
7. Confirm there is no correction editor. Obtain the D02/D08/D09 artifacts above before requesting a correction implementation increment. Supply screenshots or reproduction steps for any manual UI issues.

Recommended next increment: address manual-review findings and secure the correction authority/approval matrix, then implement immutable revision storage and atomic authorized corrections against that approved contract. Do not introduce cross-source totals or broader CBMS work.

## Files and commits

| Commit | Changes |
| --- | --- |
| `718122502111f8211596134829d1d7215b525178` | `backend/server/lib/gadManagement.ts`, `backend/server/services/ProvisionalGadService.ts`, `backend/server/routes/provisionalGad.ts`, `backend/tests/gadManagement.test.ts`, `backend/scripts/qualify-gad-management.ts`, `backend/scripts/qualify-provisional-gad.ts`. |
| `99731a63b86b14d68f3cd06fb622406eeb308c54` | `frontend/src/pages/GadRecordManagement.tsx`, `frontend/src/pages/BarangayStatistics.tsx`, `frontend/src/app/router/AppRouter.tsx`, `frontend/src/components/layout/TopBar.tsx`. |

This report's documentation commit is identified by `git log -1 --format=%H -- docs/realignment/R2_3_DATA_MANAGEMENT.md` and the delivery response.
