import test from "node:test";
import assert from "node:assert/strict";
import { canSubmitHistoricalAssessment, coverageLabel, hasOutstandingAssessment, historicalMonitoringStatus, isHistoricalLifecycle,
  validateHistoricalAssessment } from "../src/utils/historicalMonitoring.js";

const lifecycle = (overrides = {}) => ({ sourceRecordType: "HISTORICAL", status: "Available for Monitoring", archived: false, history: [], ...overrides });
const form = (overrides = {}) => ({ monitoredDate: "2026-11-28", totalMonitored: "50", healthyCount: "40", damagedCount: "6", deadCount: "4",
  maturityStatus: "Mature", remarks: "", photo: { name: "field.jpg" }, ...overrides });

test("only Staff submit, only for an open historical lifecycle without an unresolved assessment", () => {
  assert.equal(canSubmitHistoricalAssessment(lifecycle(), "staff"), true);
  for (const role of ["admin", "participant"]) assert.equal(canSubmitHistoricalAssessment(lifecycle(), role), false);
  assert.equal(canSubmitHistoricalAssessment(lifecycle({ sourceRecordType: undefined }), "staff"), false, "regular lifecycles keep their own workflow");
  assert.equal(canSubmitHistoricalAssessment(lifecycle({ archived: true }), "staff"), false);
  assert.equal(canSubmitHistoricalAssessment(lifecycle({ status: "Monitoring Completed" }), "staff"), false);
  for (const reviewStatus of ["Pending Review", "Reviewed", "Returned for Rechecking"]) {
    const record = lifecycle({ history: [{ workflowVersion: 2, reviewStatus }] });
    assert.equal(hasOutstandingAssessment(record), true);
    assert.equal(canSubmitHistoricalAssessment(record, "staff"), false);
  }
  assert.equal(canSubmitHistoricalAssessment(lifecycle({ history: [{ workflowVersion: 2, reviewStatus: "Approved" }] }), "staff"), true);
  assert.equal(isHistoricalLifecycle({ sourceRecordType: "HISTORICAL" }), true);
  assert.equal(historicalMonitoringStatus({}), "Not Yet Monitored");
});

test("assessment validation mirrors the backend counts, dates, maturity and photo rules", () => {
  const rules = { quantity: 50, today: "2026-11-28" };
  assert.deepEqual(validateHistoricalAssessment(form(), rules), {});
  assert.ok(validateHistoricalAssessment(form({ totalMonitored: "51" }), rules).totalMonitored);
  assert.ok(validateHistoricalAssessment(form({ totalMonitored: "0" }), rules).totalMonitored);
  assert.ok(validateHistoricalAssessment(form({ deadCount: "3" }), rules).deadCount);
  assert.ok(validateHistoricalAssessment(form({ healthyCount: "1.5" }), rules).healthyCount);
  assert.ok(validateHistoricalAssessment(form({ monitoredDate: "2026-11-29" }), rules).monitoredDate);
  assert.ok(validateHistoricalAssessment(form({ maturityStatus: "" }), rules).maturityStatus);
  assert.ok(validateHistoricalAssessment(form({ photo: null }), rules).photo);
  assert.equal(validateHistoricalAssessment(form(), { ...rules, photoProblem: "No GPS" }).photo, "No GPS");
});

test("coverage is described, never enforced", () => {
  assert.equal(coverageLabel("50", 50), "Full count of the planting");
  assert.equal(coverageLabel("20", 50), "Partial check: 20 of 50 trees");
  assert.equal(coverageLabel("", 50), "");
  assert.deepEqual(validateHistoricalAssessment(form({ totalMonitored: "20", healthyCount: "15", damagedCount: "3", deadCount: "2" }), { quantity: 50, today: "2026-11-28" }), {});
});
