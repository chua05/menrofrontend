// A monitoring lifecycle's latest Admin-approved (validated) result and, kept apart, its latest submission when that
// submission is not the approved one. The approved result is the official one; a newer pending, returned or rejected
// submission is provisional and never replaces it. A partial check (fewer trees than the cohort) gives no final
// survival rate. Uses the same validation rule as the official figures (isOfficialMonitoringObservation).
import { isFullMonitoringObservation, isOfficialMonitoringObservation } from "./monitoringForm.js";

const count = (value) => (Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : 0);
const seconds = (value) => Number(value?.seconds ?? value?._seconds ?? 0) || (Date.parse(value || "") / 1000) || 0;

// Same as the Survival Monitoring condition rule: all checked trees dead → Dead; any damaged or dead → Damaged.
function conditionOf(healthy, damaged, dead, total) {
  if (total <= 0) return "Not Yet Monitored";
  if (dead === total) return "Dead";
  return damaged > 0 || dead > 0 ? "Damaged" : "Healthy";
}

function resultOf(entry, lifecycle) {
  const healthy = count(entry.healthyCount ?? entry.healthy);
  const damaged = count(entry.damagedCount ?? entry.damaged);
  const dead = count(entry.deadCount ?? entry.dead);
  const total = count(entry.totalMonitored ?? entry.totalChecked) || healthy + damaged + dead;
  const fullCount = isFullMonitoringObservation(entry, lifecycle);
  return { date: dateOf(entry), healthy, damaged, dead, total, fullCount,
    survivalRate: fullCount && total > 0 ? Number((((healthy + damaged) / total) * 100).toFixed(2)) : null,
    condition: conditionOf(healthy, damaged, dead, total) };
}

const STATUS_LABELS = { approved: "Approved", reviewed: "Reviewed", rejected: "Rejected", invalid: "Rejected", "returned for rechecking": "Returned for Rechecking" };
function statusOf(entry) {
  if (entry.observationType === "early") return "Early observation";
  const raw = String(entry.reviewStatus || entry.staffReviewStatus || entry.verificationStatus || "").trim();
  return STATUS_LABELS[raw.toLowerCase()] || raw || "Pending Review";
}

// Still waiting for a review decision (not returned, rejected or invalid); early observations included.
const AWAITING = new Set(["", "pending", "pending review", "reviewed", "needs review", "passed automated check", "flagged"]);
const awaitingReview = (entry) => AWAITING.has(String(entry.reviewStatus || entry.staffReviewStatus || entry.verificationStatus || "").trim().toLowerCase());

const dateOf = (entry) => String(entry.monitoredDate || entry.monitoringDate || entry.date || "").slice(0, 10);
// A record without a history list keeps one observation on the record itself (older records), as the backend reads it.
const historyOf = (lifecycle) => (Array.isArray(lifecycle.history) ? lifecycle.history
  : lifecycle.monitoredDate || lifecycle.monitoringDate || lifecycle.createdAt ? [{ ...lifecycle }] : []);

export function monitoringResults(lifecycle = {}) {
  const history = historyOf(lifecycle)
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => dateOf(a.entry).localeCompare(dateOf(b.entry)) ||
      seconds(a.entry.monitoredAt || a.entry.createdAt) - seconds(b.entry.monitoredAt || b.entry.createdAt) || a.index - b.index)
    .map(({ entry }) => entry);
  if (!history.length) return { approved: null, provisional: null, condition: "Not Yet Monitored" };
  const approvedEntry = history.filter((entry) => isOfficialMonitoringObservation(entry, lifecycle)).at(-1) || null;
  const latest = history.at(-1);
  const approved = approvedEntry ? resultOf(approvedEntry, lifecycle) : null;
  const provisional = latest !== approvedEntry ? { ...resultOf(latest, lifecycle), status: statusOf(latest), awaitingReview: awaitingReview(latest) } : null;
  return { approved, provisional, condition: approved ? approved.condition : "Not Yet Monitored" };
}
