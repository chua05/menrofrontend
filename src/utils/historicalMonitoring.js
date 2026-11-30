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

export function validateHistoricalAssessment(form, { quantity, today, photoProblem = "" }) {
  const errors = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(form.monitoredDate || ""))) errors.monitoredDate = "Enter the date monitored.";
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
// rejected assessments are never shown as results.
export function latestApprovedAssessment(lifecycle) {
  const approved = (lifecycle?.history || []).filter(entry => Number(entry?.workflowVersion) >= 2 && (entry.observationType || "official") === "official" &&
    entry.reviewStatus === "Approved" && entry.adminDecision === "Approve")
    .sort((a, b) => String(a.monitoredDate || "").localeCompare(String(b.monitoredDate || "")));
  const latest = approved.at(-1);
  return latest ? { ...latest, survivalRate: survivalRate(latest.healthyCount, latest.damagedCount, latest.totalMonitored) } : null;
}
