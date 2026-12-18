# TAGAD mission

**Scope confirmed by the project owner on 17 December 2026.** Talibon needs a clear picture of how many males and females live in each of its 25 barangays and a way to monitor the municipality's Gender and Development (GAD) programs.

## 1. Barangay counts and visual comparisons

Use a single documented population source for each comparison. An authorized office identifies the source, reporting period and approved roster. Encoders can enter one row manually or upload CSV or XLSX. Preview and validate before saving. Collect these five fields per row.

| Field | Meaning |
| --- | --- |
| `barangay_code` | Exact code in the approved Talibon roster. Keep leading zeros. |
| `period` | One year, quarter or month, such as `2026`, `2026-Q2` or `2026-06` |
| `male` | Reported nonnegative whole number of males |
| `female` | Reported nonnegative whole number of females |
| `source_reference` | Reference to the supporting record |

Use one row per source, barangay and period. Calculate total as male plus female. Each percentage is 100 times that count divided by the total. With a zero total, retain the counts and leave percentages undefined. With no submission, show missing data. Never fill missing barangays with zero.

Show counts and percentages for one barangay, a selected group or Talibon. Sum counts before calculating group percentages. For example, 9 males out of 10 and 10 out of 100 give 19 out of 110, or 17.27% male. Show reporting coverage. Only describe a result as municipality-wide when all 25 approved barangays reported for the same source and period within an authorized municipal view.

Use side-by-side bars to compare barangays, a distribution chart to show shares, and comparable periods for trends. Never add monthly, quarterly and annual snapshots together. Map geometry is optional.

**Public reporting rule updated on 18 December 2026.** A super admin can publish submitted counts for one office, source and period after explicitly confirming approval. One or more reporting barangays are enough. Show all 25 current barangays, distinguish missing reports from confirmed zero counts, and label partial totals with coverage. New submissions stay private until a super admin approves an update. The public Demographics page separates published population counts from GAD participants.

## 2. GAD programs and accountability

Track the implementing office, fiscal year, program, objectives, status, male and female targets, actual participation, planned budget, expenditure, outputs and supporting evidence. Use plans and accomplishments for GAD Plan and Budget (GPB) and GAD Accomplishment Report (GAR) preparation.

Program participation can include repeat attendees. Keep it separate from population statistics and beneficiary registry records. A program's topic does not create a requirement for a separate survey. No household questionnaire or sector database is part of this collection workflow.

## Boundaries

The [original proposal](requirements/TALIBON_GAD_SDD_PROPOSAL.md) provides background. This narrower mission governs implementation. Keep records office-scoped, respect barangay assignments, and preserve source references and audit history. Provisional data stays internal. A complete submission alone does not authorize publication.

See the [backend contract and verification guide](../backend/docs/GAD_SDD_BACKEND.md) for implementation status.
