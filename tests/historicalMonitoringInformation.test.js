// Task 7: Survival Monitoring Information on the Add/Edit Historical Planting Record form.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PREVIOUS_MONITORING, canCreateHistoricalRecords, formFromRecord, historicalRecordBody, initialHistoricalForm, monitoringReference, validateHistoricalForm,
} from "../src/utils/historicalPlantingRecord.js";
import { latestApprovedAssessment, survivalRate } from "../src/utils/historicalMonitoring.js";

const sites = [{ id: "site-1", siteId: "SITE-2024-001", siteName: "Mangrove Park", barangay: "Zone 1", latitude: "12.67", longitude: 123.87 }];
const now = new Date("2026-11-28T00:00:00+08:00");
const valid = (overrides = {}) => ({
  ...initialHistoricalForm(), plantingEventName: "2019 Coastal Planting", originalPlantingDate: "2019-06-05",
  plantingPurpose: "Reforestation / Mangrove / Riverbank / Slope", siteId: "site-1", sourceOfInformation: "MENRO 2019 report",
  treesPlanted: [{ key: "a", treeName: "Narra", quantity: "30" }, { key: "b", treeName: "Bakawan", quantity: "20" }], ...overrides,
});

test("Add requires an explicit Previous Monitoring choice; 'No recorded monitoring data' saves without monitoring results", () => {
  assert.equal(initialHistoricalForm().previousMonitoringStatus, "", "nothing is pre-selected on Add");
  assert.deepEqual(validateHistoricalForm(valid(), { sites, now, creating: true }),
    { previousMonitoringStatus: "Select whether the planting was monitored before it was encoded." });
  assert.deepEqual(validateHistoricalForm(valid({ previousMonitoringStatus: PREVIOUS_MONITORING.NONE }), { sites, now, creating: true }), {});
  const body = historicalRecordBody(valid({ previousMonitoringStatus: PREVIOUS_MONITORING.NONE, previousMonitoringNotes: "left over" }), "key-1");
  assert.equal(body.previousMonitoringStatus, "NO_RECORDED_MONITORING_DATA");
  assert.equal("previousMonitoringNotes" in body, false, "hidden notes are never sent");
  for (const key of ["healthyCount", "damagedCount", "deadCount", "totalMonitored", "monitoredDate", "survivalRate"]) assert.equal(key in body, false);
});

test("previously monitored needs reference notes; notes are trimmed and limited", () => {
  const outside = { previousMonitoringStatus: PREVIOUS_MONITORING.OUTSIDE_SYSTEM };
  assert.equal(validateHistoricalForm(valid({ ...outside, previousMonitoringNotes: "  " }), { sites, now }).previousMonitoringNotes,
    "Describe who monitored the planting and where the results are kept.");
  assert.ok(validateHistoricalForm(valid({ ...outside, previousMonitoringNotes: "x".repeat(1001) }), { sites, now }).previousMonitoringNotes);
  assert.deepEqual(validateHistoricalForm(valid({ ...outside, previousMonitoringNotes: "CENRO count 2021" }), { sites, now }), {});
  const body = historicalRecordBody(valid({ ...outside, previousMonitoringNotes: "  CENRO count 2021  " }), "key-1");
  assert.equal(body.previousMonitoringStatus, "MONITORED_OUTSIDE_SYSTEM");
  assert.equal(body.previousMonitoringNotes, "CENRO count 2021");
  assert.ok(validateHistoricalForm(valid({ previousMonitoringStatus: "APPROVED" }), { sites, now }).previousMonitoringStatus);
});

test("editing keeps the stored marker; a record saved before the marker existed sends none", () => {
  const stored = formFromRecord({ previousMonitoringStatus: "MONITORED_OUTSIDE_SYSTEM", previousMonitoringNotes: "DENR 2020", treesPlanted: [] });
  assert.equal(stored.previousMonitoringStatus, "MONITORED_OUTSIDE_SYSTEM");
  assert.equal(stored.previousMonitoringNotes, "DENR 2020");
  const legacy = formFromRecord({ treesPlanted: [{ treeName: "Narra", quantity: 5 }] });
  assert.equal(legacy.previousMonitoringStatus, "", "nothing is claimed for an older record");
  assert.deepEqual(validateHistoricalForm(valid({ previousMonitoringStatus: "" }), { sites, now }), {}, "an edit of an older record is not forced to choose");
  assert.equal("previousMonitoringStatus" in historicalRecordBody(valid({ previousMonitoringStatus: "" }), ""), false);
});

test("monitoring reference reuses the planting fields, lists every species, and states eligibility", () => {
  const form = valid({ treesPlanted: [{ treeName: "Narra", quantity: "30" }, { treeName: "Bakawan", quantity: "20" }, { treeName: "Pili", quantity: "10" }] });
  const reference = monitoringReference(form, { sites, files: [{ name: "a.pdf" }] });
  assert.equal(reference.recordId, "Assigned when saved");
  assert.equal(reference.site, "Mangrove Park (SITE-2024-001)");
  assert.equal(reference.barangay, "Zone 1");
  assert.equal(reference.plantingDate, "Jun 5, 2019");
  assert.equal(reference.coordinates, "12.670000, 123.870000");
  assert.deepEqual(reference.species, [["Narra", 30], ["Bakawan", 20], ["Pili", 10]]);
  assert.equal(reference.totalPlanted, 60);
  assert.equal(reference.documents, "1 file selected");
  assert.equal(reference.eligible, true);

  const saved = monitoringReference(valid(), { sites, record: { historicalRecordId: "HPR-2026-001", supportingDocuments: [{}, {}] } });
  assert.equal(saved.recordId, "HPR-2026-001");
  assert.equal(saved.documents, "2 files attached");
  const incomplete = monitoringReference(valid({ siteId: "", originalPlantingDate: "", treesPlanted: [{ treeName: "", quantity: "" }] }), { sites });
  assert.equal(incomplete.eligible, false);
  assert.match(incomplete.eligibility, /planting site, original planting date and at least one tree/);
  assert.equal(monitoringReference(valid(), { sites: [{ ...sites[0], latitude: "" }] }).coordinates, "Not recorded for this site");
});

test("survival rate = (Healthy + Damaged living) / Total monitored, two decimals (backend policy)", () => {
  assert.equal(survivalRate(40, 6, 50), 92);
  assert.equal(survivalRate(0, 50, 50), 100);
  assert.equal(survivalRate(0, 0, 50), 0);
  assert.equal(survivalRate(1, 0, 3), 33.33);
  assert.equal(survivalRate(1, 1, 0), null, "no figure without trees monitored");
});

test("only the latest Admin-approved assessment is shown; pending, reviewed, returned and rejected never are", () => {
  const approvedFields = { adminDecision: "Approve", adminDecidedBy: "admin-1", adminDecidedAt: "2026-11-02T01:00:00.000Z" };
  const entry = (id, monitoredDate, reviewStatus, extra = {}) => ({ id, monitoredDate, workflowVersion: 2, observationType: "official", reviewStatus,
    ...(reviewStatus === "Approved" ? approvedFields : { adminDecision: null, adminDecidedBy: null, adminDecidedAt: null }),
    totalMonitored: 50, healthyCount: 40, damagedCount: 6, deadCount: 4, ...extra });
  assert.equal(latestApprovedAssessment({ history: [] }), null);
  for (const status of ["Pending Review", "Reviewed", "Returned for Rechecking", "Rejected"]) assert.equal(latestApprovedAssessment({ history: [entry("a", "2026-10-01", status)] }), null);
  const latest = latestApprovedAssessment({ history: [entry("a", "2026-09-01", "Approved"), entry("b", "2026-10-01", "Approved", { healthyCount: 30, damagedCount: 10, deadCount: 10 }),
    entry("c", "2026-11-01", "Pending Review")] });
  assert.equal(latest.id, "b");
  assert.equal(latest.survivalRate, 80);
  assert.equal(latestApprovedAssessment({ history: [entry("e", "2026-10-01", "Approved", { observationType: "early" })] }), null, "early observations are not official");
  // Same rule as the backend isValidatedMonitoringObservation: the Admin decision must be recorded.
  assert.equal(latestApprovedAssessment({ history: [entry("n", "2026-10-01", "Approved", { adminDecidedBy: null })] }), null);
  assert.equal(latestApprovedAssessment({ history: [entry("t", "2026-10-01", "Approved", { adminDecidedAt: "" })] }), null);
  // Same monitoring date: the latest Admin decision wins, whatever the stored order.
  const tie = latestApprovedAssessment({ history: [
    entry("later", "2026-10-01", "Approved", { adminDecidedAt: "2026-10-05T00:00:00.000Z" }),
    entry("earlier", "2026-10-01", "Approved", { adminDecidedAt: "2026-10-03T00:00:00.000Z" }),
  ] });
  assert.equal(tie.id, "later");
  // The stored (backend-computed) survival rate is shown when present.
  assert.equal(latestApprovedAssessment({ history: [entry("s", "2026-10-01", "Approved", { survivalRate: 91.5 })] }).survivalRate, 91.5);
  assert.equal(latestApprovedAssessment({ history: [entry("c", "2026-10-01", "Approved", { survivalRate: undefined })] }).survivalRate, 92);
});

test("the form shows a labelled, Admin-only Survival Monitoring section with conditional notes and read-only figures", () => {
  const form = readFileSync(new URL("../src/components/HistoricalPlantingRecordForm.jsx", import.meta.url), "utf8");
  const section = readFileSync(new URL("../src/components/HistoricalSurvivalMonitoringSection.jsx", import.meta.url), "utf8");
  assert.match(form, /<HistoricalSurvivalMonitoringSection/);
  assert.match(form, /creating: !editing/, "the explicit choice is required on Add only");
  assert.match(section, /4\. Survival Monitoring Information/);
  assert.match(section, /type="radio"/);
  assert.match(section, /previousMonitoringStatus === PREVIOUS_MONITORING\.OUTSIDE_SYSTEM && /, "notes appear only for a planting monitored before");
  assert.doesNotMatch(section, /healthyCount|deadCount|totalMonitored/, "no survival counts are entered on the historical form");
  assert.match(section, /<HistoricalMonitoringSummary/);
  const summary = readFileSync(new URL("../src/components/HistoricalMonitoringSummary.jsx", import.meta.url), "utf8");
  assert.match(summary, /latestApprovedAssessment/);
  assert.doesNotMatch(summary, /<input(?![^>]*readOnly)/, "approved figures are display-only");
  const details = readFileSync(new URL("../src/components/HistoricalPlantingRecordDetails.jsx", import.meta.url), "utf8");
  assert.match(details, /<HistoricalMonitoringSummary/);
  assert.match(details, /previousMonitoringLabel/);
  // The form (and so the section) is only offered to roles that may already add historical records.
  const panel = readFileSync(new URL("../src/components/HistoricalPlantingRecordsPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /\{canCreate && \["create", "edit"\]\.includes\(dialog\?\.mode\) && <HistoricalPlantingRecordForm/);
  assert.deepEqual(["admin", "staff", "participant"].map(canCreateHistoricalRecords), [true, false, false]);
});
