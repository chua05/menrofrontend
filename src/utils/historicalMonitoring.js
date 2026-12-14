// Tree Survival Monitoring of Historical Planting Records (lifecycles with sourceRecordType "HISTORICAL").
// The backend enforces every rule; these mirror it for the form and the monitoring table.

export const isHistoricalLifecycle = record => record?.sourceRecordType === "HISTORICAL";

const OUTSTANDING = new Set(["Pending Review", "Reviewed", "Returned for Rechecking"]);
export const hasOutstandingAssessment = record =>
  (record?.history || []).some(entry => Number(entry?.workflowVersion) >= 2 && (entry.observationType || "official") === "official" && OUTSTANDING.has(entry.reviewStatus));

// MENRO Staff may submit a field assessment when the lifecycle is open and no earlier assessment is unresolved.
export function canSubmitHistoricalAssessment(record, role) {
  return role === "staff" && isHistoricalLifecycle(record) && record.archived !== true &&
    record.status === "Available for Monitoring" && !hasOutstandingAssessment(record);
}

// Not Yet Monitored until an assessment is approved (computed by the backend).
export const historicalMonitoringStatus = record => record?.monitoringStatus || "Not Yet Monitored";

const whole = value => /^\d+$/.test(String(value ?? "").trim());

function hasIsoDateShape(value) {
  if (typeof value !== "string" || value.length !== 10 || value[4] !== "-" || value[7] !== "-") return false;
  for (let index = 0; index < value.length; index += 1) {
    if (index === 4 || index === 7) continue;
    if (value[index] < "0" || value[index] > "9") return false;
  }
  return true;
}

export function validateHistoricalAssessment(form, { quantity, today, photoProblem = "" }) {
  const errors = {};
  if (!hasIsoDateShape(String(form.monitoredDate || ""))) errors.monitoredDate = "Enter the date monitored.";
  else if (form.monitoredDate > today) errors.monitoredDate = "Date monitored cannot be in the future.";
  const total = Number(form.totalMonitored);
  if (!whole(form.totalMonitored) || total <= 0 || total > quantity) errors.totalMonitored = `Enter 1 to ${quantity} trees checked.`;
  for (const field of ["healthyCount", "damagedCount", "deadCount"]) if (!whole(form[field])) errors[field] = "Enter a whole number (0 or more).";
  if (!errors.totalMonitored && !errors.healthyCount && !errors.damagedCount && !errors.deadCount &&
      Number(form.healthyCount) + Number(form.damagedCount) + Number(form.deadCount) !== total) {
    errors.deadCount = "Healthy, Damaged (Living) and Dead must add up to Total Trees Checked.";
  }
  if (!["Immature", "Mature"].includes(form.maturityStatus)) errors.maturityStatus = "Select the maturity status.";
  if (!form.photo) errors.photo = "Add an original geotagged photo of the field assessment.";
  else if (photoProblem) errors.photo = photoProblem;
  if (String(form.remarks || "").length > 1000) errors.remarks = "Use at most 1000 characters.";
  return errors;
}

export const coverageLabel = (checked, quantity) => {
  const total = Number(checked);
  if (!Number.isFinite(total) || total <= 0 || !quantity) return "";
  return total === quantity ? "Full count of the planting" : `Partial check: ${total} of ${quantity} trees`;
};

// Survival policy of the backend (monitoring.service calculateSurvivalRate): damaged-but-living trees survive.
export function survivalRate(healthy, damaged, total) {
  const monitored = Number(total);
  if (!Number.isFinite(monitored) || monitored <= 0) return null;
  return Number((((Number(healthy) + Number(damaged)) / monitored) * 100).toFixed(2));
}

// The latest Admin-approved official assessment (the only results that count); pending, reviewed, returned and
// rejected assessments are never shown as results. Approval mirrors the backend isValidatedMonitoringObservation.
// adminDecidedAt arrives as an ISO string or a serialized Firestore Timestamp ({ _seconds } / { seconds }).
function decidedAt(value) {
  const seconds = value?._seconds ?? value?.seconds;
  const time = Number.isFinite(Number(seconds)) && seconds !== undefined ? Number(seconds) * 1000 : new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}
export function latestApprovedAssessment(lifecycle) {
  const approved = (lifecycle?.history || []).filter(entry => Number(entry?.workflowVersion) >= 2 && (entry.observationType || "official") === "official" &&
    entry.reviewStatus === "Approved" && entry.adminDecision === "Approve" && Boolean(entry.adminDecidedBy) && Boolean(entry.adminDecidedAt))
    // Latest monitoring date; on the same date, the latest Admin decision.
    .sort((a, b) => String(a.monitoredDate || "").localeCompare(String(b.monitoredDate || "")) || decidedAt(a.adminDecidedAt) - decidedAt(b.adminDecidedAt));
  const latest = approved.at(-1);
  if (!latest) return null;
  const stored = Number(latest.survivalRate);
  return { ...latest, survivalRate: latest.survivalRate !== undefined && latest.survivalRate !== null && Number.isFinite(stored)
    ? stored : survivalRate(latest.healthyCount, latest.damagedCount, latest.totalMonitored) };
}
