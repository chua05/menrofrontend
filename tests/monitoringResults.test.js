// A lifecycle's latest approved result and its latest submission are kept apart: an unapproved submission is
// provisional and never replaces the approved result; a partial check never reads as a final survival rate.
import test from "node:test";
import assert from "node:assert/strict";
import { monitoringResults } from "../src/utils/monitoringResults.js";

const lifecycle = (history) => ({ id: "m1", quantityPlanted: 10, history });
const approved = { monitoredDate: "2026-10-01", healthyCount: 6, damagedCount: 3, deadCount: 1, totalMonitored: 10, reviewStatus: "Approved" };

test("no history: nothing approved, nothing submitted", () => {
  assert.deepEqual(monitoringResults(lifecycle([])), { approved: null, provisional: null, condition: "Not Yet Monitored" });
});

test("approved full count: the approved result, two-decimal survival", () => {
  const view = monitoringResults(lifecycle([approved]));
  assert.deepEqual(view.approved, { date: "2026-10-01", healthy: 6, damaged: 3, dead: 1, total: 10, fullCount: true, survivalRate: 90, condition: "Damaged" });
  assert.equal(view.provisional, null);
  assert.equal(view.condition, "Damaged");
});

test("a newer pending submission is provisional and does not replace the approved result", () => {
  const view = monitoringResults(lifecycle([approved, { monitoredDate: "2026-11-20", healthyCount: 0, damagedCount: 0, deadCount: 10, totalMonitored: 10, reviewStatus: "Pending Review" }]));
  assert.equal(view.approved.survivalRate, 90);
  assert.equal(view.condition, "Damaged", "the official condition stays the approved one");
  assert.deepEqual(view.provisional, { date: "2026-11-20", healthy: 0, damaged: 0, dead: 10, total: 10, fullCount: true, survivalRate: 0,
    condition: "Dead", status: "Pending Review", awaitingReview: true });
});

test("pending-only and returned submissions: no approved result", () => {
  const pending = monitoringResults(lifecycle([{ ...approved, reviewStatus: "Pending Review" }]));
  assert.equal(pending.approved, null);
  assert.equal(pending.condition, "Not Yet Monitored");
  assert.equal(pending.provisional.status, "Pending Review");
  const returned = monitoringResults(lifecycle([{ ...approved, workflowVersion: 2, reviewStatus: "Returned for Rechecking" }]));
  assert.equal(returned.provisional.status, "Returned for Rechecking");
  const rejected = monitoringResults(lifecycle([{ ...approved, reviewStatus: "Rejected" }]));
  assert.equal(rejected.provisional.status, "Rejected");
});

test("a partial check is never a final survival rate", () => {
  const view = monitoringResults(lifecycle([{ monitoredDate: "2026-10-01", healthyCount: 4, damagedCount: 0, deadCount: 1, totalMonitored: 5, reviewStatus: "Approved" }]));
  assert.equal(view.approved.fullCount, false);
  assert.equal(view.approved.survivalRate, null);
  assert.equal(view.condition, "Damaged", "condition of the trees actually checked (one dead)");
});

test("an older approved result stays approved when a later entry was approved first in the list order", () => {
  const view = monitoringResults(lifecycle([{ ...approved, monitoredDate: "2026-11-01", healthyCount: 10, damagedCount: 0, deadCount: 0 }, approved]));
  assert.equal(view.approved.date, "2026-11-01", "ordered by date monitored, not list position");
});

test("an early observation is never official and is labelled as such", () => {
  const view = monitoringResults(lifecycle([approved, { ...approved, monitoredDate: "2026-11-01", observationType: "early" }]));
  assert.equal(view.approved.date, "2026-10-01");
  assert.equal(view.provisional.status, "Early observation");
});

test("older entries dated only by monitoringDate are ordered by that date", () => {
  const older = { monitoringDate: "2026-12-01", healthyCount: 10, damagedCount: 0, deadCount: 0, totalMonitored: 10, reviewStatus: "Approved" };
  assert.equal(monitoringResults(lifecycle([older, approved])).approved.date, "2026-12-01");
});

test("a record without a history list is read as one observation", () => {
  const legacy = { id: "l", quantityPlanted: 10, monitoredDate: "2026-08-01", healthyCount: 0, damagedCount: 0, deadCount: 10, totalMonitored: 10, reviewStatus: "Pending Review" };
  const view = monitoringResults(legacy);
  assert.equal(view.approved, null);
  assert.equal(view.condition, "Not Yet Monitored", "an unapproved record-level result is not the official condition");
  assert.equal(view.provisional.status, "Pending Review");
});

test("provisional results say whether they still await review", () => {
  const pending = monitoringResults(lifecycle([{ ...approved, reviewStatus: "Pending Review" }]));
  assert.equal(pending.provisional.awaitingReview, true);
  const earlyPending = monitoringResults(lifecycle([{ ...approved, observationType: "early", reviewStatus: "Pending Review" }]));
  assert.equal(earlyPending.provisional.awaitingReview, true);
  const returned = monitoringResults(lifecycle([{ ...approved, reviewStatus: "Returned for Rechecking" }]));
  assert.equal(returned.provisional.awaitingReview, false);
  const rejected = monitoringResults(lifecycle([{ ...approved, reviewStatus: "Rejected" }]));
  assert.equal(rejected.provisional.awaitingReview, false);
});
