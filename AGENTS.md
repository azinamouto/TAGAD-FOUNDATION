# Working on TAGAD

Read [the current mission](docs/overview.md) and [backend contract](backend/docs/GAD_SDD_BACKEND.md) first. The owner's 2026-12-17 clarification narrows the original proposal. Preserve the proposal and historical audits as evidence. Do not use old feature inventories, survey catalogs, or qualification fixtures to infer new product requirements.

- Build two workflows for Talibon. Collect aggregate male and female counts by barangay and reporting period, then visualize counts and percentages. Track GAD programs, plans, budgets, participation and accomplishments separately.
- Keep household surveys, CBMS catalogs and sector questionnaires out of setup, collection and dashboard calculations. No names, household profiles or map coordinates are required for counts.
- Preserve existing UI contracts. Keep scoped records private. Never substitute registry, participation or demo counts for population. Preserve missing submissions separately from confirmed zeros.
- Use the backend's SQL migrations as the database history. Run writes and workflow tests against disposable databases. Keep configured database checks read-only unless a change is explicitly requested. Never infer approval, invent statistics, or silently merge barangay identities.
- Update the contract and add regression tests when changing behavior. Check the working tree before editing and preserve unrelated changes.
