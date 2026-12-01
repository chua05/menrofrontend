import { useEffect, useState } from "react";
import { historicalApi } from "../services/historicalPlantingRecordsApi";
import { coverageLabel, historicalMonitoringStatus, latestApprovedAssessment } from "../utils/historicalMonitoring";
import { HISTORICAL_STATUS, formatDisplayDate } from "../utils/historicalPlantingRecord";
import { formatRate } from "../utils/survivalFormat";

const Field = ({ label, children }) => <div className="hpr-detail"><dt>{label}</dt><dd>{children === null || children === undefined || children === "" ? "—" : children}</dd></div>;

// The linked Monitoring Lifecycle of a historical record, read-only. Results shown are the latest Admin-approved
// field assessment only (Tree Survival Monitoring stays a separate Staff process).
export default function HistoricalMonitoringSummary({ record }) {
  const [lifecycle, setLifecycle] = useState(null), [error, setError] = useState("");
  useEffect(() => {
    if (!record.monitoringLifecycleId) return undefined;
    let active = true;
    historicalApi(`/monitoring/${encodeURIComponent(record.monitoringLifecycleId)}`)
      .then(data => { if (active) setLifecycle(data); })
      .catch(() => { if (active) setError("Monitoring status is unavailable right now."); });
    return () => { active = false; };
  }, [record.monitoringLifecycleId]);
  if (!record.monitoringLifecycleId) return <p className="pr-helper-text">{record.recordStatus === HISTORICAL_STATUS.RECORDED
    ? "No monitoring lifecycle is linked yet. It is registered when the record is next saved." : "Archived records are not monitored."}</p>;
  const approved = lifecycle ? latestApprovedAssessment(lifecycle) : null;
  const quantity = Number(lifecycle?.quantityPlanted || record.totalTreesPlanted || 0);
  return <dl className="hpr-details-grid">
    <Field label="Monitoring ID">{record.monitoringNumber || record.monitoringLifecycleId}</Field>
    <Field label="Monitoring Status">{lifecycle ? historicalMonitoringStatus(lifecycle) : error || "Loading…"}</Field>
    {lifecycle && <Field label="Monitoring Period">{lifecycle.startMonitoringDate ? `${formatDisplayDate(lifecycle.startMonitoringDate)} to ${formatDisplayDate(lifecycle.monitoringEndDate)}` : ""}</Field>}
    {lifecycle && <Field label="Latest Approved Condition">{historicalMonitoringStatus(lifecycle) === "Monitored" ? lifecycle.condition : "Not Yet Monitored"}</Field>}
    {approved && <>
      <Field label="Date Monitored">{formatDisplayDate(approved.monitoredDate)}</Field>
      <Field label="Total Trees Monitored">{Number(approved.totalMonitored).toLocaleString()}</Field>
      <Field label="Healthy">{Number(approved.healthyCount).toLocaleString()}</Field>
      <Field label="Damaged (Living)">{Number(approved.damagedCount).toLocaleString()}</Field>
      <Field label="Dead">{Number(approved.deadCount).toLocaleString()}</Field>
      <Field label="Monitoring Coverage">{coverageLabel(approved.totalMonitored, quantity)}</Field>
      <Field label="Survival Rate">{approved.survivalRate === null ? "" : formatRate(approved.survivalRate)}</Field>
    </>}
  </dl>;
}
