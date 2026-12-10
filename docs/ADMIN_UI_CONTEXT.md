# TAGAD / Talibon GAD-SDD — Admin Workspace Context (for UI redesign)

> Purpose: give a design/coding agent an accurate picture of what the **authenticated admin side** of TAGAD is, what every screen does, what data it shows, and which rules the UI must respect — *before* any redesign. Derived from the current code (`frontend/src`, `backend/server`) and `docs/requirements/TALIBON_GAD_SDD_PROPOSAL.md`.

---

## 1. What the system is

**TAGAD** is the product name of the **Talibon GAD-SDD System** — *Talibon Gender and Development Database and Sex-Disaggregated Data System* — for the **Municipality of Talibon, Bohol (Philippines)**.

- **GAD** = Gender and Development (Philippine LGU mandate under RA 9710 *Magna Carta of Women*, PCW-DILG-DBM-NEDA JC 2012-01, HGDG, GMEF, Data Privacy Act 2012).
- **SDD** = Sex-Disaggregated Data — counts split by **male / female** (and later age, sector, barangay, office, program).
- Lead office: **MPDC** (Municipal Planning and Development Coordinator) + **GAD Focal Point System (GFPS)**.
- Goal: one centralized web platform where LGU offices and barangays **encode, manage, analyze and report** sex-disaggregated data to support the **GAD Plan and Budget (GPB)** and **GAD Accomplishment Report (GAR)**.

Two faces of the app:

| Side | Layout | Audience | Routes |
|---|---|---|---|
| Public citizen portal | `PublicLayout` | Anyone | `/`, `/demographics`, `/public-programs`, `/public-accomplishments`, `/public-plans`, `/feedback` |
| **Admin / GAD workspace** (this doc) | `AppLayout` (sidebar + top bar) | Logged-in LGU staff | `/dashboard`, `/barangay-statistics`, `/data-encoding`, `/barangay-statistics/records`, `/reports`, `/users` (+ hidden routes, §6) |

Login: `/login` → on success → `/dashboard`.

---

## 2. Users, roles and scope (drives what the UI shows)

| Role | Label in UI | Can view stats | Can encode / import / create series | User Administration |
|---|---|---|---|---|
| `SUPER_ADMIN` | Super Admin (System-wide) | Yes* | Yes* | Yes |
| `ADMIN` | Admin (Full Access) | Yes | Yes | Yes |
| `ENCODER` | Encoder (Data Entry) | Yes | Yes | No (menu hidden) |
| `VIEWER` | Viewer (Read Only) | Yes | **No** (`canWrite=false` → read-only notice) | No |

**Office scoping is fundamental.** Every user belongs to an **office** (MPDC, MSWDO, MHO, MAO, MO-GFPS). All GAD-SDD data is owned by an office; users only see source series owned by **their** office. Optionally a user is scoped to one **barangay**.

\* A user with **no active office** (e.g. the seeded `superadmin@talibon.gov.ph`) is blocked from the GAD-SDD screens with: *"An active account with an explicit active owning office is required."* The design needs a clear state for this.

Demo accounts (dev, `DEMO_MODE=true`): `admin@talibon.gov.ph` / `DemoAdmin123!` (ADMIN, MPDC office).

Reference data: **25 barangays of Talibon** (Bagacay, Balintawak, Burgos, Busalian, Calituban, Cataban, Guindacpan, Magsaysay, Mahanay, Nocnocan, Poblacion, Rizal, San Agustin, San Carlos, San Francisco, San Isidro, San Jose, San Pedro, San Roque, Santo Niño, Sikatuna, Suba, Tanghaligi, Tilmobo, Zamora), codes like `TLB-POB`.

---

## 3. Core data concepts (the vocabulary of every screen)

1. **Source series** — a named dataset owned by one office. Fields: `code` (stable, `A-Z0-9_-`, ≤80), `name` (≤200), `sourceReference` (where the numbers come from, ≤1000), `owningOfficeId`. Example: `MSWDO-4PS-2026 — 4Ps beneficiaries by barangay`.
2. **Reporting period** — exact string, one of `YYYY` (annual), `YYYY-Q1..Q4` (quarterly), `YYYY-MM` (monthly). Periods are **never summed or mixed**.
3. **Provisional GAD entry (record)** — one row per *series × barangay × period*: `male`, `female` (whole non-negative ints), `total` (computed), `sourceReference`, plus provenance (origin `manual|csv|xlsx|other`, `sourceFileName`, `batchId`, `creatorId`, timestamps, creation audit).
4. **Barangay roster reference** — which barangays are eligible for entry in the user's scope. May be `isSynthetic` (test fixtures, must be labelled `[Synthetic]`) or inactive (`(reference inactive)`).
5. **Batch / import** — a committed set of rows from one file upload.

### Data-honesty rules the UI must keep (non-negotiable)
- Data is **"Provisional"** — *not* official population totals or approved LGU statistics. Keep this disclaimer visible.
- **Missing ≠ zero.** Show `No data` for missing values; never render 0 for an unrecorded barangay (exception: empty-dashboard summary cards show 0 + "No recorded data").
- Show **coverage**: "X of Y eligible barangays recorded", count of missing barangays, "Incomplete coverage" warning.
- Percentages describe **recorded counts only**.
- Entries are **append-only**: duplicates/conflicts are rejected, existing data is never replaced. **Corrections are disabled** (pending decisions D02/D08/D09).
- Separate from the **beneficiary registry** — these counts do not prove program participation.

---

## 4. Shell / layout (all admin pages)

- **Left sidebar** (desktop ≥1024px; mobile = `<dialog>` drawer with focus trap)
  - Brand: Landmark icon + **TAGAD** / "Municipality of Talibon"
  - Group **"GAD Sex-Disaggregated Data"**: Dashboard · Barangay Statistics · Data Encoding · Record Management · Reports
  - Group **"Administration"** (ADMIN/SUPER_ADMIN only): User Administration
  - Footer: "Gender and Development / Administrative workspace"
- **Top bar**: page title + subtitle "Personal portal / GAD workspace"; hamburger on mobile; account dropdown (name, role, office name, **Sign out**).
- Skip-to-content link, `aria-current` on active nav.
- Every GAD page header: eyebrow **"GAD INTERNAL WORKSPACE"**, H1, provisional disclaimer paragraph.

---

## 5. Admin screens (visible in the sidebar)

> Dashboard, Barangay Statistics, Data Encoding and Reports are **one component** (`pages/BarangayStatistics.tsx`) in four modes. They share the same selection state (series, period, barangays), persisted per user in `sessionStorage` and passed via URL query (`?seriesId=&period=&barangayIds=`).

### 5.1 Dashboard — `/dashboard`
- Mode `dashboard`. Same controls as Barangay Statistics; section titled **"Canonical GAD-SDD counts"**.
- Shows summary cards **Male / Female / Total**, coverage text, horizontal bar chart (male vs female per barangay), counts table.
- Extra link: "View barangay statistics". Empty state (`EmptyStatistics`) shows 0-cards + "No recorded data" when no source series exist.

### 5.2 Barangay Statistics — `/barangay-statistics`
Controls card:
- **Source series** select (`CODE — Name`), **Statistics reporting period** input with datalist of recorded periods.
- Helper text + period format validation.
- **Selected source metadata** panel: Source reference · Owning office reference · Verification status ("Provisional; not approved LGU statistics") · Reporting scope.

Results panel ("Persisted barangay statistics"):
- **Barangay selection** fieldset (`BarangaySelection`): search, *Select All*, *Clear Selection*, status (All / Single / Multi / None · N selected), scrollable checkbox list.
- Action links: Record management · Enter or import counts (if `canWrite`) · Open report · **Export CSV** button.
- Scope heading: "Municipal overview within authorized scope" / "Individual barangay statistics" / "Selected barangay comparison".
- Source + period + selection summary text.
- **Stat cards**: Male, Female, Total.
- Coverage line, recorded distribution % (male/female), missing count, incomplete-coverage warning, inactive-reference note.
- **Horizontal grouped bar chart** (Recharts; Male = `--chart-1`, Female = `--chart-2`), height = rows × 45px (min 250).
- **Table**: Barangay (link → records) · Male · Female · Total · Source/reference. Missing = "No data".
- States: loading, error + "Retry statistics", "Select a source series and reporting period", no-data.

### 5.3 Data Encoding — `/data-encoding`
Mode `encoding` (no results panel). Requires `canWrite`, else read-only notice + link to statistics.
1. **Create a source series** (collapsible `<details>`): code, name, source/reference → "Create series". Owner = user's office.
2. **Encode counts** card — **manual entry form**: Barangay (select from roster refs), Entry reporting period, Male count, Female count, Source/reference, live **Calculated total**, button "Preview manual entry".
3. **Import CSV or Excel**: limits (≤1,000 rows, ≤2 MB, one worksheet), buttons *Download CSV template* / *Download XLSX template*, file input (`.csv,.xlsx`).
   Template columns: `barangay_code, period, male, female, source_reference`.
4. **Preview → Confirm workflow** ("Review before saving"): summary of valid vs. invalid rows, table (Row · Barangay code · Period · Male · Female · Total · Source/reference · Validation), error rows highlighted, button **"Confirm and save N record(s)"** (disabled until no errors / confirmation token present).
5. Success notice "Saved N provisional record(s)." + link "View saved batch records".

### 5.4 Record Management — `/barangay-statistics/records`
(`pages/GadRecordManagement.tsx`)
- Notice: corrections disabled; records retained.
- **Filters**: Source series, Reporting period (blank = all), Authorized barangay, Entry origin (Manual / CSV / XLSX / Other), **Search** (barangay name/code, source reference, filename) + Clear.
- **Mode toggle**: **Records** | **Import history**; Refresh button.
- Records table: Barangay / period · Male · Female · Source and origin · Creation evidence (timestamp + expandable *Record provenance*: Record ID, Batch ID, Creator reference, update timestamp, creation audit).
- Import history table: Batch / files · Status · Matching records · First/Last timestamps · Creator references + "View batch records".
- Chips/filters for "Limited to barangay selection from statistics" and "Batch: … Clear batch filter".
- Pagination (20/page): Previous · Page X of Y · Next.

### 5.5 Reports — `/reports`
Mode `report` → title **"GAD-SDD Reports"**. Same view as statistics, wrapped in `.gad-print-report` print styles. Extra **Print report** button (`window.print()`), Export CSV, link "View statistics". Design must have a clean **print layout** (controls hidden via `.gad-report-controls`).

### 5.6 User Administration — `/users` (ADMIN, SUPER_ADMIN only)
(`pages/UserManagement.tsx`)
- Header "User Management / Manage system access and roles" + **Add User** button.
- Scope notice (office/status don't confirm LGU designation).
- Filters: search (name, email, role, office), Account status (All/Active/Inactive), Clear filters.
- Card "System Users" with counter "X of Y accounts / Z active".
- Table: Name · Email · Role (badge) · Office · Status (Active/Inactive badge) · Actions (edit icon).
- **Add/Edit dialog**: Full name*, Email*, Password (required on add; blank = keep on edit), System Role* (Super Admin / Admin / Encoder / Viewer), Office* (text, e.g. `MSWDO`), *Account Active* checkbox on edit ("Deactivating will revoke all system access immediately"). Cancel / Save User.

---

## 6. Routed but NOT in the sidebar (legacy / pending refactor)

These pages exist and work via URL but are intentionally hidden while the project is being realigned (see `docs/realignment/FEATURE_DISPOSITION.md` — status **REFACTOR**). Include them in a redesign only if the product owner confirms.

| Route | Page | What it does | API |
|---|---|---|---|
| `/programs` | Program Monitoring | CRUD GAD programs/services | `/programs` |
| `/gad-plan` | GAD Plan & Budget (GPB) | CRUD plans by year, approval actions with remarks | `/gad-plans`, `/gad-plans/:id/:action` |
| `/accomplishments` | Accomplishment Report (GAR) | CRUD accomplishments linked to approved plans | `/accomplishments` |
| `/beneficiaries` | Data Encoding (Beneficiary Registry) | Individual beneficiary CRUD with barangay | `/beneficiaries` |
| `/legacy/dashboard` | Legacy dashboard | Registry counts, programs & budget, beneficiaries by barangay, sex distribution, recent entries | `/dashboard/stats?year=` |
| `/legacy/reports` | Reports and Exports | Downloadable working exports | various blob endpoints |

`/admin/*` aliases mirror the main routes (e.g. `/admin/dashboard`).

---

## 7. Backend API used by the admin GAD-SDD screens

All under `/api/provisional-gad` (auth required, rate-limited, `no-store`):

| Method | Path | Used for |
|---|---|---|
| GET | `/context` | series list, roster references, `canWrite`, `owningOfficeId` |
| POST | `/series` | create source series |
| GET | `/periods?seriesId` | recorded periods (datalist) |
| GET | `/statistics?seriesId&period&barangayIds` | cards, chart, table, coverage, `availableBarangays` |
| GET | `/template?format=csv\|xlsx` | template download |
| POST | `/preview` | validate manual rows or uploaded file → results + `confirmationToken` |
| POST | `/commit` | save previewed rows → `{ inserted, batchId }` |
| GET | `/records` | paginated records with filters |
| GET | `/imports` | import history |
| GET | `/export?format=csv` | CSV export |

User admin: `GET/POST /api/users`, `PUT /api/users/:id`.

---

## 8. Current tech + design system (what the redesign plugs into)

- React 19 + Vite 6 + TypeScript, React Router 7, Tailwind v4, shadcn-style components in `components/ui` (button, card, dialog, select, table, tabs, badge, input, dropdown-menu, skeleton, sonner toasts…), lucide-react icons, Recharts, `motion`.
- Fonts: Geist Variable (Inter fallback). Tokens in `frontend/src/index.css` (`--primary`, `--chart-1/2`, `--radius`, sidebar tokens) under `.portal-theme`.
- Custom layout classes to preserve or replace consistently: `workspace-shell`, `workspace-sidebar`, `workspace-header`, `workspace-content`, `analytics-dashboard`, `analytics-panel`, `analytics-table`, `stat-breakdown`, `gad-report-controls`, `gad-print-report`.
- Branding: Talibon municipal hall mark (`frontend/src/resources/talibon-municipal-hall.png`) — *not* the legal seal; don't invent a seal.

---

## 9. Design guardrails for the agent

1. **Don't invent features or data.** No fake KPIs, trends, age/sector charts, maps or approval workflows that the API doesn't provide.
2. Keep every **state**: loading, error + retry, empty / no series, no office, read-only (VIEWER), validation errors, success notice, no-barangay-selected.
3. Keep **Provisional**, **Missing ≠ zero**, and **coverage** messaging prominent but calmer (today it's dense paragraphs → good place for info callouts/tooltips).
4. Preserve the **preview → confirm** two-step and the one-series + one-period selection model.
5. Role-aware UI: hide Administration for non-admins; hide encoding actions when `canWrite=false`.
6. Accessibility already in place (labels, `role=status/alert`, captions, skip link, focus trap, 44px targets) — don't regress it.
7. Must work on mobile (drawer nav, scrollable tables) and **print** (Reports).
8. Audience is municipal government staff in the Philippines: formal, trustworthy, clear, data-first — not a flashy SaaS look.
