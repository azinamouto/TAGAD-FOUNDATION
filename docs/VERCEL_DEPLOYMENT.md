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
- Leave `VITE_API_BASE_URL` unset or set it to `/api`; remove any localhost or
  Render override. Rebuild after changing frontend environment variables.

On local Windows builds, the backend reuses a generated client only when the schema, installed package versions and engine binary match. This avoids replacing the DLL held by a running dev server. After schema or engine changes, stop the local server and run `npm --prefix backend run db:generate`. Vercel and CI always regenerate.

Root postinstall installs backend runtime dependencies. The existing backend
build check generates Prisma Client; function configuration explicitly includes
its generated client/engine. Use Vercel's Linux build, not a Windows prebuilt
artifact. Existing in-memory rate limits remain per function instance.

Apply the [database checks and release steps](GAD_SDD_HARDENING.md) for the intended target.

Run `npm run build` and `node --import tsx scripts/verify-vercel-api.ts`.
The smoke check disables database probes, expects existing 503 JSON responses
for unavailable public data, checks auth/JSON 404s and prohibits listener startup.
It does not certify live database connectivity or replace existing empty-data tests.
After merge/deployment, verify `/api/ready` and all five public endpoints against
the configured database, plus `/login` refresh and frontend static assets.
