# TAGAD workspace display and navigation

On desktop, **Collapse sidebar** leaves the navigation icons available. Hover over an icon or move keyboard focus to it to see its label. **Expand sidebar** restores the full menu. Phones use a separate menu with full labels. **Larger text** increases type size throughout the workspace. These two preferences are browser-local booleans and do not change account access.

The dashboard offers **Enter counts** when the context allows writes. It carries the current source and period to Data Encoding. When setup is incomplete, links to `/data-encoding?setup=source` and `/data-encoding?setup=roster` focus the relevant fields for users with permission. Neither link saves a record or establishes approval. **View programs** opens the separate program list.

The summary shows the selected totals and the male and female shares to two decimal places. A confirmed zero total displays zero counts without percentages. A missing total displays “No data”. Expanding the beneficiary registry requests separate office records by age group. It cannot fill missing population counts. If the server lacks the optional age-filtered endpoint, the panel links directly to the beneficiary registry.

The registry CSV dialog offers beneficiary, program and accomplishment imports. The interface maps the discovery labels `PROGRAM_MONITORING` and `ACCOMPLISHMENT_REPORT` to `PROGRAM_CATALOG` and `GAD_ACCOMPLISHMENT`. A `HOUSEHOLD_SURVEY` result returns to file selection before preview or execution. This is a UI restriction. The legacy API is unchanged. Barangay counts still use the separate Data Encoding form and template.

## Data entry and review

The registry reads `GET /api/admin/dashboard/barangays?age=under18` or `age=all` for the signed-in office and assigned barangay. Missing groups remain unreported. Public office labels arrive as `officeName`, and the frontend maps them to the display name.

The plan list supplies activity rows in `data` and annual budgets in `meta.plans`. On a draft or revised plan, **Set annual budget** uses `PUT /api/admin/gad-plans/:planId` with the verified `totalBudget`. An activity amount alone never establishes the annual budget. Accomplishments linked to an activity require approval and use the plan year. Program links retain office and year. See [deployment verification](VERCEL_DEPLOYMENT.md) for write and readback checks.

Run `npm --prefix frontend run test:browser -- workspace-display.spec.ts` with Playwright Chromium installed, or set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome. These tests intercept API calls.
