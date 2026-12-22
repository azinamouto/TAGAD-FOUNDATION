# Talibon GAD-SDD backend

The [current mission](../../docs/overview.md) governs this contract. The API is assembled in [app.ts](../app.ts) for local and serverless use. Paths below include the API prefix. The existing UI uses the short GAD routes and the authenticated provisional counts API.

## What to set up

1. Run `npm --prefix backend run db:check` for connectivity, schema presence and Data API isolation. Then run `npm --prefix backend run db:check:gad` for a read-only inventory. The second command returns a nonzero exit code for incomplete municipal intake setup. It does not validate the accuracy of reported figures.
2. Use an active administrator assigned to an active office, without a single-barangay restriction, for municipality-wide roster setup. A global account without an office cannot own a count series. Use the same owning office for all submissions intended for a single comparison.
3. Review the [directory](../server/lib/talibonRoster.ts) with the person responsible for it. The roster is the approved list of Talibon's 25 barangays. When setup is needed, an administrator opens **Review list** or **Confirm the barangay list** and supplies the real approval reference. This audited action enables entry. It never creates counts. The approval form stays out of daily entry.
4. In **Add counts**, choose the barangay and reporting period, then type counts or upload the CSV/XLSX template. Under **Where did these counts come from?**, select a saved report or enter its actual title or document number. Use the same report for all barangays in a comparison. Review, resolve errors, confirm and check coverage.
5. Use **Programs**, **GAD Plan** and **Accomplishments** for GAD work. Set the actual annual budget base on the draft plan before seeking approval. A program target and a plan's annual budget are different values.

### Workspace display and navigation

On desktop, **Collapse sidebar** leaves the navigation icons available. Hover over an icon or move keyboard focus to it to see its label. **Expand sidebar** restores the full menu. Phones use a separate menu with full labels. **Larger text** increases type size throughout the workspace. These two preferences are browser-local booleans and do not change account access.

The desktop **Add new** menu and the phone **+** button let administrators and encoders open the count form, a new program, a planned activity or an accomplishment. Viewers have no quick add menu. The phone shortcut bar also links to Home, Charts, Programs and Saved. The full menu retains all routes, including **Add counts** (`/data-encoding`), **Saved records** (`/barangay-statistics/records`) and **User accounts** (`/users`).

The dashboard offers **Enter counts** when the context allows writes. It carries the current source and period to Add counts. When setup is incomplete, links to `/data-encoding?setup=source` and `/data-encoding?setup=roster` focus the relevant fields for users with permission. Neither link saves a record or establishes approval. **View programs** opens the separate program list.

The authenticated `GET /api/provisional-gad/context` response includes `pendingBarangays` with directory names and codes only. Before setup, municipal staff can look up all 25 names and codes in the Barangay dropdown. A restricted account can see only its matching assigned barangay. Conflicting or unmatched assignments need review. The dropdown labels pending entries **Needs setup**. Looking up or selecting one never activates a reference. Only active `references` allow count entry and determine current reporting coverage.

For a new report, **Save report & review counts** or **Save report & review file** first creates the office's report via `POST /provisional-gad/series`. The client generates an internal code and uses the supplied title or document number as the name and initial reference. The report remains available if preview fails or the user leaves without saving counts. An existing title prompts the user to choose a saved report. File rows keep their own references. For manual entry, **Edit document details** changes only the row reference.

If the office has just one report and no prior selection, the entry form selects it. A missing row links to the form with the exact report, period and `barangayId` only for authorized writers with that active reference. The form looks up the ID in the current context to get the code. Name and code searches require a choice. The review shows the server preview before an explicit confirmation. Editing discards the preview. After saving, adding another barangay retains the report, period and reference and clears the barangay and counts.

The summary shows the selected totals and the male and female shares to two decimal places. **Bars** compares counts on a common scale. **Circles** shows the shares within each barangay. Changing chart style leaves filters, totals, tables and exports unchanged. The tab remembers chart choices separately for population and registry data. A confirmed zero total displays zero counts without percentages or a circle. A missing total displays “No data”. Expanding the beneficiary registry requests separate office records by age group. It cannot fill missing population counts.

Changing the fiscal year in GAD Plans cancels the previous list request. Only the latest request may display activities and annual budget controls.

The registry CSV dialog offers beneficiary, program and accomplishment imports. The interface maps the discovery labels `PROGRAM_MONITORING` and `ACCOMPLISHMENT_REPORT` to `PROGRAM_CATALOG` and `GAD_ACCOMPLISHMENT`. A `HOUSEHOLD_SURVEY` result returns to file selection before preview or execution. This is a UI restriction. The legacy API is unchanged. Barangay counts use the separate **Add counts** form and template.

Run `npm --prefix frontend run test:browser -- workspace-display.spec.ts admin-entry.spec.ts` with Playwright Chromium installed, or set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome. These tests intercept API calls.

### Configured database review on 17 December 2026

The read-only checks found 5 active offices and 25 directory rows. There were zero matching active references, source series, count rows, programs, plans and accomplishments. The original SQL inserts Tanghaligi and Tilmobo. The configured roster includes Sag and Tanghaligue instead. There is no evidence that either old ID represents a particular current barangay.

After approval, setup reuses 23 matching identities and creates the missing two. It keeps the two old IDs and any linked history intact. The raw directory can therefore contain 27 rows while the current roster exposes 25. The two exact legacy name/code pairs leave current directory lists once all 25 current identities exist. Other unmatched names, conflicting matches and active legacy references require review. A restricted administrator can only activate their matching assigned barangay. Do not rerun the seed to reconcile a populated database.

## API and storage

| Function | Routes | Behavior |
| --- | --- | --- |
| Availability and sessions | `GET /api/health`, `GET /api/ready`, `/api/auth/{login,refresh,me,logout}` | Readiness checks storage and the token revocation store. |
| Counts setup | `GET /api/provisional-gad/context`, `POST /api/provisional-gad/{roster,series}` | Read current actor and office. Restrict roster writes to administrators. |
| Entry | `GET /api/provisional-gad/template?format=xlsx`, `POST /api/provisional-gad/{preview,commit}` | CSV or XLSX up to 2 MB and 1,000 rows, or manual JSON. Preview expires after 15 minutes. Each confirmed batch and its per-row audits commit together. |
| Comparisons | `GET /api/provisional-gad/{periods,statistics,trends}` | Provide `seriesId`. Statistics takes `period`. Trends takes `interval=year`, `quarter` or `month`. |
| History and reports | `GET /api/provisional-gad/{records,imports,export}` | Scoped history and audited CSV. Export uses the statistics filters. No silent overwrite or correction. |
| Programs | `/api/programs`, `/api/admin/programs` | Office, year, status, target and actual counts, budget. Linked programs retain their office, year and history. |
| Plans | `/api/gad-plans`, `/api/admin/gad-plans` | Flat activity form and nested annual plan respectively. List responses expose items in `data` and headers in `meta.plans`. |
| Workflow | `POST /api/gad-plans/:id/{submit,revise,approve}` | A line ID resolves to the whole annual plan. Draft or revised plans can be submitted. Reviewers approve or return with remarks. |
| Results and evidence | `/api/accomplishments`, `/api/admin/accomplishments`, `/api/admin/accomplishments/:accomplishmentId/mov` | The UI's `gadPlanId` identifies an activity. Plan-linked outputs require an approved plan. Validate fiscal year and office. An omitted quarter remains unassigned. |
| Reports | `GET /api/reports/{gpb-excel,gar-excel,gar-variance}` | Filter by fiscal year. Validate downloaded workbook contents. |
| Population publication | `GET` and `POST /api/provisional-gad/publication` | Office-scoped status and audited super-admin publication or withdrawal. |
| Published population | `GET /api/public/population` | Active, approved 25-barangay snapshots only. No private source fields. |
| Public portal | `GET /api/public/{dashboard,demographics,programs,gad-plans,accomplishments,barangays}` | Registry aggregates and public GAD projections. Never publish provisional counts automatically. |

### Traffic limits and dashboard freshness

Each running API instance applies the following defaults before parsing API bodies. Health and readiness probes remain available when other routes reach capacity. CORS preflight requests are handled separately.

| Setting | Default | Applies to |
| --- | ---: | --- |
| `RATE_LIMIT_API_MAX` | 600/min per IP | All API routes except probes |
| `RATE_LIMIT_PUBLIC_MAX` | 180/min per IP | All public routes combined |
| `RATE_LIMIT_REFRESH_MAX` | 60/min per IP | Session refresh |
| `RATE_LIMIT_REPORTS_MAX` | 30/min per IP | Reports combined |
| `API_MAX_CONCURRENT` | 64 | Open API responses across all clients |
| `HEAVY_MAX_CONCURRENT` | 4 | Combined reports, imports, observation bulk saves and exports, evidence uploads, and provisional preview, template and export requests |

Route limits also count against the overall limit. Existing login, feedback, dashboard, beneficiary and provisional limits still apply. Use positive integers in the backend environment. Invalid values fall back to the defaults. Check [proxy attribution](proxy-topology.md) before tuning for a shared office network. Counters reset on restart and are independent across replicas and serverless instances. Deployments that require a single global quota need enforcement at a shared ingress.

Exhausting an IP budget returns HTTP 429. At capacity the server returns HTTP 503 with `SERVER_BUSY` instead of queuing more work. Both include `Retry-After` in seconds. Slots reopen when the response finishes or the connection closes. Closing a connection does not cancel a database operation already in progress.

JSON and URL-encoded bodies are limited to 128 KiB for authentication and public routes and 2 MiB for ordinary API requests. Authenticated ingestion, statistical import and bulk observation saves retain the 50 MiB allowance. Oversized bodies return 413 and malformed JSON returns 400. Multipart count files retain their 2 MiB limit. Evidence uploads accept one file up to 20 MiB and at most two text fields of 1 KiB each.

Only `GET /api/public/dashboard` shares results in server memory. The cache holds up to 16 fiscal years for 10 seconds from the start of each read. Concurrent requests for the same year share a query batch. Failed reads are removed and a known database outage bypasses cached results. Successful staff writes clear the local cache. Other instances can show the previous summary until expiry. Both dashboards reuse grouped registry counts and sum budgets in PostgreSQL with their existing filters. Authenticated responses, public population releases and publication status remain uncached.

### Page loading and database reads

Run `npm --prefix frontend run build` for production. The build selects production React even when a local environment file specifies development. The public layout and personnel login request the portal fonts without blocking application startup. Population charts work independently of the participant chart library, which loads when there are participant rows with positive totals.

Changing public filters or leaving the page cancels the previous summary or list request in the browser. The population view requests a fresh release on entry, focus, manual refresh and restoration from the browser's back/forward cache. The initial page display event does not trigger a second read.

The participant endpoint computes totals from the same filtered barangay and sex groups used for the directory breakdown. It includes historical IDs and keeps registry figures separate from population. The reporting period list groups periods in PostgreSQL within the authorized series. Statistics reads active references and historical identities in parallel after checking series ownership, then validates the selection before reading counts. Import history looks up file names and creators for all batches on the visible page in one query under the existing filters and transaction.

The API loads ExcelJS and PDFKit on the first request that needs each format. Plain JSON and CSV requests do not initialize those libraries. The first spreadsheet or PDF operation can take longer on a new server instance.

### Public Demographics

The public portal opens **Population** at `/demographics`. It requests only `GET /api/public/population` for this view and defaults to the newest published release. A link with `?release=<releaseId>` selects that exact snapshot.

The separate **GAD participants** link at `/demographics?view=programs` loads `GET /api/public/demographics` and `GET /api/public/barangays` for registration year and barangay filters. Sector cards show the labels and counts returned by the registry. A directory search with no matches keeps the search field available and leaves the summary unchanged.

Apply [the population releases migration](../supabase/migrations/20261218000001_population_releases.sql) through the normal SQL migration process before deploying the application. It creates an empty release table, a unique index for active releases and a restrictive Data API policy. Existing reports remain private.

In **Barangay Statistics**, choose one report and one period with all barangays selected. Publication requires an active super admin assigned to the owning active office, without a single-barangay restriction. An unassigned global account cannot access office records. Choose **Review for publication**, check the submitted counts and coverage, confirm that public release has been approved, then choose **Publish counts**. A single submission is enough. Neither entering counts nor confirming the barangay list publishes anything.

The authenticated status request takes `seriesId` and `period` and returns the number of published barangays in `release.reported` when available. Publishing sends those fields, `action: "publish"`, `approved: true` and all 25 rows of `code`, `male` and `female`. Each row carries either two whole counts or two nulls. The server verifies the active nonsynthetic directory and exact match to every submitted count for that office, source and period. An empty report, an omitted or duplicate code, changed figures, a one-sided null or an inactive identity blocks release. Two confirmed zeros count as a submission.

New submissions do not change an existing public snapshot. **Review update** and **Publish update** require fresh approval and `replaceReleaseId` matching the live release. Withdrawal of the prior snapshot, creation of the replacement and both audits commit together. A stale or failed update leaves the existing snapshot public. Partial reports use the existing 25-element JSON array and need no new migration.

The public endpoint returns active releases newest first, with a release ID, period, publication date and official barangay codes, names and counts. It excludes internal record IDs, source titles, files, references, approval records and staff information. The public page selects one release at a time. **Partial report** shows how many barangays reported, sums only those submissions and lists the other barangays as **No report**. Before any publication, the directory in `meta.barangays` shows all 25 names without revealing private submission status. A failed request displays an error. The separate **GAD participants** view continues to use the registry endpoint.

**Unpublish** requires the same authorization, report, period, `action: "withdraw"`, `releaseId` and `confirmed: true`. It withdraws that snapshot and records an audit without deleting any counts. The public endpoint is uncached. Reloading or refreshing removes withdrawn data. A later publication gets a new release ID.

### Public portal display

The **Personnel portal** link to `/login` sits at the bottom of the shared public footer. It stays out of the header and phone menu. This placement changes navigation only. Authentication and permissions are unchanged.

When a visitor selects a barangay name in Demographics, the chart also describes its share of everyone counted in the current report or participant view. This uses the total before the name search, never a projection for missing barangays. It appears only for positive counts and a positive denominator. The feedback prompt adapts to the selected topic without replacing the visitor’s message.

The five public pages share Overview’s navigation and styling. On Demographics, the period and barangay selectors set the population summary and comparison. Selecting a name in the comparison shows that barangay’s distribution. **Clear selection** restores the summary. Searching or sorting the rows never recalculates a total for the search results. **Bars** uses a common count scale and **Circles** shows each row’s shares. Zero and missing totals have no shares. The GAD participants view uses separate year and barangay filters and an expandable sector breakdown.

Programs, Accomplishments and Approved plans summarize all matching records, initially showing up to six collapsed entries. **Show more** adds six at a time. Searching plan activities matches whole plans. Withheld accomplishment fields stay withheld. Feedback checks the existing message length limits and retains the draft after an unsuccessful submission.

Run `npm --prefix frontend run test:browser -- public-population.spec.ts public-portal.spec.ts` with Chromium or set `PLAYWRIGHT_CHANNEL=chrome`. All API calls in these tests are intercepted, including feedback submissions.

### Count semantics

Use `tagad_provisional_gad_references` for eligibility, `tagad_provisional_gad_series` for office and source ownership and `tagad_provisional_gad_entries` for integer counts. The database enforces one entry per series, barangay and period. There is no dependence on household records, geographic coordinates or the general statistical catalog.

For statistics, trends and export, omit `barangayIds` for all authorized barangays or pass a JSON array of UUIDs. An empty array selects none. Selection never expands the user's permissions. The statistics response keeps `totals` and adds `percentages` at the top level and on each row, rounded to two decimals. Zero denominators return null percentages. Missing submissions also return null counts. CSV adds `male_percentage`, `female_percentage` and `complete_municipal_coverage`.

`completeMunicipalCoverage` requires recorded, eligible, nonsynthetic rows covering all 25 current codes with no additional rows and no single-barangay restriction. This flag measures coverage only. Exact-period statistics retain historical inactive records with a separate count. Trends compare the currently eligible selection across periods with data, returning recorded and missing counts per point. Missing periods are omitted. The API never sums different snapshots.

### Budget and reporting boundaries

The existing activity form supplies an activity budget. For an annual plan without a documented budget base, the server stores zero as unconfigured. For standard approval, supply the verified amount as `totalBudget` via `PUT /api/admin/gad-plans/:planId` while the plan is draft or revised. Use the header ID from `meta.plans`. The system no longer estimates that amount by multiplying an activity cost by 20. Approved plans stay locked. A budget exception follows the existing explicit, audited override workflow.

The program form's manually entered actuals and activity accomplishment totals are separate. Do not add them together. The public dashboard counts registry records across years, with programs and spending filtered by fiscal year. Rules for correcting submitted counts and automatic reconciliation of program actuals require separate decisions. The current UI reads plan headers and lets authorized users set the documented annual budget on a draft or revised plan. It does not request the trend endpoint.

## Verification and maintenance

### Remaining work in priority order

| Priority | Decision or task | How to verify |
| --- | --- | --- |
| Before first intake | Confirm the roster evidence, office assignment, population source and reference period. | Check 25 active references. Compare the saved counts against the source and confirm missing submissions are labelled. |
| Before first plan approval | Record the approved annual budget base for the relevant office and year. | Read back the header, then verify allocation and expenditure separately in GPB and GAR. |
| Before public population reporting | Verify the office assignment, coverage and approval for the exact report and period. | Test partial and complete publication, updates and withdrawal on a disposable database. Verify unpublished rows and source documents stay private. |
| Before editing submitted counts | Define who can amend a row and what evidence they must record. | Test revision history, concurrency, export consistency and rollback. Preserve the original submission. |
| Before combining program actuals | Decide how repeat attendance and direct program entries should be reconciled with accomplishment reports. | Check an example with repeat participants. Avoid counting one activity twice. |
| Before operational rollout | Verify live attachment storage, access by role, backup recovery and office acceptance. | Use authorized test accounts and approved samples. A disposable PostgreSQL run cannot certify external storage or operational recovery. |

### Production HTTP verification

Vercel builds use the same-origin /api route and exact deployment hostnames. Keep the signing secret stable across instances so a confirmed preview can be verified after a cold start. Server responses for scoped requests set private, no-store caching.

Run `npm run build` followed by `npm run test:production` to exercise the generated serverless bundle on a disposable database. Set `CHECK_BROWSER=1` and `PLAYWRIGHT_CHANNEL=chrome` for real browser entry, reload and plan budget readback.

### Commands

Run from the repository root with backend dependencies and PostgreSQL binaries installed. Set `PG_BIN` if they are outside the runner's default location.

```sh
npm --prefix backend run typecheck
npm --prefix backend test
npm --prefix backend run test:gad
npm --prefix backend run test:qualification
```

The GAD runner replays the migration chain in disposable PostgreSQL, seeds an isolated clone, exercises the mounted app over HTTP and opens both Excel reports. The broader qualification runner also checks access isolation, rollback and restore. These tests use synthetic data. They do not deploy or initialize the configured database.

The ordinary seed no longer installs the historic survey catalog. Its dedicated public and admin catalog routes and admin search route are unmounted. The general dataset and table builder lists exclude legacy survey codes and registered system tables respectively. Historical modules and tests remain available in isolation. Preserve migrations, source evidence and existing linked records.
