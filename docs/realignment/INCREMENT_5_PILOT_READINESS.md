# Increment 5: pilot readiness and operational qualification

Date: 2026-10-30. Branch: `feat/dashboard-barangay-refinement`. Entry baseline: `a912b4f84287775ee2233d3a0f7c3cf170a43452` plus existing local changes. Authority: [proposal](../requirements/TALIBON_GAD_SDD_PROPOSAL.md), [traceability](REQUIREMENTS_TRACEABILITY.md), [decision register](OPEN_DECISIONS.md).

**Disposition: PARTIAL engineering readiness; BLOCKED for an LGU pilot using institutional data or requiring barangay isolation.** No deployment, production connection, institutional approval, consultation, training completion or legal compliance is claimed. Disposable synthetic fixtures and historical migration seeds are test inputs, not approved LGU data. All D01–D13 remain open.

PASS means only the stated executed check passed. PARTIAL means implemented and tested subsets have gaps. BLOCKED means a required decision/control/input is absent. UNTESTED means this increment has no executed evidence for the stated behavior. A passing characterization of a known gap does not pass the acceptance requirement.

## Six-module audit

| Proposal module / requirements | Status | Implementation and evidence | Remaining pilot gates |
| --- | --- | --- | --- |
| V.1 User Management; U01–U07 | PARTIAL | `UserService`, admin user routes, `UserManagement.tsx`; persisted account creation, duplicate conflict, private response; real browser login/logout; technical-role denial and office scope | D02/D05/D09: six personas, account designations, reset/session rules and capability matrix. U04 BLOCKED: assigned encoder can create/read another barangay in the same office. Provisional-count scoping does not establish registry scoping. |
| V.2 Data Encoding; DTA01–DTA10 | PARTIAL | `BeneficiaryService`, registry form, statistical import; reference round-trip, validation/private FK errors, rollback, import discover/preview/execute and invalid-number atomic rejection | D03/D04/D07/D08: approved source dictionary, nonbinary/unknown concepts, sectors/age definitions, roster/aliases and service-event linkage. Registry program text is not participation. |
| V.3 Program and Service Monitoring; M01–M10 | PARTIAL | `ProgramService`, `GADPlanService`, accomplishments; persisted decimal budgets, nested plan items, exact accomplishment FK, duplicate conflict and workflow/audit tests | D03–D05/D09: unique people versus attendance, service dates/location, approved sector forms and sensitive-service rules. Specialized health/VAWC/education/DRR acceptance UNTESTED. |
| V.4 Dashboard and Analytics; A01–A09, S01 | PARTIAL | `DashboardService`, dashboard/registry pages; actual insert gives +1 registry/+1 female, refresh/reload, recent row, barangay table and fiscal-year program/budget reconciliation | D03/D04/D07/D11: age bands, comparable trends, approved gap formulas, map authority, counting definitions and measured workload/freshness targets. All-year registry membership remains distinct from fiscal-year program activity. |
| V.5 Report Generation; REP01–REP07 | PARTIAL | Report controller, `Reports.tsx`; real GPB workbook contains persisted activity/budget; authenticated PDF signature; generated workbook and authorization regressions | D06/D09 official GPB/GAR and sector/barangay/M&E templates, issuance/version, signatures/rounding/acceptor BLOCKED. PDF content/full-volume and export-specific durable audit UNTESTED here; controller review finds no export audit call. Existing PDF 100 / registry Excel 1,000 limits remain; not complete registry exports. |
| V.6 Security and Privacy; SEC01–SEC06 | PARTIAL | Authentication/revocation, validation, durable write audits, rollback, migration RLS/grant checks and synthetic restore | D02/D05/D10: complete action/scope matrix, sensitive release/suppression, retention and incident rules; deployed credentials/grants/storage/PITR and independent operator restore UNTESTED. Engineering controls do not establish privacy-law compliance. |

## Reconciliation with Increments 1–4

| Prior increment | Evidence retained | Increment 5 interpretation |
| --- | --- | --- |
| [1](DASHBOARD_BARANGAY_INCREMENT.md) | Dashboard/barangay selection, scoped summaries, responsive/accessibility and intercepted browser tests | Presentation and query behavior, not authoritative geographic boundaries or population/participation counts. |
| [2](UI_REFINEMENT_INCREMENT_2.md) | Registry/program/report/user editors, filters, errors and responsive controls | Working exports and four technical roles remain provisional; does not resolve six-persona or template acceptance. |
| [3](UI_REFINEMENT_INCREMENT_3.md) | Pagination recovery, pending/error dialogs, stale selections, export session rejection, strict persistence and workbook regressions | Existing local report/browser fixture edits preserved. Historical statements that live persistence was untested are superseded only for Increment 4/5's explicitly executed paths. |
| [4](INCREMENT_4_PERSISTENCE_QUALIFICATION.md) | Actual PostgreSQL inserts, reference/privacy fixes, two browser forms, dashboard deltas, 21 audit-failure scenarios, migration/restore | Reused and rerun; browser coverage now starts with interactive login and ends with logout/revoked-token rejection. Users/plans/accomplishments remain real API checks, not verified browser creation forms. |

Requirements keep their original acceptance criteria. The Increment 5 evidence overlay in traceability supersedes stale narrow coverage statements; it does not upgrade whole requirements to verified. Existing missing age/participation/trend/sensitive workflows are not filled by generic CRUD or test counts.

## Verification and reproducibility

Execution results and commit identifiers are recorded below after the qualification completes. Full logs remain ignored local files; selected sanitized results and SHA-256 fingerprints are retained in `increment5-evidence/verification.txt`. Migration manifest, drift comparison, catalog and restore fingerprints are generated by the isolated runner in that directory.

Run from repository root in PowerShell with dependencies, PostgreSQL binaries and Microsoft Edge installed:

```powershell
$env:RECOVERY_BROWSER='1'
$env:DEMO_MODE='false'
$env:WP03_EVIDENCE_DIR=Join-Path (Get-Location) 'docs/realignment/increment5-evidence'
# Optional PG_BIN points to the installed PostgreSQL binary directory.
npm --prefix backend run test:qualification

$env:DATABASE_URL='postgresql://synthetic:synthetic@127.0.0.1:1/tagad_no_connection'
$env:DIRECT_URL=$env:DATABASE_URL
$env:DATABASE_PROBE_DISABLED='true'
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run build
$env:PLAYWRIGHT_CHANNEL='msedge'
$env:PLAYWRIGHT_PORT='5183'
$env:CI='1'
Push-Location frontend
node node_modules/@playwright/test/cli.js test --workers=2
Pop-Location
git diff --check
```

The PostgreSQL runner overrides database URLs, creates a new loopback cluster, replays ordered SQL with per-file transactions, verifies reviewed drift and Data API isolation, executes synthetic HTTP scenarios, restores into a second disposable database, compares rows/catalog/security and removes only its owned scratch directory. It does not replay against a configured existing database. The API harness mounts actual routers but does not certify deployed server networking/CORS/TLS. Unit tests are mock/embedded coverage; the 53-test Playwright suite intercepts API responses. Only the separate insertion browser harness uses real API/PostgreSQL responses.

## Required LGU inputs

Proposed stakeholders below must be designated by the LGU; this document appoints nobody. Each answer needs a named authorized approver, version/date/source, confirmation artifact, affected requirement IDs and unresolved exceptions.

| Decision | Required acceptance input / proposed stakeholder |
| --- | --- |
| D01 | MPDC/GFPS: authoritative proposal/version owner, six-module scope, exclusions, S01 priority and change control. Archived source exists; endorsement does not. |
| D02 | MPDC/GFPS/offices/barangays: six-persona action matrix, office/barangay intersection and multiple-assignment rules; named pilot accounts, provisioning/deactivation/reset/export authority. |
| D03 | GFPS/MPDC/source custodians: versioned source/field dictionaries, sex versus gender categories, unknown/refused handling, age reference date/bands, sectors/overlap, indicators/denominators and worked examples. |
| D04 | Service owners: collection grain, episode/attendance/unique-person counting, dates/locations, duplicate/correction handling and authorized linkage. |
| D05 | DPO/service owners: minimum fields, purposes, authorized audience/detail, sensitive-service treatment, suppression including complementary filters, notices, retention/holds/disposal and incident/rights procedures. No thresholds invented. |
| D06 | Report owners: current official GPB/GAR and sector/barangay/M&E/planning templates, issuance/version, accepted examples, period, rounding, signatories, formats and acceptance authority. Existing Excel/PDF is working output only. |
| D07 | Geographic custodian: approved 25-barangay roster/codes/aliases and reference version; geometry/source/date/CRS/license, island handling and permitted audience. Existing seeds are not approval. |
| D08 | Source offices: representative approved files, provenance/method/version, source-to-dictionary mapping, ownership/cadence and review/correction/release process; curated GAD subset only. |
| D09 | Designated workflow/budget authority: delegation, transitions, correction/publication rules and applicable versioned HGDG/budget/GMEF interpretations. Technical ADMIN does not confer institutional authority. |
| D10 | IT/operator/DPO: topology, migration ledger/grants, private object storage, secrets custody, backups/PITR/retention, RPO/RTO, restore owner and incident/access-review process. |
| D11 | Representative users/MPDC: data volume/concurrency, refresh/latency/availability, browsers/devices, connectivity and accessibility/usability targets. |
| D12 | MPDC/GFPS: named pilot users/reviewers, approved scenarios, acceptance authority, training/proficiency/support owners, quality cadence and outcome baseline. |
| D13 | Budget/procurement authority: costed scope against proposal PHP 300,000, recurring hosting/storage/backup/support funding and maintenance/change owner. |

## Pilot acceptance checklist

Every unchecked item is a release gate, not implied authorization. Record reviewer, date, artifact and disposition per item; use [AC01–AC14](wp01/ACCEPTANCE_SCENARIOS.md) for detailed scenarios.

- [ ] D01–D13 decision artifacts reviewed; unresolved items explicitly exclude affected data/workflows from any authorized pilot.
- [ ] Named pilot cohort and persona/office/barangay assignments approved; positive and negative reads/writes/search/import/export tested for each assignment. Resolve U04 before any barangay-isolated pilot.
- [ ] Approved dictionary, roster and source files versioned; missing/unknown categories retained; imports previewed and reconciled without invented values.
- [ ] Login, create, retrieve, edit, archive, refresh, report and logout walkthroughs completed by representative users; users/plans/accomplishments and import/report browser journeys still require full real integration coverage.
- [ ] Registry, dashboard, source totals and working exports reconcile by the same scope/grain/period; targets versus actuals and attendance versus people explicitly distinguished.
- [ ] Official templates accepted by report owners; document contents, complete required volume, permissions and durable export audit verified.
- [ ] DPO accepts collection/release/retention controls and sensitive negative-access/disclosure scenarios; privacy orientation recorded.
- [ ] Operator verifies target configuration, least-privilege database/storage grants, migration ledger and protected restore including attachment bytes and authentication/security state; RPO/RTO measured against approved targets.
- [ ] Agreed load/device/accessibility/connectivity tests pass; support/escalation and rollback/incident exercise completed.
- [ ] Named acceptance authority records evidence, defects/exceptions, training proficiency and explicit pilot go/no-go. No engineering test substitutes for this decision.

## Operator runbook (reviewable preparation; no deployment performed)

1. **Preflight:** record commit, dependency lock versions, runtime/database versions and intended environment owner. Obtain D10 topology and sanitized migration ledger/grant inventory. Keep credentials and raw personal data out of tickets/logs. Confirm the target is an authorized isolated environment before any reconciliation. Preserve a protected backup before approved target changes.
2. **Configuration review:** backend owns `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` and optional private storage credentials. Frontend receives only its public API URL. Production entrypoint is `npm --prefix backend start`, which sets production mode. Require distinct strong secrets under operator policy, `DEMO_MODE=false`, explicit CORS origins and a reviewed `TRUST_PROXY` topology. Check login throttling, storage bucket access and sanitized monitoring. Do not copy development credentials or seed accounts into a pilot.
3. **Schema qualification:** use the disposable command above first; inspect migration manifest and exact reviewed SQL/Prisma drift. SQL history is `backend/supabase/migrations`. Follow [migration replay](wp03/MIGRATION_REPLAY.md); never apply diagnostic drift SQL, `prisma db push`, reset, or a blind full replay to an existing target. Unexpected ledger/hash/grant differences stop qualification for operator reconciliation.
4. **Opening checks:** in an authorized environment verify health/database reachability, real login, designated account scope, reference roster availability and a permitted test record round-trip. Reconcile registry/dashboard/report counts and creation audit. Remove or archive only designated test fixtures under the agreed procedure. Never label reference absence as permission to invent a barangay/office.
5. **Routine intake/reporting:** identify source owner/version and period, preview imports, correct rejected rows with the owner, confirm and reconcile persisted totals; retain audit/import identifiers. Export only permitted scope, review content/limits and label working outputs pending official acceptance. Apply approved review cadence; do not infer a schedule here.
6. **Failure handling:** 401 requires reauthentication/session review; 403 requires scope/designation review, not elevated-role workaround; 409 requires duplicate/stale-record reconciliation; 422 requires correcting the stated field/reference; 503 requires operator database/revocation-store investigation. For unexpected 500, capture sanitized request/time/code and verify rollback before retry. Audit-write failure must reject the mutation. Never disable revocation, audit, validation or RLS to recover a save.
7. **Backup/restore rehearsal:** follow [backup/restore procedure](wp03/BACKUP_RESTORE_PROCEDURE.md). Restore to a new isolated destination, verify table fingerprints, relationships, catalog/grants/RLS, revocations and approved sample reads. Separately restore private attachment bytes and verify checksums, platform auth, global roles, secrets/config and required PITR window. The local same-cluster logical restore does not cover those assets. Record actual recovery time/data loss against D10; an untested or failed restore blocks pilot opening.
8. **Incident/closeout:** stop affected intake or release, preserve evidence under approved retention/access rules, notify designated support/DPO through the approved process, and record scope, recovery and requalification. Restore/cutover or redeployment needs its own authorization. Review pilot findings and training/outcome evidence with the named acceptance authority before expansion.

## Preservation and limitations

Entry work in `WORKSPACE.md`, backend operational docs/package/scripts, `docs/audits/`, `backend/docs/audits/`, Increment 3 documentation, traceability and the browser fixture remains owned by the prior work. Increment 5 commits stage only its own harness/evidence/documentation changes; the traceability update is staged separately from its pre-existing Increment 3 paragraph. No application behavior or policy-dependent permission changes were made. Known export limits and unimplemented institutional requirements are documented rather than silently expanded.
