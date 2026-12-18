# GAD-SDD hardening and qualification

## Scope on 14 December 2026

The working branch was current at `72373c6`. The branch-specific fast-forward pull succeeded. The unrestricted fetch had a collision on the remote UI tracking ref. Deployment files were brought over from `origin/main` at `4a09081` without replacing the branch's workspace pages. The repository keeps SQL history in `backend/supabase/migrations`.

The configured development database had 25 directory entries, one active administrator, and no registry records, source series, verified roster references, count entries, statistical datasets or observations at inspection. No account, roster approval, source or statistic was inserted there. The CSV table register in the repository describes tables and contains no approved statistical observations.

## Running the existing system

Install dependencies from the root with `npm ci --include=dev` and install frontend development dependencies with `npm --prefix frontend ci --include=dev`. Set the database URLs and distinct JWT secrets in the backend environment. Use `npm run dev` from the root and open `http://127.0.0.1:3000/login`. For local testing of the built SPA, build first and set HOST to 127.0.0.1 and CORS_ORIGINS to the exact local origin before running `npm start`. The production API root defaults to `/api`. Set VITE_API_BASE_URL in the build environment for a separate API host. Keep database and service credentials out of frontend environment files.

| Workspace action | API and behavior |
| --- | --- |
| Dashboard, beneficiary graphs | `GET /api/admin/dashboard/barangays?age=under18` or `age=all`. Counts active registry rows in the signed-in office, restricted to the assigned barangay when present. Under 18 uses stored age 0–17. The endpoint returns no individual details. |
| Beneficiary Registry | `/api/beneficiaries` and `/api/admin/beneficiaries`. Encoder reads, exports and mutations use the assigned office and barangay intersection. Registry records do not establish participation or population coverage. |
| Data Encoding | Use a real source document. Administrator roster setup requires evidence. Review unmatched directory names before approval. `/api/provisional-gad/context`, `/roster`, `/series`, `/preview` and `/commit` serve the form. A confirmed preview belongs to its user and source and expires after 15 minutes. |
| Barangay Statistics, Record Management and Reports | `/api/provisional-gad/periods`, `/statistics`, `/records`, `/imports` and `/export`. Results use one exact source and period. A missing count remains unavailable. A recorded zero remains zero. The series contains no age breakdown. |
| Datasets and Table Builder | Administrators can manage metadata through `/api/admin/datasets` and `/api/admin/table-builder`. Publication requires SUPER_ADMIN. Table definitions, indicators and dimensions are independent of source-series counts. |
| User Administration | `/api/users` shares the validated admin routes. Office codes resolve against active offices. ADMIN cannot create or change SUPER_ADMIN accounts. Users cannot deactivate themselves or change their own role. |

## Evidence and reproducibility

- `npm --prefix backend run db:check` reproduced the 17 findings. The [isolation repair](../backend/supabase/migrations/20261214000001_reconcile_data_api.sql) was applied in one transaction to the development target. All 23 application tables passed the subsequent RLS, deny-policy, table and column grant checks.
- `npm run build` and `node --import tsx scripts/verify-vercel-api.ts` exercise the SPA build, Prisma generation, bundled Node handler, routing, unavailable database behavior and JSON responses.
- Run `npm --prefix backend run test:qualification` after building the SPA, with RECOVERY_BROWSER=1, RECOVERY_STATIC=1, DEMO_MODE=false, and PG_BIN set to the PostgreSQL binary directory if necessary. This creates an isolated loopback cluster. Edge uses the compiled SPA and actual HTTP requests. The run covered 18 recovery scenarios, 21 audit rollback cases, revocation across processes, schema drift and restore verification across 38 tables.
- `node backend/scripts/run-provisional-qualification.mjs` exercises 30 isolated PostgreSQL scenarios, including upload validation, exact selection, CSV, conflicts and assigned scope. All qualification records are disposable.
- Run backend unit tests with an isolated database URL, DATABASE_PROBE_DISABLED=true and DEMO_MODE=false. Run `npm --prefix frontend test` and `npm --prefix frontend run typecheck`. The separate Playwright suite uses intercepted responses for UI regressions. Run `npm --prefix frontend run test:browser -- --workers=2` with PLAYWRIGHT_CHANNEL=msedge and RECOVERY_STATIC=1 after a build.

## Checks on 14 December 2026

The backend suite passed 298 tests. A separate plan-detail regression passed for both plan and item lookups. The frontend suite passed 20 tests. All 75 browser regression scenarios passed across the main run and the ten accessibility reruns. The bundled API smoke check passed, including expected JSON errors when storage was deliberately disabled.

A production-mode server running on loopback with the configured development database returned HTTP 200 for readiness and eight public data routes. Unauthenticated requests to the registry graph, datasets, table builder and provisional context returned HTTP 401. An anonymous Edge session redirected to sign-in from a protected deep link and loaded the 25 directory entries. All authenticated browser writes used disposable PostgreSQL. No credentials for an existing LGU user were used.

## Release checks still required

1. Confirm target, backup and migration ledger before changing any additional database. Do not replay historical seeds on the populated development target. Reconcile the direct development repair in the operator ledger. Verify the hosted Data API settings and database role, then rerun the read-only check for each target.
2. Configure the hosting environment using [Vercel deployment](VERCEL_DEPLOYMENT.md) or the backend Render blueprint. Verify HTTPS origins, ingress proxy settings, storage access, monitoring and backup recovery on the actual host. No public deployment or production sign-in was performed.
3. Reconcile directory names Tanghaligi and Tilmobo with the roster entries Tanghaligue and Sag through the geographic custodian. No crosswalk is assumed. The setup operation can create missing directory entries while retaining unmatched records. Review approval evidence and any additional rows before relying on a municipal total.
4. Keep statistical ingestion paused until authentic approved PSA or LGU CBMS files and their field definitions arrive. Registry graphs count records, not unique residents. No source-series counts have been inferred from registry records. Existing legacy registry report limits are 100 rows for PDF and 1,000 for Excel. Verify release rules, scope and official report templates separately.

