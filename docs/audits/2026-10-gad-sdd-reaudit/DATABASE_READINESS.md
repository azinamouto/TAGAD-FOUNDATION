# Database Readiness Assessment

**Audit Date:** 2026-10-16
**Baseline Commit:** `7b4feb6`
**Current Branch:** `work/gad-sdd-scope-reduction`
**Context:** Evaluate Prisma, SQL migrations, Supabase integration for WP03 readiness

## Executive Summary

The database layer has a significant schema drift concern: `RevokedToken` model exists in Prisma but has no corresponding DDL in checked-in SQL migrations. Database CI uses `prisma db push` after SQL replay, which can conceal drift. No migration baseline or fresh/upgrade rehearsal has been performed in an isolated environment. WP03 (migration and preservation baseline) is **NOT READY** until these issues are resolved.

---

## Schema-to-Migration Consistency

### Prisma Schema

**Location:** `backend/prisma/schema.prisma`
**Version:** Blueprint V2
**Datasource:** PostgreSQL with Supabase

**Key Models:**
- Organizational: Office, Barangay, Household
- Users: User, RevokedToken
- Beneficiaries: Beneficiary
- GAD Monitoring: Program, GADPlan, GADPlanItem, GADAccomplishment
- Statistical: StatisticalDataset, StatisticalIndicator, StatisticalDimension, StatisticalObservation, TableDimensionBinding
- Audit: AuditLog
- Attachments: MOVAttachment
- Feedback: CitizenFeedback

**Enums:**
- Role: SUPER_ADMIN, ADMIN, ENCODER, VIEWER (4 values)
- Sex: MALE, FEMALE (binary)
- GADPlanStatus: DRAFT, SUBMITTED, APPROVED, REVISED
- ProgramStatus: DRAFT, ACTIVE, COMPLETED, CANCELLED

### SQL Migrations

**Location:** `backend/supabase/migrations/`
**Count:** 8 migration files

**Migration List:**
1. `20260824000001_sprint1_foundation.sql` - Sprint 1 foundation, system core
2. `20260824000002_canonical_domain_model.sql` - Canonical domain model
3. `20260831000001_add_super_admin_role.sql` - Add SUPER_ADMIN role
4. `20260831000002_statistical_domain.sql` - Statistical domain
5. `20260831000003_table_dimension_bindings.sql` - Table dimension bindings
6. `20260914141827_deny_tagad_data_api_access.sql` - Deny Supabase Data API access
7. `20260914230700_barangay_geography.sql` - Barangay geography (GeoJSON)
8. `20260916041906_feedback_review.sql` - Feedback review

### Schema Drift Findings

**F07 - RevokedToken Missing from SQL Migrations:**
- Prisma schema includes `RevokedToken` model (line 528)
- No DDL for `tagad_revoked_tokens` table found in any checked-in SQL migration
- TokenRevocationService exists and uses RevokedToken model
- This is a confirmed schema drift issue

**Impact:**
- Fresh install from SQL-only migrations would not create RevokedToken table
- `prisma db push` after SQL replay conceals this drift
- Token revocation functionality would fail in SQL-only deployment
- Database CI passes but does not prove migration completeness

**Evidence:**
```bash
grep -r "RevokedToken\|revoked_token" backend/supabase/migrations/
# Result: No matches found

grep "RevokedToken" backend/prisma/schema.prisma
# Result: 2 matches (model definition and relation)
```

**Classification:** CRITICAL
- Schema drift prevents reliable migration
- Token revocation functionality at risk
- CI does not detect this drift

---

## Reproducible Migrations

### Current CI Behavior

**Location:** `.github/workflows/database-ci.yml`

**Process:**
1. Apply SQL migrations in chronological order
2. Run `prisma db push` to sync Prisma schema
3. `db push` can conceal drift by auto-generating missing DDL

**Problem:**
- `db push` is not a non-mutating drift assertion
- Successful CI does not prove migration completeness
- Drift is repaired automatically rather than flagged

**Assessment:**
- CI passes but does not validate migration correctness
- Fresh install and upgrade paths not independently verified
- No schema fingerprinting or comparison

**Classification:** NOT READY
- CI does not qualify migration reproducibility
- Requires non-mutating drift assertion
- Requires fresh/upgrade rehearsal in isolated environment

---

## Referential Integrity

### Foreign Key Relationships

**Established Relationships:**
- Office → Users, Beneficiaries, Programs, GADPlans
- Barangay → Households, Beneficiaries, Users, StatisticalObservations
- Household → Beneficiaries
- User → AuditLogs, RevokedTokens
- Program → GADAccomplishments
- GADPlan → GADPlanItems
- GADPlanItem → GADAccomplishments
- StatisticalDataset → StatisticalObservations
- StatisticalIndicator → StatisticalObservations
- User → StatisticalDatasets (importedBy)

**Cascading Deletes:**
- Program → GADAccomplishments (cascading)
- StatisticalDataset → StatisticalObservations (cascading)

**Risk Assessment:**
- Cascading deletes on program/dataset could lose historical results
- No migration should delete parent without preserving child data
- Proposed additive changes in realignment plan preserve relationships

**Classification:** APPROPRIATE
- Relationships are well-defined
- Cascading deletes are intentional for data lifecycle
- Future migrations must preserve historical data

---

## Historical Data Preservation

### Data Retention

**Existing Models:**
- AuditLog - before/after JSON snapshots
- StatisticalObservation - source provenance, status
- Beneficiary - isArchived flag (soft delete)
- Program - status transitions (DRAFT → ACTIVE → COMPLETED)
- GADPlan - status transitions (DRAFT → SUBMITTED → APPROVED → REVISED)

**Preservation Mechanisms:**
- Soft delete (isArchived) for beneficiaries
- Audit logs with before/after snapshots
- Status transitions for workflow tracking
- Provenance tracking for statistical data

**Assessment:**
- Preservation mechanisms exist and are appropriate
- No destructive data migration proposed
- Realignment plan emphasizes additive changes

**Classification:** APPROPRIATE
- Historical data preservation mechanisms are sound
- Future migrations must follow additive-only approach

---

## Source Provenance

### Statistical Data Provenance

**Models:**
- StatisticalDataset - importedBy (User), sourceFile, method, reportingYear, reportingPeriod
- StatisticalObservation - provenanceId, status, sourceMetadata
- StatisticalProvenance - agency, sourceDocument, sourceVersion, method, period, receivedDate, reviewer

**Assessment:**
- Provenance tracking is comprehensive
- Source agency, document, version, method are recorded
- Reviewer and received date are tracked
- Supports data quality and source verification

**Classification:** APPROPRIATE
- Provenance tracking exceeds proposal requirements
- Supports D08 source qualification

---

## GAD-Specific Schema Readiness

### Current Schema vs GAD Requirements

**Sex/Gender:**
- Current: Binary MALE/FEMALE enum
- Requirement: Approved categories, unknown/refused handling
- Gap: Missing category expansion (D03)

**Age:**
- Current: Age integer, optional birthdate
- Requirement: Age-band definitions, reference date
- Gap: Missing age-band model (D03)

**Sector:**
- Current: Single string field
- Requirement: Controlled dictionary, multi-sector membership
- Gap: Missing sector reference table (D03)

**Service Participation:**
- Current: No beneficiary-to-service relation
- Requirement: Service activity and participation model
- Gap: Missing ServiceActivity, Participation models (D04)

**Geography:**
- Current: Nullable point/boundary, source/verified flags
- Requirement: Verified 25-barangay boundaries
- Gap: Missing verified boundary source (D07)

**Classification:** NOT READY
- Schema requires additive changes for GAD-specific models
- Depends on D03, D04, D07 decisions
- WP04 will implement these changes

---

## CBMS Dependencies

### Statistical Domain

**Status:** Fully implemented
- 69-table catalog infrastructure
- Generic statistical models (Dataset, Indicator, Dimension, Observation)
- Table dimension bindings
- CSV ingestion for statistical data

**Assessment:**
- Statistical infrastructure is GAD-relevant
- Can support approved GAD indicator subset
- No CBMS-specific tables require removal
- Retained for D08-approved GAD subset

**Classification:** APPROPRIATE
- Statistical infrastructure is valuable for GAD
- No CBMS removal required
- Curated GAD subset under D08

---

## Backup and Recovery Assumptions

### Current State

**Documentation:**
- `backend/docs/backup-and-recovery.md` - Historical runbook
- Describes backup procedures and recovery steps

**Assessment:**
- Documentation exists but not verified against current deployment
- No evidence of current backup/restore testing
- RPO/RTO not measured
- Supabase backup/PITR capabilities not verified

**Classification:** UNVERIFIED
- Backup/recovery procedures not qualified
- Requires D10 operator inventory
- Requires isolated environment testing (WP13)

---

## Data Classification

### Current Classification

**Models with Sensitive Data:**
- Beneficiary - firstName, lastName, contact, address
- User - email (though not PII in this context)
- AuditLog - before/after JSON may contain PII
- MOVAttachment - File attachments may contain sensitive documents

**Classification Mechanisms:**
- PII key filtering in logs
- Sensitive key definitions
- MOV attachment scope controls
- No database-level classification

**Assessment:**
- Technical mechanisms exist
- No DPO-approved classification scheme
- No database-level row-level security for sensitive data
- Supabase RLS policy exists but only for historical tables

**Classification:** PARTIAL
- Mechanisms exist but not DPO-approved
- Requires D05 classification decision
- Requires WP06 implementation

---

## Privacy-Related Storage Concerns

### Current State

**PII Storage:**
- Beneficiary personal fields stored in plain text
- No encryption at rest for sensitive fields
- No field-level encryption

**Audit Logs:**
- AuditLog stores before/after JSON
- May contain PII in snapshot
- PII key filtering applied at log output, not storage

**Attachments:**
- MOV attachments stored in Supabase storage
- No classification metadata on attachments
- No retention policy

**Assessment:**
- Privacy mechanisms are partial
- No encryption at rest
- No DPO-approved retention policy
- Audit logs may contain PII in storage

**Classification:** NOT READY
- Requires D05 privacy assessment
- Requires encryption at rest if approved
- Requires retention policy implementation

---

## WP03 Readiness Assessment

### WP03 Requirements

**Objective:** Qualify deployable schema and recovery foundation

**Affected Files:**
- `backend/prisma/schema.prisma`
- `backend/supabase/migrations/`
- `.github/workflows/database-ci.yml`
- `backend/scripts/run-qualification.mjs`
- Backup/audit runbooks

**Expected Changes:**
- Reconcile Prisma/SQL including RevokedToken DDL
- Add reviewed additive migration where needed
- Replay/compare without repair-by-push
- Create schema/row/object manifest
- Restoration evidence

**Acceptance Criteria:**
- Fresh install and upgrade reach expected schema with no unexplained diff
- All retained rows/references reconcile
- Revocation persistence works after restart
- Restore procedure demonstrated in isolation

### Current Status

**Schema Drift:** CRITICAL ISSUE
- RevokedToken missing from SQL migrations
- Must add DDL before WP03 can proceed

**CI Process:** NOT READY
- CI uses `db push` which conceals drift
- Must implement non-mutating drift assertion
- Must implement schema fingerprinting

**Fresh/Upgrade Rehearsal:** NOT PERFORMED
- No isolated environment testing
- No fresh install verification
- No upgrade path verification

**Restore Evidence:** UNVERIFIED
- Historical runbooks exist
- No current deployment verification
- No RPO/RTO measurement

### Classification: NOT READY

**Blockers:**
1. RevokedToken DDL must be added to SQL migrations
2. CI must be changed to non-mutating drift assertion
3. Fresh install and upgrade must be rehearsed in isolated environment
4. Restore procedure must be demonstrated

**Dependencies:**
- D10 operator inventory
- Disposable PostgreSQL environment
- Approved representative data

**Recommendation:**
WP03 cannot proceed until:
1. RevokedToken DDL is added to migrations
2. CI is changed to drift assertion mode
3. Isolated environment is available
4. D10 operator inventory is complete

---

## Recommendations

### Immediate Actions (Before WP03)

1. **Add RevokedToken DDL to SQL Migrations**
   - Create new migration file
   - Add CREATE TABLE for tagad_revoked_tokens
   - Include indexes and constraints matching Prisma model
   - Add to migration sequence

2. **Change Database CI to Drift Assertion**
   - Remove `prisma db push` from CI
   - Add schema comparison step
   - Fail CI if Prisma and SQL differ
   - Generate schema fingerprint

3. **Perform Fresh Install Rehearsal**
   - Set up disposable PostgreSQL instance
   - Replay all SQL migrations chronologically
   - Compare resulting schema to Prisma
   - Document any differences

4. **Perform Upgrade Rehearsal**
   - Start from previous schema version
   - Apply new migrations
   - Verify data integrity
   - Verify rollback capability

### WP03 Execution Plan

1. **Inventory and Baseline**
   - Replay checked-in SQL without `db push`
   - Compare to intended Prisma schema
   - Record migration ledger
   - Record schema fingerprints
   - Record row counts and object references

2. **Schema Reconciliation**
   - Add RevokedToken DDL
   - Add any other missing DDL discovered
   - Verify all tables, enums, constraints, grants
   - Ensure no unexplained diff

3. **Snapshot and Restore Rehearsal**
   - Obtain authorized backup
   - Use synthetic or de-identified staging data
   - Prove restoration including MOV paths
   - Verify security state restoration
   - Measure RPO/RTO

4. **Revocation Persistence Test**
   - Revoke a token
   - Restart application
   - Verify revocation persists
   - Verify token remains invalid

### Future Work (WP04+)

1. **Additive GAD Model Changes**
   - Add approved category fields
   - Add service activity/participation models
   - Add age-band versioning
   - Preserve original values

2. **Data Privacy Enhancements**
   - Implement field-level encryption if approved
   - Implement retention policy
   - Implement audit log retention
   - Implement attachment classification

3. **Performance Optimization**
   - Add indexes for common queries
   - Optimize statistical observation queries
   - Partition large tables if needed

---

## Conclusion

The database layer has a **CRITICAL schema drift issue** (RevokedToken missing from SQL migrations) and **CI does not qualify migration reproducibility**. WP03 is **NOT READY** until these issues are resolved.

The schema foundation is sound for GAD-SDD purposes, but:
- Schema drift must be corrected
- CI must be changed to drift assertion
- Fresh/upgrade rehearsal must be performed
- Restore procedure must be verified

Historical data preservation mechanisms are appropriate. Statistical infrastructure is GAD-relevant. Privacy mechanisms are partial and require D05 approval.

**Recommendation:** Resolve RevokedToken drift and CI process before attempting WP03. WP03 requires isolated environment testing and D10 operator inventory.
