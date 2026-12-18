# CBMS Scope Reduction Assessment

**Audit Date:** 2026-10-16
**Context:** The project was previously criticized for becoming too similar to a comprehensive CBMS (Community-Based Monitoring System). The intended system should focus on Gender and Development, sex-disaggregated statistics, barangay-level information, GAD programs and services, analytics, and official reporting.

## Executive Summary

The repository contains substantial CBMS-oriented infrastructure, including a 69-table statistical catalog, general-purpose table builder, and household survey data. The scope reduction effort (PR #42 commits) hid CBMS features from normal navigation but did not remove them. All CBMS records, database objects, APIs, and historical data remain intact. The assessment recommends retaining CBMS infrastructure for approved GAD subsets while deferring comprehensive CBMS expansion.

## CBMS Inventory

### 1. Statistical Catalog (69 Source Tables)

**Location:** `backend/prisma/data/talibon-2024-cbms-table-register.csv`
**Coverage:** Tables 1-70 (note: Table 68 is missing in the sequence)

**Categories Represented:**
- Household demographics and characteristics (Tables 1-23)
- Population demographics (Tables 24-43)
- Employment and labor statistics (Tables 30-46)
- Housing and infrastructure (Tables 47-52)
- Disaster risk reduction (Table 54)
- SDG indicators (Tables 55-70)

**Sample Tables:**
- Table 1: Responding Households, Covered Population and Average Household Size
- Table 24: Distribution of Covered Population by Sex
- Table 25: Distribution of Covered Population by Age Group and Sex
- Table 62: Proportion of Women in Managerial Positions (SDG 5.5.2)
- Table 64: Unemployment Rate (SDG 8.5.1)

**Disposition:** KEEP - This catalog is valuable reference data for GAD-relevant indicators (sex-disaggregated population, employment, SDG gender indicators). The catalog itself is metadata; its use in GAD workflows requires D08 source qualification.

---

### 2. CBMS Source Rows Data Structure

**Location:** `backend/server/data/cbmsSourceRows.ts`
**Purpose:** TypeScript representation of the 69-table catalog
**Status:** Referenced by `reconcileCbmsCatalog.ts` service

**Disposition:** KEEP - Data structure supports catalog reconciliation. No modification needed.

---

### 3. General-Purpose Statistical Table Builder

**Backend:**
- `backend/server/routes/admin/tableBuilder.ts` - 302 lines, comprehensive table definition API
- `backend/server/controllers/admin/tableBuilderController.ts` - Controller logic
- `backend/server/services/TableBuilderService.ts` - Service layer

**Frontend:**
- `frontend/src/pages/admin/TableBuilderPage.tsx` - Admin UI for table construction
- `frontend/src/modules/statisticalData/components/TableDataEntryView.tsx` - Data entry grid
- `frontend/src/modules/statisticalData/components/DataEntryGrid.tsx` - Generic grid component

**Capabilities:**
- Define statistical tables with custom dimensions
- Configure row/column bindings
- Data entry grid with Excel-like features (filters, sorting, aggregation)
- Table preview and validation

**Visibility:** HIDDEN from normal navigation after scope reduction (PR #42 commit 5ab96df). Page still accessible via direct URL or deep links.

**Disposition:** HIDE - Retain for approved GAD form configuration but defer general-purpose authoring expansion. The table builder is useful infrastructure but should be used only for D08-approved GAD indicators, not arbitrary CBMS table creation.

---

### 4. Generic Data Entry Grid

**Location:** `frontend/src/modules/statisticalData/components/DataEntryGrid.tsx`
**Capabilities:**
- Excel-like spreadsheet interface
- Column filtering, sorting, aggregation
- Cell editing and validation
- Export functionality

**Visibility:** HIDDEN from normal navigation after scope reduction. Still accessible via TableBuilder and dataset management.

**Disposition:** SIMPLIFY - Retain for approved GAD data entry but simplify the interface to focus on GAD-specific forms rather than generic table editing. The grid is valuable infrastructure for GAD indicator entry but should be template-driven rather than free-form.

---

### 5. Household and Demographic Intake

**Database Models:**
- `Household` model in `backend/prisma/schema.prisma`
- Household fields in beneficiary forms
- CBMS household survey data structure

**Current Usage:**
- Beneficiary records have optional `householdId` reference
- No household survey ingestion workflow is actively exposed
- Historical CBMS data preserved in catalog

**Disposition:** REVIEW WITH STAKEHOLDERS - Household linkage can aid uniqueness but introduces privacy and migration risk. D04/D05 must approve purpose and matching policy. Do not delete household references; defer active household survey expansion until explicitly requested.

---

### 6. CSV Ingestion and Import Engines

**Backend Services:**
- `backend/server/services/CsvDiscoveryService.ts` - CSV schema discovery
- `backend/server/services/CsvIngestionService.ts` - Beneficiary CSV import
- `backend/server/services/StatisticalObservationIngestionService.ts` - Statistical data import

**Frontend Components:**
- `frontend/src/modules/statisticalData/components/StatisticalCsvImportModal.tsx` - Statistical import UI
- Existing beneficiary CSV import in DataEncoding

**Capabilities:**
- CSV file upload and parsing
- Column mapping and validation
- Preview and error detection
- Batch processing with provenance tracking

**Disposition:** KEEP - Both engines are valuable for GAD data intake. They should be configured with D08-approved GAD templates rather than arbitrary CBMS data ingestion. The infrastructure is sound; the governance (source qualification, template approval) is the decision point.

---

### 7. Legacy CBMS-Oriented Routes

**Statistical Catalog Routes:**
- `backend/server/routes/statisticalCatalog.ts` - Public catalog endpoint
- `backend/server/routes/admin/statisticalImport.ts` - Admin statistical import
- `backend/server/routes/admin/datasets.ts` - Dataset management
- `backend/server/routes/admin/statisticalSearch.ts` - Statistical search

**Status:** All routes remain active. Scope reduction only hid navigation links, not route endpoints.

**Disposition:** KEEP - These routes support statistical data management. They should be scoped to GAD-approved datasets under D08 governance. No route retirement is warranted.

---

### 8. Public Statistical Browsing and Search

**Frontend Pages:**
- `frontend/src/pages/StatisticalCatalog.tsx` - Public catalog (now hidden from navigation)
- `frontend/src/modules/statisticalData/components/StatisticalSearch.tsx` - Search component
- `frontend/src/modules/statisticalData/components/StatisticalSummary.tsx` - Summary display

**Backend:**
- `backend/server/services/StatisticalSearchService.ts` - Search logic
- `backend/server/services/StatisticalCatalogService.ts` - Catalog management

**Status:** Public catalog page hidden from navigation after scope reduction. Routes and APIs remain functional.

**Disposition:** REVIEW WITH STAKEHOLDERS - Public statistical publication is not explicit in the proposal. D05/D07/D09 must decide audience, release gates, and suppression. Internal catalog for authorized users is appropriate; public catalog requires DPO approval.

---

### 9. Duplicate Navigation and Administration Pages

**Duplicated Statistical Catalog:**
- `frontend/src/pages/StatisticalCatalog.tsx` - Public layout version
- `frontend/src/pages/admin/StatisticalCatalogPage.tsx` - Admin layout version
- `frontend/src/modules/statisticalData/components/StatisticalDataCatalog.tsx` - Reusable component

**Duplicated Data Entry:**
- `frontend/src/pages/DataEncoding.tsx` - Beneficiary registry (now renamed "Beneficiary Registry")
- `frontend/src/pages/admin/StatisticalDataEntryPage.tsx` - Statistical data entry (hidden from navigation)

**Status:** Scope reduction consolidated navigation under six-module workspace but did not remove duplicate pages. All pages remain accessible via deep links.

**Disposition:** SIMPLIFY - Consolidate duplicate pages through caller mapping and compatibility testing. Do not delete based on filename alone. Build a caller inventory first, then consolidate incrementally. Legacy routes should remain until all consumers are reconciled.

---

### 10. Unrelated Socioeconomic Workflows

**Examples from CBMS Catalog:**
- Water supply and sanitation (Tables 5-10)
- Housing materials and construction (Tables 11-16)
- Fuel and energy (Tables 17, 20)
- Waste collection and network signal (Tables 52-53)
- DRR measures (Table 54)
- SDG infrastructure indicators (Tables 55-61, 66-70)

**Status:** These tables exist in the catalog but are not actively used in GAD workflows. No specific workflows are built for these categories.

**Disposition:** DEFER - These socioeconomic indicators are outside the current GAD-SDD scope. Retain the catalog entries for reference but do not build active workflows until D08 approves their relevance to GAD planning.

---

### 11. Database Tables and Historical Dependencies

**Statistical Domain Models:**
- `StatisticalDataset` - Dataset metadata
- `StatisticalIndicator` - Indicator definitions
- `StatisticalDimension` - Dimension definitions
- `StatisticalObservation` - Observation values
- `TableDimensionBinding` - Table structure bindings
- `StatisticalProvenance` - Source provenance

**Canonical Domain Models:**
- `Household` - Household records
- `Beneficiary` - Beneficiary registry
- `Program`, `GADPlan`, `GADAccomplishment` - GAD monitoring

**Status:** All models have foreign key relationships. Deleting statistical models would break historical data and observation records.

**Disposition:** KEEP - Statistical models are GAD-relevant infrastructure. They support approved GAD indicator data storage. No deletion warranted. Household model is REVIEW status pending D04/D05.

---

## Detailed Classification by Capability

### CAPABILITY: Statistical Catalog (69 Tables)
**Classification:** KEEP
**Rationale:**
- Contains GAD-relevant indicators (sex-disaggregated population, employment, SDG gender indicators)
- Valuable reference for D08 source qualification
- Metadata only; no active harm in retention
- Supports historical data consistency

**Recommendation:** Retain catalog. Use D08 to identify approved GAD subset. Defer expansion to full 69-table CBMS workflow.

---

### CAPABILITY: General-Purpose Table Builder
**Classification:** HIDE
**Rationale:**
- Powerful infrastructure but scope creep risk
- Should be used only for D08-approved GAD form configuration
- Currently hidden from normal navigation (correct decision)
- Deep links remain for compatibility

**Recommendation:** Keep infrastructure but limit to GAD-approved configuration. No new generic authoring features. Access restricted to authorized administrators.

---

### CAPABILITY: Generic Data Entry Grid
**Classification:** SIMPLIFY
**Rationale:**
- Excel-like features are valuable for GAD indicator entry
- Should be template-driven rather than free-form
- Currently hidden from normal navigation (correct decision)
- Grid remains accessible via table builder and dataset management

**Recommendation:** Simplify interface to focus on GAD-specific forms. Add template guards to prevent arbitrary table editing. Retain core grid functionality.

---

### CAPABILITY: Household Survey Intake
**Classification:** REVIEW WITH STAKEHOLDERS
**Rationale:**
- Household linkage can aid uniqueness but introduces privacy risk
- No active household survey workflow exposed
- Beneficiary `householdId` is optional
- D04/D05 must approve purpose and matching policy

**Recommendation:** Defer active household survey expansion. Retain existing references. If D04/D05 approve household matching, implement with privacy safeguards and explicit consent.

---

### CAPABILITY: CSV Ingestion Engines
**Classification:** KEEP
**Rationale:**
- Both engines (beneficiary and statistical) are valuable for GAD data intake
- Infrastructure is sound and has provenance tracking
- Should be configured with D08-approved GAD templates
- No technical issues identified

**Recommendation:** Retain both engines. Add template validation to ensure only approved GAD data sources are ingested. Governance is the decision point, not the technology.

---

### CAPABILITY: Public Statistical Catalog
**Classification:** REVIEW WITH STAKEHOLDERS
**Rationale:**
- Public statistical publication not explicit in proposal
- D05/D07/D09 must decide audience and release gates
- Currently hidden from navigation (correct interim decision)
- Internal catalog for authorized users is appropriate

**Recommendation:** Defer public catalog expansion. D05 must approve release policy before making statistical data publicly accessible. Internal catalog for authorized users is acceptable.

---

### CAPABILITY: Duplicate Navigation Pages
**Classification:** SIMPLIFY
**Rationale:**
- Duplicate pages create maintenance burden
- Scope reduction consolidated navigation but did not remove duplicates
- All pages remain accessible via deep links
- Consumer inventory needed before deletion

**Recommendation:** Build caller inventory and compatibility tests. Consolidate incrementally. Do not delete based on filename alone. Legacy routes remain until consumers reconciled.

---

### CAPABILITY: Socioeconomic Indicators (Water, Housing, Energy, DRR)
**Classification:** DEFER
**Rationale:**
- Outside current GAD-SDD scope
- Catalog entries exist but no active workflows
- Could be relevant for DRR (Table 54) under D03/D05
- No technical debt in retention

**Recommendation:** Retain catalog entries for reference. Defer workflow development until D08 approves relevance to GAD planning. DRR indicators may be relevant under disaster risk gender analysis.

---

### CAPABILITY: Household Model and Relationships
**Classification:** REVIEW WITH STAKEHOLDERS
**Rationale:**
- `Household` model exists with foreign key relationships
- Beneficiary `householdId` is optional
- No active household survey workflow
- Deletion would break historical references

**Recommendation:** Retain model and references. Defer household survey expansion. D04/D05 must approve purpose, matching policy, and privacy safeguards before activating household-based workflows.

---

## Scope Reduction Effectiveness

### What Was Done (PR #42 Commits)
- Consolidated navigation under six-module workspace
- Hid statistical catalog, generic grid, and table builder from normal navigation
- Renamed "Beneficiaries" to "Beneficiary Registry"
- Renamed "Data Entry Grid" references to clarify scope
- All routes, APIs, and data remain intact

### What Was Not Done
- No deletion of CBMS records or database objects
- No removal of statistical catalog or table builder infrastructure
- No retirement of duplicate pages or routes
- No deprecation of household model or relationships
- No changes to CSV ingestion engines

### Assessment
The scope reduction was appropriately conservative. It improved the user-facing presentation to focus on GAD-SDD modules while preserving all CBMS infrastructure for potential GAD subset use. This is the correct approach: hide from navigation, retain for compatibility, and defer activation until stakeholder decisions.

---

## Dead Code Analysis

### No Dead Code Confirmed
The audit found no dead code that could be safely deleted. All identified CBMS components have:
- Active route endpoints
- Consumer references (direct links, deep links, or API usage)
- Foreign key relationships to historical data
- Potential relevance to GAD subset under D08 approval

### Retirement Risk
Deleting any CBMS component would risk:
- Breaking historical data integrity
- Breaking deep links or external integrations
- Losing valuable infrastructure for GAD subset use
- Violating the realignment audit's "no deletion" guidance

---

## Recommendations Summary

### Immediate Actions (No Code Changes)
1. **D08 - Source Intake and Review:** Identify which CBMS tables are relevant to GAD planning
2. **D05 - Confidentiality/Privacy:** Approve public statistical catalog release policy
3. **D04 - Monitoring Grain:** Approve or reject household linkage purpose

### Future Work (Authorized by Decisions)
1. **Curate GAD Subset:** After D08, configure approved GAD templates from CBMS catalog
2. **Simplify Table Builder:** Restrict to GAD-approved configuration, remove generic authoring features
3. **Simplify Data Grid:** Template-driven interface, remove free-form table editing
4. **Consolidate Pages:** After caller inventory, remove duplicate pages incrementally
5. **Household Policy:** If D04/D05 approve, implement household matching with privacy safeguards

### Deferred Indefinitely
1. Comprehensive CBMS household survey expansion
2. Full 69-table CBMS workflow development
3. General-purpose socioeconomic indicator workflows (outside GAD relevance)
4. Public statistical catalog expansion (pending D05 approval)

---

## Conclusion

The CBMS infrastructure is substantial and well-implemented. The scope reduction appropriately hid CBMS features from normal navigation while preserving all infrastructure for potential GAD subset use. No deletion or retirement is warranted at this time. The critical decisions are D08 (source qualification) and D05 (public release policy), which will determine which CBMS components should be activated for GAD purposes.

The system successfully avoids becoming a comprehensive CBMS platform by:
1. Focusing navigation on six GAD-SDD modules
2. Hiding generic table builder and statistical catalog from normal workflow
3. Defering CBMS expansion until stakeholder approval
4. Retaining infrastructure for approved GAD subset use

The CBMS assessment concludes: **KEEP infrastructure, HIDE from navigation, DEFER expansion, REVIEW sensitive components with stakeholders.**
