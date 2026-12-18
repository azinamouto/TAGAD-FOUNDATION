# Development Recovery Roadmap

**Audit Date:** 2026-10-16
**Current Branch:** `work/gad-sdd-scope-reduction`
**Baseline Commit:** `7b4feb6`

## Executive Summary

This roadmap prioritizes work based on audit findings. Critical security and data-integrity defects in uncommitted work should be committed immediately. WP03 (migration baseline) is blocked by schema drift and requires D10 operator inventory. WP04-WP14 are blocked by decision dependencies (D01-D13) and work package dependencies (WP03 gates WP04-WP14).

---

## Priority Categories

### P0 - Critical (Immediate Action Required)
- Uncommitted security/integrity corrections
- Schema drift (RevokedToken DDL)

### P1 - High (Next Priority After P0)
- WP03 - Migration and preservation baseline
- D02-D05 - Core decision gates

### P2 - Medium (After P1)
- WP04-WP06 - Model, personas, confidentiality
- D03-D09 - Remaining decision gates

### P3 - Low (After P2)
- WP07-WP12 - Encoding, monitoring, analytics, map, reports, workflow
- WP13-WP14 - Operational qualification, training

### DEFER - Not in Current Scope
- Comprehensive CBMS expansion
- Public portal enhancements
- General-purpose table builder expansion
- Household survey expansion (pending D04/D05)

---

## Immediate Actions (No Decisions Required)

### Action 1: Commit Uncommitted PR #42 Work

**Priority:** P0 (Critical)
**Effort:** Low (1-2 hours)
**Risk:** Low (policy-independent fixes)

**What to Commit:**
- Dashboard rate limiting (120 req/60s per IP)
- Dashboard payload validation (prevents misleading zeros)
- Registry PDF strict mode (prevents memory fallback)
- Beneficiary XLSX strict mode
- Public service 503 errors (programs, GAD plans, accomplishments, demographics)
- 5 new backend tests
- 1 new frontend browser test

**Files to Commit:**
- `backend/server/controllers/reportController.ts`
- `backend/server/middleware/rateLimiter.ts`
- `backend/server/routes/admin/index.ts`
- `backend/server/routes/dashboard.ts`
- `backend/server/services/AccomplishmentService.ts`
- `backend/server/services/BeneficiaryService.ts`
- `backend/server/services/GADPlanService.ts`
- `backend/server/services/ProgramService.ts`
- `backend/tests/beneficiaryReports.test.ts`
- `backend/tests/scopeReduction.test.ts`
- `frontend/src/pages/Dashboard.tsx`
- `frontend/tests/browser/scope-reduction.spec.ts`

**Expected Outcome:**
- 5 critical data-integrity issues resolved
- CodeQL rate-limiting findings addressed
- Test coverage improved
- No policy changes

**Verification:**
- Run backend tests (should pass)
- Run frontend tests (should pass)
- Run browser tests (should pass)
- Verify dashboard error state displays correctly

---

### Action 2: Add RevokedToken DDL to SQL Migrations

**Priority:** P0 (Critical)
**Effort:** Low (2-3 hours)
**Risk:** Low (additive change only)

**What to Add:**
- New migration file: `backend/supabase/migrations/20261016_add_revoked_token.sql`
- CREATE TABLE for `tagad_revoked_tokens`
- Indexes for token and userId
- Constraints matching Prisma model

**Prisma Model Reference:**
```prisma
model RevokedToken {
  id        String   @id @default(uuid()) @db.Uuid
  token     String   @unique @db.VarChar(500)
  userId    String   @map("user_id") @db.Uuid
  revokedAt DateTime @default(now()) @map("revoked_at")
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("tagad_revoked_tokens")
}
```

**Expected Outcome:**
- Schema drift resolved
- Fresh install from SQL-only migrations creates RevokedToken table
- Token revocation persistence works after restart

**Verification:**
- Replay SQL migrations chronologically
- Compare resulting schema to Prisma
- Verify no unexplained diff
- Test token revocation in isolated environment

---

## Short-Term Work (Requires D10)

### WP03 - Migration and Preservation Baseline

**Priority:** P1 (High)
**Effort:** Medium (1-2 weeks)
**Risk:** High (database changes)
**Dependencies:** D10 (operator inventory)

**Tasks:**
1. Add RevokedToken DDL (Action 2 above)
2. Change database CI to drift assertion mode
   - Remove `prisma db push` from CI
   - Add schema comparison step
   - Fail CI if Prisma and SQL differ
   - Generate schema fingerprint
3. Perform fresh install rehearsal
   - Set up disposable PostgreSQL instance
   - Replay all SQL migrations chronologically
   - Compare resulting schema to Prisma
   - Document any differences
4. Perform upgrade rehearsal
   - Start from previous schema version
   - Apply new migrations
   - Verify data integrity
   - Verify rollback capability
5. Create schema/row/object manifest
   - Inventory all tables, enums, constraints, grants
   - Record row counts
   - Record object references
6. Demonstrate restore procedure
   - Obtain authorized backup
   - Use synthetic or de-identified staging data
   - Prove restoration including MOV paths
   - Verify security state restoration
   - Measure RPO/RTO

**Deliverables:**
- Updated CI workflow (drift assertion)
- Fresh install verification report
- Upgrade verification report
- Schema/row/object manifest
- Restore procedure documentation
- Measured RPO/RTO

**Acceptance Criteria:**
- Fresh install and upgrade reach expected schema with no unexplained diff
- All retained rows/references reconcile
- Revocation persistence works after restart
- Restore procedure demonstrated in isolation

**Blockers:**
- D10 operator inventory
- Disposable PostgreSQL environment
- Approved representative data

---

## Medium-Term Work (Requires D02-D05)

### D02 - Personas, Scope, Account Designation

**Priority:** P1 (High)
**Effort:** Medium (1-2 weeks stakeholder consultation)
**Risk:** Medium (policy decisions)

**Tasks:**
1. Define six-persona capability matrix
   - System Administrator capabilities
   - GAD Focal Person capabilities
   - Department Encoder capabilities
   - Barangay Encoder capabilities
   - Viewer capabilities
   - Report Generator capabilities
2. Define scope intersection policy
   - Can one user hold multiple assignments?
   - How are office/barangay intersections handled?
3. Define credential/reset/session policy
   - Password requirements (length, complexity, rotation)
   - Reset workflow
   - Session timeout
   - Deactivation procedure
4. Define provisioning/deactivation workflow
   - Who provisions accounts?
   - Who deactivates accounts?
   - What review process?

**Deliverables:**
- Six-persona capability matrix document
- Scope intersection policy document
- Credential/reset/session policy document
- Provisioning/deactivation workflow document

**Acceptance Criteria:**
- All personas defined with explicit capabilities
- Scope intersection rules documented
- Credential policy approved
- Workflow approved

**Blocks:** WP05 (personas and scope)

---

### D03 - Data Dictionary

**Priority:** P1 (High)
**Effort:** Medium (2-3 weeks stakeholder consultation)
**Risk:** Medium (policy decisions)

**Tasks:**
1. Define sex/gender concepts and categories
   - Male/female and other applicable categories
   - Unknown/refused handling
   - Separate sex/gender concepts if approved
2. Define age bands and reference date
   - Age-band version and boundaries
   - Age reference date
   - Unknown age handling
3. Define sectors and overlapping membership
   - Approved sector list
   - Multi-sector membership rules
   - Overlapping group handling
4. Define beneficiary types
   - Distinct type definition
   - Type vs sector distinction
5. Define GAD indicators
   - Approved indicator list
   - Formulas and denominators
   - Source population
   - Update frequency

**Deliverables:**
- Sex/gender category definitions
- Age-band definitions
- Sector dictionary
- Beneficiary type definitions
- GAD indicator dictionary

**Acceptance Criteria:**
- All categories defined with approval
- Unknown/refused handling specified
- Overlap rules documented
- Indicators fully specified

**Blocks:** WP04 (model), WP07 (encoding), WP09 (analytics)

---

### D04 - Monitoring Grain and Linkage

**Priority:** P1 (High)
**Effort:** Medium (1-2 weeks stakeholder consultation)
**Risk:** Medium (policy decisions)

**Tasks:**
1. Define service event model
   - Activity date/range
   - Activity location/barangay
   - Service type classification
2. Define participation tracking rules
   - Unique beneficiaries vs attendance
   - Repeat participation handling
   - Episode key definition
3. Define counting semantics
   - How to count attendance
   - How to count unique people
   - How to handle repeat visits
4. Define correction history policy
   - How to handle corrections
   - How to preserve reported history
   - Revision tracking

**Deliverables:**
- Service event model specification
- Participation tracking rules
- Counting semantics document
- Correction history policy

**Acceptance Criteria:**
- Service event model approved
- Participation rules defined
- Counting semantics agreed
- Correction policy approved

**Blocks:** WP04 (model), WP07 (encoding), WP08 (monitoring), WP09 (analytics), WP12 (workflow)

---

### D05 - Confidentiality and Privacy

**Priority:** P1 (High)
**Effort:** High (2-4 weeks including DPO review)
**Risk:** High (legal compliance)

**Tasks:**
1. DPO assessment and approval
   - Data Privacy Act compliance review
   - Minimum field collection
   - Processing basis
   - Notices and consent
2. Define sensitive service classification
   - WCPD/VAWC workflow (aggregate-only vs restricted detail)
   - Health-service confidentiality
   - DRR confidentiality
3. Define release rules
   - Minimum-field schemas
   - Aggregate release rules
   - Suppression rules (complementary cells)
   - Public vs internal audience
4. Define retention and incident procedures
   - Retention policy
   - Legal holds
   - Disposal procedures
   - Subject requests
   - Incident response

**Deliverables:**
- DPO-approved privacy assessment
- Sensitive service classification
- Release rules document
- Retention and incident procedures

**Acceptance Criteria:**
- DPO assessment approved
- Classification scheme approved
- Release rules approved
- Retention policy approved

**Blocks:** WP06 (confidentiality), WP08 (monitoring), WP10 (map)

---

## Medium-Term Work Packages (After D02-D05)

### WP04 - Additive Scoped GAD Data Model

**Priority:** P2 (Medium)
**Effort:** High (3-4 weeks)
**Dependencies:** WP03, D02-D05, D08

**Tasks:**
1. Add approved category fields
   - Sex/gender categories
   - Age-band fields
   - Sector reference table
   - Beneficiary type field
2. Add service activity model
   - ServiceActivity table
   - Activity date/location
   - Service type classification
3. Add participation model
   - Participation table
   - Episode/repeat key
   - Cancellation rules
4. Add missingness metadata
   - Observation status fields
   - Source/version metadata
5. Implement staged backfill
   - Version source-to-target mappings
   - Idempotent batches
   - Quarantine unresolved codes

**Deliverables:**
- Additive migration scripts
- Updated Prisma schema
- Backfill procedures
- Compatibility adapters

**Acceptance Criteria:**
- Old IDs and reported totals retained
- Unknowns remain explicit
- Backfill preserves originals
- Migration replay succeeds

---

### WP05 - Six Personas and Scope Policy

**Priority:** P2 (Medium)
**Effort:** High (3-4 weeks)
**Dependencies:** WP02, WP04, D02, D05

**Tasks:**
1. Implement capability-and-scope policy
   - Capability assignments
   - Scope definitions
   - Explicit ownership checks
2. Implement account assignment UI
   - Persona selection
   - Scope configuration
   - Assignment review
3. Implement deactivation/session handling
   - Account deactivation
   - Session termination
   - Recovery procedure
4. Implement deny missing/unresolved scope
   - Default deny policy
   - Unresolved scope handling
   - Queue for missing ownership

**Deliverables:**
- Updated auth middleware
- Capability service
- Account assignment UI
- Session management updates

**Acceptance Criteria:**
- Department/barangay users confined across all paths
- Viewer/report generator do not inherit admin
- Privileged confidentiality policy explicit
- Missing assignments denied

---

### WP06 - Confidentiality and Publication Controls

**Priority:** P2 (Medium)
**Effort:** High (3-4 weeks)
**Dependencies:** WP05, D05

**Tasks:**
1. Implement minimum-field schemas
   - Response allowlists
   - Field-level controls
2. Implement sensitive capability checks
   - Restricted data access
   - Capability enforcement
3. Implement aggregate release/suppression rules
   - Small-cell protection
   - Complementary filter protection
   - Suppression thresholds
4. Implement audit of detail/exports
   - Sensitive read logging
   - Export logging
   - Audit review UI
5. Implement attachment controls
   - Attachment classification
   - Access controls
   - Retention metadata

**Deliverables:**
- Response allowlist middleware
- Suppression service
- Audit enhancements
- Attachment classification service

**Acceptance Criteria:**
- Approved WCPD/VAWC collection enforced
- Restricted data cannot leak via metadata/logs
- Publication policy applies to every output
- Audit trail for sensitive reads/exports

---

## Long-Term Work (After D03-D09)

### WP07 - GAD Encoding and Import Workflow

**Priority:** P3 (Low)
**Effort:** High (4-5 weeks)
**Dependencies:** WP04, WP05, WP06, D03, D04, D08

**Tasks:**
1. Implement approved GAD form templates
   - Training/capacity development form
   - Livelihood/employment form
   - Health/social welfare form
   - WCPD/VAWC form
   - Other category forms
2. Implement authoritative code selections
   - Code/version management
   - Dropdown selectors
   - Validation
3. Implement dated age/type/category fields
   - Age reference date
   - Type vs sector distinction
4. Implement form/import parity
   - Shared validators
   - Preview errors
   - Retry handling
5. Implement batch provenance and retry
   - Provenance tracking
   - Retry mechanisms
   - Correction queue

**Deliverables:**
- GAD form templates
- Shared validation service
- Import preview enhancements
- Provenance tracking updates

**Acceptance Criteria:**
- All required fields round-trip
- Approved source mappings present
- Invalid/ambiguous values rejected
- Transactional rollback works

---

### WP08 - Service Activity and Participation Monitoring

**Priority:** P3 (Low)
**Effort:** High (4-5 weeks)
**Dependencies:** WP07, D04, D05

**Tasks:**
1. Implement service activity capture
   - Activity date/range
   - Location/barangay
   - Service type
2. Implement individual/aggregate outcome entry
   - Unique-person counts
   - Attendance counts
   - Aggregate sources
3. Implement source-based reconciliation
   - Repeat attendance handling
   - Multi-activity cases
   - Cross-office cases
4. Implement correction history
   - Versioned records
   - Correction lineage
   - Historical total preservation

**Deliverables:**
- Service activity API
- Participation ledger service
- Reconciliation service
- Correction history UI

**Acceptance Criteria:**
- Each approved service category supported
- Repeated attendance not masquerading as distinct
- Program targets/participation/expenditure separate
- Historical manual totals labeled

---

### WP09 - Consistent Analytics and Data Quality

**Priority:** P3 (Low)
**Effort:** High (4-5 weeks)
**Dependencies:** WP07, WP08, D03, D04, D11

**Tasks:**
1. Implement shared filter and grain contract
   - Metric/indicator contract
   - Dataset/version
   - Period/sex/age/barangay/sector
2. Implement period/snapshot semantics
   - Period definitions
   - Snapshot generation
   - Version tracking
3. Implement age bands
   - Age-band aggregation
   - Boundary handling
   - Unknown age handling
4. Implement trend comparison
   - Year-over-year comparison
   - Changed methodology flagging
   - Missing history handling
5. Implement approved gap measures
   - Gap formulas
   - Denominators
   - Limitations documentation
6. Implement data quality/freshness indicators
   - Freshness metrics
   - Coverage indicators
   - Data quality status
7. Implement no-data states
   - Zero vs missing distinction
   - Suppressed vs unavailable
   - Explicit unavailable state

**Deliverables:**
- Shared query service
- Age-band aggregation
- Trend comparison UI
- Data quality indicators
- No-data state handling

**Acceptance Criteria:**
- Charts/tables match approved fixtures
- Current registry not labeled population
- Changed definitions flagged
- Targets met at agreed scale

---

### WP10 - Interactive Barangay Map (S01)

**Priority:** P3 (Low) - Can run in parallel with WP09
**Effort:** High (4-5 weeks)
**Dependencies:** WP06, WP09, D05, D07, D11

**Tasks:**
1. Implement verified source ingestion
   - Boundary source validation
   - Versioning
   - Checksum verification
2. Implement stable-ID metric joins
   - Barangay key joins
   - Privacy-safe metric aggregation
3. Implement interactive map client
   - Map library evaluation and selection
   - Pan/zoom controls
   - Keyboard-selectable barangay
   - Legend
   - Male/female comparison
4. Implement synchronized comparison table
   - Accessible table
   - Synchronized with map
   - Explicit missing/suppressed state

**Deliverables:**
- Map library integration
- Interactive map component
- Synchronized table
- Source validation service

**Acceptance Criteria:**
- Approved 25-barangay coverage
- Correctly rendered boundaries
- Selectable male/female statistics
- Source/legend/status display
- Unlocated values explicit

**Note:** Does not depend on WP09 completion. Can proceed in parallel after WP06.

---

### WP11 - Reports and Reproducible Exports

**Priority:** P3 (Low)
**Effort:** High (4-5 weeks)
**Dependencies:** WP06, WP09, D06, D09

**Tasks:**
1. Implement approved GPB/GAR templates
   - Template parameter/preview UI
   - Template version metadata
   - Official formatting validation
2. Implement sector/barangay/M&E/planning reports
   - Parameterized report generation
   - Template catalog
3. Implement complete-result pagination
   - Full-volume delivery
   - Page-through mechanism
4. Implement snapshot provenance
   - Source versions
   - Scope/period/filters
   - Generation time
   - Authorized actor
5. Implement export audit
   - Recipient scope
   - Actor
   - Source versions
   - Generation time
6. Implement shared suppression
   - Small-cell protection
   - Complementary filter protection
   - Suppression rules

**Deliverables:**
- Template catalog UI
- Report generation service
- Pagination mechanism
- Export audit service
- Suppression service

**Acceptance Criteria:**
- Template fields/totals reconcile to dashboard
- XLSX/PDF content valid
- No invented narrative/status
- Permitted report generators export without CRUD
- Full-volume pagination works

**Note:** Does not depend on WP10 (map) completion.

---

### WP12 - GAD Workflow and Planning Integration

**Priority:** P3 (Low)
**Effort:** High (4-5 weeks)
**Dependencies:** WP08, WP11, D04, D06, D09

**Tasks:**
1. Validate budget/scoring rules
   - Compare against supplied authority
   - Validate HGDG/budget rules
   - Document rule versions
2. Link statistics to gender issues/plans
   - Statistical-to-issues linkage
   - Evidence-based planning
3. Enforce approved transitions
   - State machine enforcement
   - Transition validation
   - Edit bypass prevention
4. Implement correction/revision handling
   - Revision tracking
   - Correction lineage
   - Report lineage
5. Implement automatic official submission prevention
   - Manual submission only
   - No automatic official status

**Deliverables:**
- Rule validation service
- Planning linkage service
- Workflow enforcement
- Revision tracking UI

**Acceptance Criteria:**
- Authorized chain reproducible and auditable
- Prohibited transition/edit bypass fails
- Plan/report uses traceable evidence
- Missing evidence flagged

---

## Final Work (Requires D10-D13)

### WP13 - Operational Qualification and Pilot

**Priority:** P3 (Low)
**Effort:** High (6-8 weeks)
**Dependencies:** WP02-WP12, WP10 (if included), D10-D12

**Tasks:**
1. Verify current migrations/grants/private storage
   - Migration replay in production
   - Grant verification
   - Private bucket verification
2. Backup and database+MOV restoration
   - Backup procedure verification
   - Restore procedure verification
   - MOV path restoration
   - Security state restoration
3. Privacy-safe telemetry
   - Implement telemetry
   - Ensure privacy-safe
   - Data-quality error tracking
4. Performance/accessibility
   - Load testing
   - Accessibility testing
   - Support runbook verification
5. Run selected-office/barangay pilot
   - Pilot cohort designation
   - Pilot execution
   - Defect fixing
6. Fix evidenced defects
   - Address pilot findings
   - Verify fixes

**Deliverables:**
- Migration qualification report
- Backup/restore report
- Performance report
- Accessibility report
- Pilot report
- Defect log

**Acceptance Criteria:**
- No unresolved critical disclosure/data-integrity issues
- Measured recovery/latency meet targets
- Pilot users validate accuracy/usability
- Defects and acceptance recorded

---

### WP14 - Training, Rollout and Sustainability

**Priority:** P3 (Low)
**Effort:** High (8-10 weeks)
**Dependencies:** WP13, S01, D12, D13

**Tasks:**
1. Create user guides/templates
   - User documentation
   - Training materials
   - Quick reference guides
2. Execute training
   - Training schedule
   - Training execution
   - Proficiency measurement
3. Implement phased rollout
   - Rollout plan
   - Phased deployment
   - Support during rollout
4. Establish support/maintenance plan
   - Support procedures
   - Maintenance schedule
   - Escalation process
5. Implement release checklist
   - Pre-release checklist
   - Post-release verification
6. Measure outcomes
   - Baseline metrics
   - Post-rollout metrics
   - Effectiveness assessment

**Deliverables:**
- User guides
- Training materials
- Training records
- Support documentation
- Maintenance plan
- Outcome report

**Acceptance Criteria:**
- Training materials delivered
- Training executed and proficiency measured
- Support plan established
- Outcomes measured and documented
- S01 completion required before total delivery declared

---

## Work That Should Proceed Immediately

### No Dependencies Required

1. **Commit Uncommitted PR #42 Work** (P0)
   - 5 critical data-integrity fixes
   - No policy dependencies
   - Should be committed immediately

2. **Add RevokedToken DDL** (P0)
   - Critical schema drift fix
   - No policy dependencies
   - Should be committed immediately

### Requires D10 Only

3. **WP03 - Migration Baseline** (P1)
   - Requires D10 operator inventory
   - Technical work only after D10
   - No other dependencies

---

## Work Blocked by D02-D05

### Cannot Proceed Without Decisions

- **WP04** - Blocked by D02-D05, D08
- **WP05** - Blocked by D02, D05
- **WP06** - Blocked by D05

**Recommendation:** Prioritize D02-D05 stakeholder consultations to unblock WP04-WP06.

---

## Work Blocked by D03-D09

### Cannot Proceed Without Decisions

- **WP07** - Blocked by D03, D04, D08
- **WP08** - Blocked by D04, D05
- **WP09** - Blocked by D03, D04, D11
- **WP10** - Blocked by D05, D07, D11
- **WP11** - Blocked by D06, D09
- **WP12** - Blocked by D04, D06, D09

**Recommendation:** After D02-D05, prioritize D03-D09 to unblock WP07-WP12.

---

## Work That Should Remain Deferred

### Outside Current Authorized Scope

1. **Comprehensive CBMS Expansion**
   - Full 69-table CBMS workflow
   - Household survey expansion
   - General-purpose table builder expansion
   - Rationale: Outside GAD-SDD scope, deferred per realignment

2. **Public Portal Enhancements**
   - New public feedback features
   - Enhanced public statistical browsing
   - Public map publication
   - Rationale: Not explicit in proposal, requires D05/D07/D09

3. **Household Survey Expansion**
   - Active household survey workflow
   - Household-based person matching
   - Rationale: Requires D04/D05 approval, privacy risks

4. **AI Features**
   - Any AI-powered features
   - Rationale: Not in proposal, outside scope

---

## Work That Should Not Be Implemented

### Based on Audit Findings

1. **Fabricated Report Content**
   - Already addressed in uncommitted work
   - Should not be re-introduced

2. **Memory Fallback on Database Failure**
   - Already addressed in uncommitted work
   - Should not be re-introduced

3. **Missing Dashboard Actor**
   - Already addressed in uncommitted work
   - Should not be re-introduced

4. **SUPER_ADMIN Bypass**
   - Should be removed or documented with D02 approval
   - Should not remain without stakeholder decision

5. **Validation Inconsistency**
   - Already addressed in uncommitted work
   - Should not be re-introduced

---

## Recommended Next Development PR

### PR #43 - Security and Integrity Corrections

**Branch:** Create from `work/gad-sdd-scope-reduction`
**Title:** fix: commit policy-independent security and integrity corrections
**Content:**
- Commit all 12 uncommitted files
- Add RevokedToken DDL migration
- Update database CI to drift assertion (optional, can be separate PR)

**Rationale:**
- Addresses 5 critical data-integrity issues
- Addresses CodeQL rate-limiting findings
- Resolves schema drift
- No policy dependencies
- Should be highest priority

**After PR #43:**
- Create PR #44 for WP03 (requires D10)
- Await D02-D05 decisions before WP04-WP06
- Await D03-D09 decisions before WP07-WP12

---

## Conclusion

The recovery roadmap prioritizes immediate security/integrity fixes (P0), followed by migration baseline (P1), then decision-dependent work (P2-P3). The critical path is:

1. Commit uncommitted work (P0)
2. Add RevokedToken DDL (P0)
3. Resolve D10 (operator inventory)
4. Execute WP03 (migration baseline)
5. Resolve D02-D05 (core decisions)
6. Execute WP04-WP06 (model, personas, confidentiality)
7. Resolve D03-D09 (remaining decisions)
8. Execute WP07-WP12 (encoding through workflow)
9. Resolve D10-D13 (operations, pilot, sustainability)
10. Execute WP13-WP14 (qualification, training)

No work should proceed without the required decision dependencies. All policy-dependent work requires stakeholder approval before implementation.
