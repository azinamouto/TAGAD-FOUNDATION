# Root Vercel deployment

Deploy the repository root. `vercel.json` builds the existing Vite frontend and
creates `api/index.js` as a Node function. API routes precede filesystem and SPA
fallback routing. `backend/app.ts` retains all Express middleware and routes;
`backend/server.ts` remains the persistent local-server entrypoint.

In Vercel Production and the intended Preview environments, configure:
- `NODE_ENV=production`, `DEMO_MODE=false`.
- `DATABASE_URL` (serverless-compatible pooled PostgreSQL connection) and
  `DIRECT_URL` for the existing Prisma datasource. No migration is run.
- Strong, distinct `JWT_SECRET` and `JWT_REFRESH_SECRET`.
- `CORS_ORIGINS` containing the exact deployed frontend origin(s).
- Existing Supabase Storage and optional monitoring variables when used.
- Vercel builds use same-origin `/api`. Exact Vercel deployment, branch and production hostnames are allowed when provided by Vercel. List any custom domains in `CORS_ORIGINS`.
- Keep the same strong `JWT_SECRET` across instances within one environment. A separate HMAC key derived from it lets the server verify a preview on another instance. Rotating the secret invalidates pending previews.

On local Windows builds, the backend reuses a generated client only when the schema, installed package versions and engine binary match. This avoids replacing the DLL held by a running dev server. After schema or engine changes, stop the local server and run `npm --prefix backend run db:generate`. Vercel and CI always regenerate.

Root postinstall installs backend runtime dependencies. The existing backend
build check generates Prisma Client; function configuration explicitly includes
its generated client/engine. Use Vercel's Linux build, not a Windows prebuilt
artifact. Existing in-memory rate limits remain per function instance.

Run `npm run build` and `node --import tsx scripts/verify-vercel-api.ts`.
The smoke check disables database probes, expects existing 503 JSON responses
for unavailable public data, checks auth/JSON 404s and prohibits listener startup.
It does not certify live database connectivity or replace existing empty-data tests.
After deployment, check `/api/ready`, public dashboard feeds, the expected 401 for unauthenticated private routes, and direct loads of `/login` and `/dashboard`. Keep these checks read-only.

## Verify writes without touching deployed data

Run `npm ci --include=dev` from the repository root, then `npm run build` and `npm run test:production`. The runner creates loopback PostgreSQL with the SQL migration history, sets both database URLs and temporary signing secrets, and removes the cluster on exit. Set `PG_BIN` if PostgreSQL tools are outside the default location.

The test exercises the generated API bundle, login, authenticated writes, duplicate rejection, a commit on a second function instance, CSV and Excel contents, program and plan workflows, account and registry records, public filtering and logout. For browser checks, install the frontend dependencies with `npm --prefix frontend ci` and set `CHECK_BROWSER=1`. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome. The browser uses only the temporary local server.
