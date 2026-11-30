import { FiActivity } from "react-icons/fi";
import HistoricalMonitoringSummary from "./HistoricalMonitoringSummary";
import { PREVIOUS_MONITORING, PREVIOUS_MONITORING_LABELS, PREVIOUS_MONITORING_NOTES_MAX } from "../utils/historicalPlantingRecord";

const Item = ({ label, children }) => <div className="hpr-detail"><dt>{label}</dt><dd>{children || "—"}</dd></div>;

// Section 4 of the Add/Edit Historical Planting Record form (MENRO Admin). The monitoring reference is read-only and
// derived from the planting fields above; the only inputs are whether the planting was monitored before encoding and,
// if so, reference notes. Survival results are recorded by MENRO Staff as field assessments in Survival Monitoring.
export default function HistoricalSurvivalMonitoringSection({ form, reference, editing, update, aria, feedback }) {
  return <section className="pr-section hpr-section" aria-labelledby="hpr-section-monitoring">
    <div className="pr-section-header"><h3 id="hpr-section-monitoring"><FiActivity size={15} /> 4. Survival Monitoring Information</h3></div>
    <h4 className="hpr-label">Monitoring Reference</h4>
    <dl className="hpr-details-grid" aria-label="Monitoring reference">
      <Item label="Historical Record ID">{reference.recordId}</Item>
      <Item label="Planting Site">{reference.site}</Item>
      <Item label="Barangay">{reference.barangay}</Item>
      <Item label="Original Planting Date">{reference.plantingDate}</Item>
      <Item label="Coordinates">{reference.coordinates}</Item>
      <Item label="Trees Planted">{reference.species.map(([name, quantity]) => `${name}: ${quantity.toLocaleString()}`).join(", ")}</Item>
      <Item label="Total Trees Planted">{reference.totalPlanted.toLocaleString()}</Item>
      <Item label="Supporting Documents">{reference.documents}</Item>
    </dl>
    <p className="pr-helper-text" role="status">{reference.eligibility}</p>

    <div className="pr-field" role="radiogroup" aria-labelledby="hpr-previous-monitoring-label" {...aria("previousMonitoringStatus")}>
      <span className="hpr-label" id="hpr-previous-monitoring-label">Previous Monitoring {editing && !form.previousMonitoringStatus ? "(Not stated)" : "*"}</span>
      {Object.values(PREVIOUS_MONITORING).map(value => <label key={value} className="hpr-radio">
        <input type="radio" name="hpr-previous-monitoring" value={value} checked={form.previousMonitoringStatus === value}
          onChange={() => update("previousMonitoringStatus", value)} /> {PREVIOUS_MONITORING_LABELS[value]}
      </label>)}
      {feedback("previousMonitoringStatus")}
    </div>
    {form.previousMonitoringStatus === PREVIOUS_MONITORING.OUTSIDE_SYSTEM && <div className="pr-field"><label htmlFor="hpr-previous-monitoring-notes">Previous Monitoring Notes *</label>
      <textarea id="hpr-previous-monitoring-notes" rows={3} maxLength={PREVIOUS_MONITORING_NOTES_MAX} value={form.previousMonitoringNotes}
        placeholder="e.g. CENRO survival count, March 2021; report filed at MENRO office" onChange={event => update("previousMonitoringNotes", event.target.value)} {...aria("previousMonitoringNotes")} />
      {feedback("previousMonitoringNotes")}
      <small className="pr-helper-text">Reference only. Attach the monitoring report under Historical Photos or Supporting Documents.</small></div>}
    <p className="pr-helper-text">Survival results are not entered here. MENRO Staff record them as field assessments in Survival Monitoring, and they count in official analytics only after Staff review and Admin approval.</p>
    {editing && <HistoricalMonitoringSummary record={editing} />}
  </section>;
}
