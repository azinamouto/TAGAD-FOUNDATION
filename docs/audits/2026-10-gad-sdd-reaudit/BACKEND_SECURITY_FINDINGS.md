# Backend Integrity and Security Findings

**Audit Date:** 2026-10-16
**Baseline Commit:** `7b4feb6` (docs: record scope reduction verification and remaining decision gates)
**Current Branch:** `work/gad-sdd-scope-reduction`
**Context:** Audit of specific defects identified during interrupted PR #42 review

## Summary of PR #42 Interrupted Review Findings

The following issues were identified during the PR #42 review and addressed in uncommitted working tree changes:

1. **Missing dashboard data displayed as zero** - Dashboard renders incomplete payloads as zero metrics
2. **Registry PDF succeeding after database query failure** - PDF generation uses memory fallback on database failure
3. **Public demographics returning sample totals during outages** - Public services return fallback data during database outages
4. **Anonymous accomplishments response exposing identifying text** - Public accomplishments may expose identifying information
5. **High-severity CodeQL rate-limiting findings** - Dashboard endpoints lack rate limiting

## Detailed Finding Status

### Finding 1: Missing Dashboard Data Displayed as Zero

**Issue:** Dashboard displays incomplete payloads as zero metrics, misleading users about data availability.

**Status:** PARTIALLY FIXED (in uncommitted work)

**Committed State (7b4feb6):**
- `frontend/src/pages/Dashboard.tsx` - No payload validation
- Missing metrics default to zero: `Number(summary?.totalBeneficiaries ?? 0)`
- No distinction between missing data and zero counts
- No error state for incomplete data

**Uncommitted Work:**
- Added cleanup handler for fetch requests
- Validates complete dashboard payload before rendering
- Checks for required metrics: totalBeneficiaries, totalMale, totalFemale, totalPrograms, totalBudgetAllocated, totalBudgetUsed
- Validates required arrays: byBarangay, recentBeneficiaries
- Shows error state "Failed to load analytics" for incomplete data
- Removed zero defaults, uses actual values only

**File:** `frontend/src/pages/Dashboard.tsx`
**Lines Changed:** ~15 lines added for validation and cleanup

**Verification:**
- Frontend test added: `frontend/tests/browser/scope-reduction.spec.ts`
- Test validates incomplete payload shows error state
- Test confirms no "Registered Records" displayed for incomplete data

**Classification:** PARTIALLY FIXED
- Frontend validation fixed
- Backend still needs to return 503 for database failures (addressed in Finding 3)
- Backend actor omission still needs fix (addressed in Finding 5)

**Recommendation:** Commit uncommitted work. This is a critical data-integrity fix.

---

### Finding 2: Registry PDF Succeeding After Database Query Failure

**Issue:** Registry PDF generation succeeds after database query failure by using in-memory data, compromising data integrity.

**Status:** FIXED (in uncommitted work)

**Committed State (7b4feb6):**
- `backend/server/controllers/reportController.ts` - `getBeneficiariesPDF` function
- `BeneficiaryService.getBeneficiaries` called without strict mode
- On database failure, service returns memory fallback (`MEMORY_BENEFICIARIES`)
- PDF generates successfully with memory data
- No indication to user that data is from fallback

**Uncommitted Work:**
- Added `strict: true` option to `BeneficiaryService.getBeneficiaries` call
- `BeneficiaryService.getBeneficiaries` now accepts options parameter
- When strict mode enabled and database disconnected, throws `AppError('Registry source unavailable', 503, 'DATA_UNAVAILABLE')`
- PDF generation fails with 503 instead of succeeding with memory data
- Improved error handling using `sendError` helper

**File:** `backend/server/controllers/reportController.ts`
**Lines Changed:** ~10 lines

**Related Files:**
- `backend/server/services/BeneficiaryService.ts` - Added strict mode logic (3 locations)
- `backend/tests/beneficiaryReports.test.ts` - Updated test to verify strict mode

**Verification:**
- Backend test added: `backend/tests/scopeReduction.test.ts`
- Test: "review: registry PDF rejects absent data source rather than exporting memory"
- Test validates 503 response on database failure
- Test validates no PDF content-type header on error

**Classification:** FIXED
- Strict mode prevents memory fallback
- 503 error correctly indicates unavailable state
- Test coverage added

**Recommendation:** Commit uncommitted work. This is a critical data-integrity fix.

---

### Finding 3: Public Demographics Returning Sample Totals During Outages

**Issue:** Public demographics endpoint returns sample/fallback data during database outages, misleading users about data availability.

**Status:** FIXED (in uncommitted work)

**Committed State (7b4feb6):**
- `backend/server/services/BeneficiaryService.ts` - `getDemographicsAggregates` function
- On database failure, calls `getFallbackDemographicsData(params?.year, params?.barangayId)`
- Returns synthetic demographic totals
- No indication to user that data is from fallback

**Uncommitted Work:**
- Removed fallback data calls
- On database failure, throws `AppError('Demographic data unavailable', 503, 'DATA_UNAVAILABLE')`
- Applies to both `isDatabaseConnected()` check and catch block
- Consistent 503 behavior across all public services

**File:** `backend/server/services/BeneficiaryService.ts`
**Lines Changed:** ~4 lines (2 fallback calls replaced with throws)

**Related Files:**
- Similar fixes applied to:
  - `backend/server/services/ProgramService.ts` - `getPublicPrograms`
  - `backend/server/services/GADPlanService.ts` - `getPublicGADPlans`
  - `backend/server/services/AccomplishmentService.ts` - `getPublicAccomplishments`

**Verification:**
- Backend test added: `backend/tests/scopeReduction.test.ts`
- Test: "review: public demographics outage cannot produce sample statistical totals"
- Test validates 503 response on database failure
- Test validates response.data is undefined on error
- Test covers both connected and disconnected states

**Classification:** FIXED
- All public services now throw 503 on database failure
- No more fallback data
- Consistent unavailable state

**Recommendation:** Commit uncommitted work. This is a critical data-integrity fix.

---

### Finding 4: Anonymous Accomplishments Response Exposing Identifying Text

**Issue:** Public accomplishments endpoint may expose identifying text in outputSummary field.

**Status:** STILL PRESENT (requires D05 decision)

**Committed State (7b4feb6):**
- `backend/server/services/AccomplishmentService.ts` - `getPublicAccomplishments` function
- Returns `outputSummary` field directly from database
- No PII filtering on outputSummary
- Anonymous access can read free-text summaries

**Uncommitted Work:**
- No changes to outputSummary field
- Only removed fallback data (addressed in Finding 3)
- Public service still returns outputSummary without sanitization

**File:** `backend/server/services/AccomplishmentService.ts`
**Status:** UNCHANGED for this specific issue

**Assessment:**
- The uncommitted work does not address PII exposure in outputSummary
- This is a policy decision (D05) about what public data should contain
- PII sanitizer middleware exists but not applied to this endpoint
- Requires DPO approval on public data classification

**Classification:** STILL PRESENT
- Requires D05 decision on public data classification
- Requires DPO approval on what fields can be public
- Not a technical fix alone

**Recommendation:** Defer to D05. The uncommitted work correctly focused on fallback data removal, not field classification. PII exposure requires policy decision before technical implementation.

---

### Finding 5: High-Severity CodeQL Rate-Limiting Findings

**Issue:** Dashboard endpoints lack rate limiting, identified as high-severity by CodeQL.

**Status:** FIXED (in uncommitted work)

**Committed State (7b4feb6):**
- `backend/server/middleware/rateLimiter.ts` - Only auth endpoint rate limited
- `backend/server/routes/dashboard.ts` - No rate limiting
- `backend/server/routes/admin/index.ts` - No rate limiting on dashboard
- Dashboard endpoints vulnerable to abuse

**Uncommitted Work:**
- Added `dashboardReadRateLimiter` to `rateLimiter.ts`
- Configuration: 120 requests per 60 seconds per IP
- Shared budget across legacy and admin dashboard aliases
- Applied to `/api/dashboard` routes in `dashboard.ts`
- Applied to `/api/admin/dashboard` in `admin/index.ts`
- Comment clarifies this is technical load protection, not institutional access rule

**Files:**
- `backend/server/middleware/rateLimiter.ts` - Added dashboardReadRateLimiter (~15 lines)
- `backend/server/routes/dashboard.ts` - Applied limiter (~2 lines)
- `backend/server/routes/admin/index.ts` - Applied limiter (~2 lines)

**Verification:**
- Backend test added: `backend/tests/scopeReduction.test.ts`
- Test: "review: dashboard aliases share a rate budget before authentication"
- Test validates 120 requests succeed (401 unauthorized but not rate-limited)
- Test validates 121st request returns 429 (rate limit exceeded)
- Test validates budget shared across all dashboard aliases

**Classification:** FIXED
- Dashboard rate limiting implemented
- Shared budget prevents abuse via URL switching
- Test coverage added
- Address CodeQL findings

**Recommendation:** Commit uncommitted work. This addresses high-severity security findings.

---

## Additional Backend Security Assessment

### Authentication and Authorization

**Current State:**
- Password hashing with bcryptjs (appropriate)
- JWT tokens with expiration (appropriate)
- Token revocation mechanism exists (appropriate)
- Role-based middleware exists (partial - missing barangay scope)
- Office scope middleware exists (partial - inconsistent application)

**Findings:**
- SUPER_ADMIN bypass in `requireRole` middleware (documented in realignment audit)
- Legacy routes omit actor parameter (F01 - addressed in uncommitted work)
- No barangay scope enforcement (missing entirely)
- Only 4 technical roles, missing 6 proposal personas

**Status:** PARTIAL
- Core authentication mechanisms sound
- Authorization incomplete (personas, barangay scope)
- Uncommitted work improves actor passing

---

### Input Validation

**Current State:**
- Zod schemas for validation (appropriate)
- Validation on admin routes (appropriate)
- Validation inconsistency on legacy routes (F02 - addressed in uncommitted work)

**Findings:**
- Legacy beneficiary routes omit body schemas
- Service defaults convert missing sex to FEMALE and age to zero
- Missing validation on some paths

**Uncommitted Work:**
- Shared validation between legacy and admin routes
- Explicit rejection of invalid/missing sex and age
- Preserve omitted values on update

**Status:** FIXED (in uncommitted work)
- Validation consistency improved
- Defaults removed

---

### Error Handling

**Current State:**
- Try-catch blocks present
- Inconsistent error responses
- Some paths return fallback data (addressed in uncommitted work)

**Findings:**
- Fallback data on database failure (addressed in uncommitted work)
- Inconsistent error message formats
- Generic error messages in some places

**Uncommitted Work:**
- Replaced fallback data with 503 errors
- Improved error handling using `sendError` helper
- Consistent unavailable state

**Status:** IMPROVED (in uncommitted work)
- Fallback data removed
- Error handling improved
- Still needs comprehensive error handling audit

---

### Audit Logging

**Current State:**
- `AuditService` with transactional logging (appropriate)
- Audit logging on mutations (appropriate)
- Missing audit logging on sensitive reads
- Missing audit logging on exports

**Findings:**
- Mutation audit functional
- No audit of confidential record reads
- No audit of report exports
- No audit of public data access

**Status:** PARTIAL
- Mutation audit sound
- Sensitive read/export audit missing
- Requires D05 decision on what to audit

---

### Rate Limiting

**Current State:**
- Auth endpoint rate limited (appropriate)
- Dashboard endpoints not rate limited (addressed in uncommitted work)
- Other endpoints not rate limited

**Findings:**
- CodeQL findings for missing rate limiting
- Dashboard endpoints vulnerable to abuse

**Uncommitted Work:**
- Added dashboard rate limiting
- Shared budget across aliases
- 120 req/60s per IP

**Status:** IMPROVED (in uncommitted work)
- Dashboard rate limiting added
- Other endpoints may need review (future work)

---

### Public Endpoints

**Current State:**
- Public routes exist for programs, GAD plans, accomplishments, demographics
- No authentication required
- Fallback data on failure (addressed in uncommitted work)

**Findings:**
- Public services return fallback data (addressed in uncommitted work)
- Potential PII exposure in outputSummary (not addressed, requires D05)
- No small-cell suppression
- No complementary filter protection

**Uncommitted Work:**
- Removed fallback data from all public services
- 503 errors on database failure

**Status:** IMPROVED (in uncommitted work)
- Fallback data removed
- PII exposure still present (requires D05)
- Suppression rules missing (requires D05)

---

## Overall Backend Security Assessment

### Critical Issues (Uncommitted Work)

**FIXED in Uncommitted Work:**
1. ✅ Registry PDF memory fallback - strict mode added
2. ✅ Public service fallback data - 503 errors added
3. ✅ Dashboard rate limiting - rate limiter added
4. ✅ Dashboard zero display - payload validation added
5. ✅ Validation inconsistency - shared validation added

**STILL PRESENT (Requires Decisions):**
1. ⚠️ PII exposure in public accomplishments - requires D05
2. ⚠️ Missing barangay scope - requires D02
3. ⚠️ Missing six personas - requires D02
4. ⚠️ SUPER_ADMIN bypass - requires D02/D05
5. ⚠️ Small-cell suppression - requires D05
6. ⚠️ Complementary filter protection - requires D05

### CodeQL Findings Status

**High-Severity Rate Limiting:** FIXED
- Dashboard rate limiting implemented
- Test coverage added
- CodeQL findings should be resolved

**Other CodeQL Findings:** Not audited in this session
- Requires full CodeQL scan after committing uncommitted work
- May identify additional areas for rate limiting

### Security Baseline

**Strengths:**
- Password hashing appropriate
- JWT tokens with expiration
- Token revocation functional
- Mutation audit logging
- PII key filtering in logs
- MOV attachment controls

**Weaknesses:**
- Authorization incomplete (missing personas, barangay scope)
- Sensitive read/export audit missing
- Public data classification undefined
- Suppression rules missing
- Rate limiting incomplete (only auth and dashboard)

**Uncommitted Work Impact:**
- Significantly improves data integrity (fallback removal)
- Significantly improves availability signaling (503 errors)
- Significantly improves rate limiting (dashboard)
- Improves validation consistency
- Does not address policy-dependent issues (PII, suppression, personas)

---

## Recommendations

### Immediate Actions

1. **Commit Uncommitted Work** - All 5 critical fixes are policy-independent and should be committed immediately:
   - Strict mode for reports
   - 503 errors for public services
   - Dashboard rate limiting
   - Dashboard payload validation
   - Validation consistency

2. **Run Full CodeQL Scan** - After committing, run full CodeQL scan to verify rate-limiting findings are resolved and identify any other issues.

3. **Address SUPER_ADMIN Bypass** - Remove or document bypass in D02 approval. This is a security risk.

### Future Work (Requires Decisions)

1. **D02 - Personas and Scope** - Implement six personas, barangay scope, capability-based permissions
2. **D05 - Confidentiality** - Implement PII filtering, suppression rules, public data classification
3. **Comprehensive Rate Limiting** - Review all endpoints for rate limiting needs
4. **Sensitive Read/Export Audit** - Add audit logging for sensitive reads and exports
5. **Error Handling Audit** - Comprehensive review of error handling across all endpoints

### Testing Recommendations

1. **Add Rate Limiting Tests** - Test all rate-limited endpoints
2. **Add Public Endpoint Tests** - Test public data exposure
3. **Add Authorization Matrix Tests** - Test all persona × action × scope combinations
4. **Add Error Handling Tests** - Test all error paths

---

## Conclusion

The uncommitted work in PR #42 addresses 5 critical data-integrity and security issues. All 5 are policy-independent fixes that should be committed immediately. The remaining security issues (PII exposure, personas, suppression) require D02/D05 decisions before implementation.

The backend security baseline is sound for core mechanisms (authentication, mutation audit, PII filtering) but incomplete for authorization (missing personas, barangay scope) and confidentiality (missing suppression, public data classification).

**Recommendation:** Commit uncommitted work as a security/integrity correction package, then proceed with D02/D05 decisions to address remaining policy-dependent issues.
