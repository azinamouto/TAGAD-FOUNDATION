# BUG-001 Data API isolation

## Development verification on 2026-12-14

**All 17 database findings cleared.** Before repair, 17 of 23 application tables had direct SELECT grants to both client roles and no required deny policy. The remaining six had the expected policy. The connection role owned all 23 tables.

Applied [the repair migration](../../supabase/migrations/20261214000001_reconcile_data_api.sql) directly in one transaction against the configured development database after isolated replay. No business records, migration ledger entries, default privileges or unrelated policies were changed. The updated db:check command found zero missing schema fields and zero isolation failures, including effective column privileges. The isolated runner also exercises a malformed existing policy, missing policy, and a PUBLIC column grant.

This verifies database controls for the configured development target. Hosted Data API exposure, production configuration and migration history still need independent verification. The existing remote development database has no recorded Supabase migration history for the direct repair. Reconcile the ledger before running automated migrations against it.

## Original finding on 2026-12-02

The read-only catalog investigation attributes all 17 `db:check` failures to the same combination: RLS is enabled, both `anon` and `authenticated` retain effective table-level `SELECT`, and the expected restrictive `tagad_deny_data_api` policy is not present in the required form. No permissive policy naming either role or `PUBLIC` directly was found on those tables.

These are confirmed isolation-control gaps, not proof of accessible rows over the Data API. The hosted API's exposed schemas and end-to-end row access were not verified. The original review requested a separate check of the hosted API configuration.

Earlier remote development schema changes were applied separately from this repository. They are not represented as a deployable migration here and will not be reproduced by merging this PR. Reconcile the target schema, grants and migration history with the database owner before any environment change.
