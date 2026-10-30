# Increment 4 — Persistence qualification

Date: 2026-10-30 (Asia/Shanghai). Branch: `feat/dashboard-barangay-refinement`.

## Result and scope

Authenticated creation and subsequent PostgreSQL readback are qualified locally for beneficiaries, programs, legacy GAD items, canonical nested GAD plans, canonical accomplishments and users. Headless Edge also created a program and a beneficiary through the actual frontend, HTTP API, authentication/authorization middleware, validation, services, Prisma and PostgreSQL. No API responses were intercepted in this qualification.

This establishes persistence in a freshly initialized, isolated local PostgreSQL 18 cluster. It does **not** establish that a deployed environment or the originally reported environment is repaired: no failing user request, deployed logs, migration ledger or approved production reference inventory was supplied or accessed. Existing environments were not reset or migrated. All inserted test fixtures were explicitly synthetic and confined to the disposable cluster; none represent approved LGU records.

Increment 1–3 behavior and pre-existing local edits were retained. Task-related recovery edits already present at session entry were reviewed, exercised and incorporated into the correction commits below. Unrelated operational documentation, audit artifacts, Increment 3 documentation/traceability and its browser-fixture edit remain in the working tree. No push, merge, deployment or production access occurred.

## Root causes and evidence

| Finding | Trace / observed result | Correction and qualification |
| --- | --- | --- |
| Geographic names removed by public privacy filtering | `DataEncoding.fetchReferences` requests `/api/public/barangays`; `BarangayService` reads real rows, but public `sanitizePII` strips the generic `name` key. The browser could not select the existing synthetic barangay and timed out. This was a real contract defect despite successful mocked browser tests. | Return an explicit allowlisted `{id, code, barangayName}` reference DTO. Registry, public demographics API adapter and ingestion fallback consume the geographic label. The general PII filter remains intact. A route regression injects private fields and proves they are excluded; live PostgreSQL HTTP and browser selection pass. |
| Unknown beneficiary office silently loses ownership | A valid administrator POST with an existing barangay and `office: NONEXISTENT-SYNTHETIC` returned **201**, contrary to the new regression's expected 422. Name lookup failed and the nullable office FK allowed an unowned row. | Reject a supplied unresolved office before the transaction. The identical regression now returns **422** and proves row count unchanged. This does not make an omitted optional office mandatory or alter encoder assignment rules. |
| Arbitrary fallback reference assignment | Pre-existing recovery edits removed `findFirst()` fallback assignment for unresolved barangay/office names in beneficiary/program/GAD creation. Source review confirmed that earlier behavior could choose an unrelated reference rather than resolve the submitted value. | Preserve those repairs. Real HTTP checks reject unknown barangay/program office names with 422. A nonexistent barangay UUID reaches the PostgreSQL FK constraint and is returned as a private actionable 422. Missing approved references must be supplied by their custodian, not invented to make a save succeed. |
| Canonical and legacy payload mismatch | Pre-existing recovery edits separate canonical plan creation from the flat legacy item path, and read canonical `gadPlanItemId` in accomplishment creation. Earlier source ignored canonical nested data/links. These original versions were reviewed, not rerun against a reconstructed baseline. | Canonical nested plan/items and budgets persist transactionally; duplicate office/year creation returns 409. Accomplishment retains the exact item FK. Legacy item creation still passes. Audit-trigger failure rolls back both plan and nested items. |
| Legacy program validation and opaque storage errors | Legacy create previously omitted body validation; malformed numeric text could reach parsing/storage. Generic storage failures obscured unique/FK failures. These recovery changes were present at entry. | Translate `year`/`budget` aliases before shared schema validation. Malformed `targetMale` returns 422. Prisma unique/FK/not-found/connectivity classifications produce 409/422/404/503 without SQL or constraint names; unknown errors remain private. Real decimal values 123.45 and 321.45 persist exactly. |
| Missing revocation migration blocks authenticated writes | Controlled experiment renames `tagad_revoked_tokens` **only inside the disposable database**. Authentication returns **503 / REVOCATION_STORE_UNAVAILABLE**, logs the sanitized `REVOCATION_DB_READ_FAILED` event, and does not insert a program. | Restore the table and authenticated reads recover. Fail-closed authentication was preserved, not bypassed. This is a demonstrated failure mode, **not a claim that the deployed database is missing this migration**. |

Full local SQL migration replay succeeds; migration hashes are emitted by the runner. SQL/Prisma diagnostic drift exactly matches the reviewed WP03 baseline. PostgreSQL constraints, audit transactions and RLS were retained; no new migration was necessary. The repository's SQL history is `backend/supabase/migrations`, not a Prisma migration history. Existing-environment reconciliation remains an operator task under [WP03 migration replay](wp03/MIGRATION_REPLAY.md).

## Authenticated persistence evidence

`backend/scripts/qualify-insertion-recovery.ts` mounts the application routers in a loopback Express harness. API checks sign tokens for actual disposable database users; middleware reloads those users and enforces authorization. Browser checks use the real `/api/auth/login` response for an account created through `/api/admin/users`; that access token is installed in browser storage. The browser does not mock login, save or read responses. This does not test the interactive login form or the deployed server's networking configuration.

The recovery harness has **16 named checks, all passed** (one check contains the two browser workflows):

- Public geographic roster shape survives PII filtering.
- Beneficiary POST 201, authenticated detail read, exact database references and one creation audit.
- Program POST 201, detail read and decimal integrity.
- Legacy GAD item POST 201 and database readback.
- Canonical accomplishment POST 201, exact plan-item relation and list readback.
- Canonical nested GAD plan POST 201, budgets/items/detail readback and duplicate 409.
- User POST 201, detail readback, duplicate 409 and no password hash in response.
- Unknown barangay, unknown program office and unknown beneficiary office: three rejection checks.
- Invalid FK produces private 422; malformed program numeric input produces 422: two checks.
- Anonymous 401, viewer 403 and foreign-office encoder 403.
- Forced audit failure returns 500 and rolls back beneficiary, parent plan and nested items.
- Real Edge forms save, refresh and reload a program and beneficiary; database references, fiscal year, decimal budget and one creation audit per record are checked afterward.
- Missing revocation table blocks creation with 503; restoration recovers access.

The browser also verifies registry search, an exact +1 total/+1 female dashboard count delta after beneficiary insertion, the recent-entry table, selected barangay totals, and program year filtering. The inserted current-year program appears as one program with 321.45 allocated budget; the preceding year shows zero programs while the all-years registry count stays unchanged. Switching back restores one program. No assertion treats registry membership or its program text label as verified service participation.

## Executed verification

| Check | Actual result | Evidence category |
| --- | --- | --- |
| Backend `npm test` | **280/280**, 70 suites, zero failures/skips; automatic `posttest` build passed | Unit/in-process mock coverage plus existing embedded PGlite checks; not external PostgreSQL acceptance |
| Backend `npm run typecheck` | Passed | TypeScript |
| Frontend `npm test` | **19/19**, zero failures/skips | Unit tests |
| Frontend `npm run typecheck`, `npm run build` | Passed; existing >500 kB chunk warning remains | TypeScript / production build |
| Full Playwright, Edge, two workers | **53/53**, 3.6 minutes | Synthetic intercepted API regressions; distinct from real database workflows |
| Isolated PostgreSQL qualification with `RECOVERY_BROWSER=1` | **16/16 recovery checks**, including two real browser creation forms | Actual HTTP/authentication/Prisma/PostgreSQL |
| Broader PostgreSQL runner | Passed: CBMS reconciliation, **8/8** Issue 16 scenarios, matrix/import layout, feedback, GAD workflow, search, revocation and preservation | Real PostgreSQL integration; not counted as unit tests or added to the 16 |
| Audit failure qualification | **21** failure cases preserve all public tables; successful changes retain audits | Real PostgreSQL transaction rollback |
| Migration/security/restore | Replay and reviewed drift pass; RLS enabled and anon/authenticated have no canonical table DML privileges; **38** public/auth tables match after local synthetic backup/restore by row fingerprints and catalog/security definitions | Disposable PostgreSQL only; does not certify deployed backup/PITR |
| `git diff --check` | Passed | Whitespace check |

Early runs are retained in ignored local logs rather than hidden: the original recovery harness passed 14/14; extension exposed the unknown-office defect (`201 !== 422`) and missing public geographic label. After the ownership fix the geographic browser failure remained; after the roster fix all 16 passed. The final run adds the year-filter assertion and also passes. The failures above were not resolved by weakening assertions or privacy controls.

Reproduce on a host with PostgreSQL binaries, dependencies and Edge installed:

```powershell
cd backend
$env:RECOVERY_BROWSER='1'
# Optional PG_BIN overrides the PostgreSQL binary directory.
npm run test:qualification
```

The runner overrides database URLs with a new loopback cluster, replays SQL there, and cleans up only its own temporary directory. It never uses an existing database for this qualification. General backend tests were run with `DATABASE_URL` and `DIRECT_URL` overridden to an unreachable synthetic loopback URL and `DATABASE_PROBE_DISABLED=true`.

```powershell
cd frontend
$env:PLAYWRIGHT_CHANNEL='msedge'
$env:PLAYWRIGHT_PORT='5183'
node node_modules/@playwright/test/cli.js test --workers=2
```

Sanitized selected output and log fingerprints are recorded in [Increment 4 evidence](increment4-evidence.txt). Full ignored local logs: `backend/qualification-increment4-{before,final,verified,complete}.log`, `backend/increment4-unit-final.log`, `frontend/increment4-{unit-final,build-final,browser}.log`.

## Remaining blockers and limits

- **D01–D13 remain open** in [the decision register](OPEN_DECISIONS.md). These tests do not approve scope, personas, statistical definitions, service linkage, sensitive-data release, official reports, geography, source stewardship, workflow delegation, operations, performance targets, pilot/training or funding.
- Missing or unapproved office/barangay records are reference-data blockers (especially D02/D07/D08), not justification for arbitrary fallback assignments or fabricated records. No approved roster or alias mapping was invented.
- Original deployed HTTP failures and migration state remain unqualified without an authorized environment and sanitized operator evidence. Local PostgreSQL uses a disposable server-role connection; Data API isolation is checked separately. This does not qualify production connection roles, grants, networking, CORS, load or availability.
- Real browser creation covers programs and beneficiaries. GAD plans, accomplishments and users have real API/database creation coverage here, but their frontend creation forms are not independently qualified against PostgreSQL by this increment. The broader browser suite uses mocks.
- The full persona/action matrix, sensitive-service policies, official templates, production data volumes and operator backup restoration remain outside this evidence. Public consumers outside this repository need to adopt `barangayName`; all discovered in-repository consumers were updated.
- Dashboard refresh/reload and selected filters are qualified, not push-based live updates or an approved freshness SLA. Bundle size warning remains. No production release-readiness claim is made.

## Exact commits

Baseline at entry: `d93e9c49cb38828f46dcc3b79ad9db84e378858a` plus existing local edits.

| Commit | Verified change |
| --- | --- |
| `4a5f5471d4ecdf9d53c02e390ace46aee4286967` | Reject unresolved references; validate legacy program inserts; private database error mapping |
| `61c26def2479475648ef1ac52a0192c93ab31050` | Retain canonical plan items and accomplishment relationships |
| `b50f303df729a2d8487d880785a68ea14b8a5f1e` | Preserve geographic roster labels without weakening PII filtering |
| `84aa25dda73454eba341b02ed0d107d62fc7a4cd` | PostgreSQL authenticated insertion and real-browser/dashboard qualification harness |

These are the implementation/test commits exercised by the final verification. The subsequent documentation commit contains this report and its evidence; its SHA is available in Git history (a commit cannot embed its own hash). Pre-existing unrelated uncommitted edits are not attributed to these commits.
