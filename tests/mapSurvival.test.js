// Map survival figures use approved results only: official full-cohort counts from each record's latest approved full
// count, and sample survival from approved, complete permanent-sample tree markers. No data is "—", never 0%.
import test from "node:test";
import assert from "node:assert/strict";
import { approvedFullCohortTotals, sampleTreeSurvival } from "../src/utils/mapSurvival.js";

const approved = (date, h, d, x, status = "Approved") => ({ monitoredDate: date, healthyCount: h, damagedCount: d, deadCount: x, totalMonitored: h + d + x, reviewStatus: status });

test("official totals: latest approved full count per record; pending, partial and unmonitored records add nothing", () => {
  const records = [
    { id: "a", quantityPlanted: 10, history: [approved("2026-10-01", 6, 3, 1), approved("2026-11-01", 0, 0, 10, "Pending Review")] },
    { id: "b", quantityPlanted: 10, history: [approved("2026-10-01", 4, 0, 1)] }, // partial check (5 of 10)
    { id: "c", quantityPlanted: 10, history: [] },
    { id: "d", quantityPlanted: 20, history: [approved("2026-09-01", 20, 0, 0, "Pending Review")] },
  ];
  assert.deepEqual(approvedFullCohortTotals(records), { healthy: 6, damaged: 3, dead: 1, surviving: 9, totalChecked: 10, rate: 90 });
  assert.deepEqual(approvedFullCohortTotals([records[2], records[3]]), { healthy: 0, damaged: 0, dead: 0, surviving: 0, totalChecked: 0, rate: null });
});

test("a legacy record whose counts sit on the record itself counts when it is validated", () => {
  const legacy = { id: "l", quantityPlanted: 10, monitoredDate: "2026-08-01", healthyCount: 10, damagedCount: 0, deadCount: 0, totalMonitored: 10, reviewStatus: "Validated" };
  assert.equal(approvedFullCohortTotals([legacy]).rate, 100);
});

test("sample survival: approved complete trees only; pending and awaiting-rechecking trees are left out", () => {
  const trees = [
    { condition: "Healthy", reviewStatus: "Approved", awaitingRechecking: false },
    { condition: "Damaged", reviewStatus: "Approved", awaitingRechecking: false },
    { condition: "Dead", reviewStatus: "Approved", awaitingRechecking: false },
    { condition: "Needs Rechecking", reviewStatus: "Approved", awaitingRechecking: true },
    { condition: "Healthy", reviewStatus: "Approved", awaitingRechecking: true },
    { condition: "Dead", reviewStatus: "Pending Review" },
  ];
  assert.deepEqual(sampleTreeSurvival(trees), { surviving: 2, assessed: 3, rate: 66.67 });
  assert.deepEqual(sampleTreeSurvival([]), { surviving: 0, assessed: 0, rate: null });
});
