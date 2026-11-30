# Monitor Planted Trees Form — Audit (Task 6)

Base: frontend `fe59b5a`, backend `e35c136` (origin/main). Path: Survival Monitoring → **Monitor Planted Trees** → Monitoring Form.

## 1. Active workflow

Several monitoring workflows exist in the code base. The one behind this button on main is the
**permanent-sample visit workflow** (first visit = baseline registration, then scheduled visits):

| Workflow | Used by this form? | Evidence |
| --- | --- | --- |
| Permanent-sample visits (`/api/verified-sample-monitoring/*`, `sampleMonitoringVisits`) | **Yes** | `MonitoringPage.jsx:1840-1851` opens `PermanentSampleMonitoringPage embedded` (`MonitoringPage.jsx:1709`), which renders `PermanentSampleVisitForm` |
| First-visit baseline registration (Visit 1 registers the automatic 10% sample) | Yes (Visit 1 of the same workflow) | backend `sampleMonitoringVisit.service.js:370-437` |
| Legacy aggregate monitoring records (`monitoringForm.js`, `monitoring.service.js`, counts of healthy/damaged/dead) | No | `PermanentSampleMonitoringPage.jsx:680` "Never fall back to the legacy aggregate form" |
| Early / official aggregate monitoring, phase-2 sampling plan routes | No (read-only history/analytics only) | |
| Historical planting staff field assessment | No (separate `HistoricalFieldAssessmentForm` action) | `MonitoringPage.jsx` imports |

The workflows are not combined; this audit and fix touch only the permanent-sample visit form.

## 2. Who can use the button (unchanged)

* Frontend route: `/staff/survival-monitoring` and `/admin/survival-monitoring` (`App.jsx` `ProtectedRoute allowedRoles`); requester route redirects to My Planting Reports.
* Button: rendered only when `userRole === "staff"` (`MonitoringPage.jsx:1844`). Admin has no button; Admin opens a submitted visit read-only from Monitoring Records and reviews it.
* Backend: `POST /cohorts/:id/visits`, `POST /verified-reports/:id/first-visit`, `PUT /visits/:id`, evidence upload — `authorizeRoles("staff")`; review — `authorizeRoles("admin")`; reads — staff + admin. The service also refuses non-Staff writers (`assertStaffWriter`) and non-owner Staff (`cur.createdBy !== actorId`, `get()` returns 404 for other Staff's visits).
* No separate Access Management permission gates this feature in this branch. No permission is added or changed.

## 3. Current form content (editable visit)

Header "Monitor Planted Trees"; selector "Verified Planting Report *"; then:

1. **Verified Planting Site Information** (read-only, from backend `visitContext` of the visit's cohort → planting report → site): Planting Report ID, Planting Site Name, Barangay / Address, Verification Status, Planting Date, Verified Planted Quantity, Automatic 10% Sample Target, Sample Registration Status, Registered Sample Tree Count, Species and Quantities, Monitoring Visit Number, Current Monitoring Status.
2. **Monitoring Summary & Automatic Schedule**: Start Monitoring Date, Scheduled Due Date, Monitoring Visit Number, Schedule Status; **Date Monitored \*** (min = opening date, max = today Asia/Manila).
3. **Assessment Progress** (server-saved rows): Saved / Assessed, Needs Rechecking, Not Assessed, Total Sample Trees, progress bar, photo-missing warning.
4. **Permanent Sample Tree Records**: Tree ID selector, tree list with state, Previous/Next Tree.
5. **Individual Tree Assessment**: previous assessment reference, Monitoring Photo Evidence \* (Take Photo / Upload Existing Photo), Photo Location Verification + map, Height (cm), Stem Diameter (mm), Tree Condition \* (Healthy, Damaged, Dead, Needs Rechecking), Cause of Mortality \* (Dead), Individual Remarks (\* for Dead / Needs Rechecking), Automatic Growth Evaluation, Save Tree Assessment.
6. **Rechecking & Requester Clarification** (Needs Rechecking only): Reason for Rechecking \*, Location / Search Findings, Investigation outcome, requester question.
7. **Automatic Monitoring Visit Summary** (server `summary`): Healthy, Damaged (Living), Confirmed Dead, Needs Rechecking, Not Assessed, Total Sample Trees, Completed Assessment Count, Sample Survival Result, Overall Visit Remarks.
8. **Actions & Monitoring Visit History**; footer Save Draft / Submit Monitoring Visit.

Before a visit is opened the same sections are shown as a disabled read-only shell (`PermanentSampleVisitShell`).

## 4. Requirement checks

| # | Check | Result |
| --- | --- | --- |
| 2/3/12 | Planting record, site, date, species, quantity | Read from the visit's own cohort (`visit.cohortId`), its `source.plantingReportId` report and `visit.siteId` site; context is withheld when the cohort's site ≠ visit site (`sampleMonitoringViewContext.js` `cohortMatchesVisit`). Correct. |
| 4 | Read-only info cannot change | Section 1/2/7 are `<dl>` text, not inputs; server ignores/derives summary, references, evidence history (forged values rejected or ignored). Correct. |
| 5/6 | Fields match workflow; conditions | Conditions = backend `CONDITIONS` (Healthy, Damaged, Dead, Needs Rechecking); mortality causes match backend list; Dead/Needs Rechecking store no measurements. Correct. |
| 7 | Calculations | Summary and survival (Living / Total ×100, only when nothing unassessed or unresolved) computed only on the server (`summary()`); form shows server values. Growth preview mirrors server difference. Correct. |
| 8 | Invalid / negative / totals / duplicates | Client: >0 numeric measurements, required fields on submit; server: same rules (`strictFields`, `normalize`), totals never read from client, optimistic `expectedVersion` + status check reject a second submit; UI disables buttons and guards with `operationBusy`. Correct. |
| 9 | Photo evidence / geo-tagging | Current-revision verified evidence required per tree on Save Tree Assessment and Submit; Visit 1 additionally needs GPS (`assertCurrentEvidence requireLocation`). Original uploads gated by server flag, JPEG ≤ 10 MB. Correct. |
| 10 | Genuine submission | `PUT /api/verified-sample-monitoring/visits/:id` with `submit:true` → transaction → `PENDING_ADMIN_APPROVAL`, Admin notification. Correct. |

## 5. Identified problems

| ID | Problem | Evidence | Kind |
| --- | --- | --- | --- |
| D1 | Section 2 **Scheduled Due Date** falls back to `visitContext.schedule.nextMonitoringDate` (the *next* visit's date) when the visit document has no `scheduledDueDate` (legacy / test visits keep only `visitDate`). The visit's own due date is available as `visitContext.schedule.scheduledDueDate` (= `scheduledDueDate || visitDate`). | `PermanentSampleVisitForm.jsx:200`; backend `sampleMonitoringViewContext.js` `schedule.scheduledDueDate` | **Verified defect** (wrong date shown) |
| D2 | Section 5 **Previous Visit Number** shows the visit number of the *latest* approved timeline entry, not of the visit the "Previous Assessment Reference" comes from (`sample.previous.visitId`). When an approved visit is viewed after later visits were approved (read-only history via the visit table), or the reference is the approved baseline, the number shown is wrong. | `PermanentSampleVisitForm.jsx:228` (`treeTimeline[..].at(-1)`) vs `previous = sample.previous || sample.baseline` (line 157) | **Verified defect** |
| P1 | Visit choices and the visit selector label a visit as `Visit 2026-11-01` — a date shown where a visit number is expected; the visit number (returned by the list API) is not shown. | `PermanentSampleMonitoringPage.jsx:778`, `866-868` | Presentation |
| P2 | Height / Stem Diameter inputs have no placeholder stating the unit rule (must be greater than 0), while the HTML `min="0"` suggests 0 is allowed. | `PermanentSampleVisitForm.jsx:181` | Presentation — fixed: placeholder "Greater than 0", decimal keyboard, and the contradicting native `min="0"` removed (`step="any"` kept; the JS and backend > 0 validation are unchanged) |
| N1 | Section 2 **Schedule Status** shows the same value as Section 1 **Current Monitoring Status** (visit workflow status). The stored `visit.scheduleStatus` is a creation-time snapshot and would be stale. | `PermanentSampleVisitForm.jsx:196`, `201` | Presentation — **not changed** (needs a server-derived schedule status, i.e. a scheduling decision) |
| N2 | Verification Status shows `Verified` in the open form (maps `Completed`) but the raw `Approved` in the pre-visit shell. | `PermanentSampleVisitForm.jsx:190`, `57` | Presentation — **fixed in follow-up**: one `verificationLabel` mapping (`Approved`/`Completed` → `Verified`, other values unchanged) in both; unit and e2e assertions updated |
| N3 | Section 7 "Completed Assessment Count" (server `completed`, includes Needs Rechecking) vs Section 3 "Saved / Assessed" (excludes Needs Rechecking). Section 3's status line uses the same definition as Section 7; the hints state each definition. | `PermanentSampleVisitForm.jsx:207`, `295` | Presentation — **not changed** (label pinned by e2e acceptance) |
| N4 | "Barangay / Address" in the open form shows barangay only (visit context has no address). | `PermanentSampleVisitForm.jsx:190` | Presentation — **fixed in follow-up**: the open form labels it "Barangay" (the pre-visit shell keeps "Barangay / Address", where the readiness context supplies both) |

No backend defect was found: validation, totals, duplicate prevention, evidence and authorization rules are enforced in `sampleMonitoringVisit.service.js` and `sampleMonitoringValidation.js`.

## 6. Proposed corrected form content

* Section 2 Scheduled Due Date: Visit 1 → "Not fixed for Visit 1" (unchanged); otherwise `detail.scheduledDueDate` → `visitContext.schedule.scheduledDueDate` → "Pending Official Schedule". Never the next visit's date.
* Section 5 Previous Visit Number: the visit number of the approved visit the previous reference came from (`sample.previous.visitId` in the approved timeline); "Baseline" when the reference is the approved baseline; "Not available" otherwise.
* Visit choice / selector: `Visit <number> · Due <date> · <status> · x/y assessed` (Visit 1 has no fixed due date: `Visit 1 · Monitored <date>` once a Date Monitored is saved), report number and site kept in the selected option.
* Height / Stem Diameter placeholders "Greater than 0", decimal keyboard on mobile, no native `min="0"`.
* Verification Status: `Approved` / `Completed` shown as `Verified` in both the shell and the open form.
* Open form Section 1: "Barangay" (no address is supplied by the visit context).
* Everything else unchanged.

## 7. Business rules that must remain unchanged

* Only MENRO Staff create, edit, save and submit visits; only the creating Staff member edits a visit; Admin only reviews (approve / return with reason).
* Visit lifecycle DRAFT → PENDING_ADMIN_APPROVAL → APPROVED, or RETURNED → resubmitted; one open visit per cohort.
* Visit 1 registers the baseline and the automatic 10% sample (provisional Tree IDs until Admin approval); Date Monitored from planting date to today. Visit 2 due one calendar month after the approved Visit 1 date; later visits every three calendar months after the scheduled due date.
* Conditions Healthy / Damaged / Dead / Needs Rechecking; measurements required (> 0) for Healthy / Damaged; Cause of Mortality and remarks for Dead; Reason for Rechecking and remarks for Needs Rechecking; Needs Rechecking is never counted as dead; carried-forward confirmed deaths are locked.
* Summary and survival are server-derived; survival published only when every tree is resolved.
* Current-revision verified photo per tree (GPS for Visit 1); original uploads only when MENRO enables them.
* Optimistic concurrency (`expectedVersion`) and idempotent evidence upload keys.
