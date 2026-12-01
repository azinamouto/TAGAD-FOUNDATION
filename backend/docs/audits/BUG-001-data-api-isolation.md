# BUG-001 Data API isolation

Development Supabase, 2026-12-02 (Asia/Shanghai). **Open security finding, separate from page rendering.**

The read-only catalog investigation attributes all 17 `db:check` failures to the same combination: RLS is enabled, both `anon` and `authenticated` retain effective table-level `SELECT`, and the expected restrictive `tagad_deny_data_api` policy is not present in the required form. No permissive policy naming either role or `PUBLIC` directly was found on those tables.

These are confirmed isolation-control gaps, not proof of accessible rows over the Data API. The hosted API's exposed schemas and end-to-end row access were not verified. Keep this finding open for the database owner to review the hosted API configuration and the sources of the effective grants.

Remote development schema changes were applied separately from this repository. They are not represented as a deployable migration here and will not be reproduced by merging this PR. Reconcile the target schema, grants and migration history with the database owner before any environment change.
