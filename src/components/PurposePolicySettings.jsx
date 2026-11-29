import { useEffect, useState } from "react";
import { authenticatedFetch } from "../services/authenticatedApi";
import LoadingIndicator from "./LoadingIndicator";
async function api(options) {
  const response = await authenticatedFetch("/purpose-policies", options); const body = await response.json();
  if (!response.ok) throw new Error(body.message || "Policy settings unavailable."); return body.data;
}
// Stored values stay the backend's codes; only their labels are readable.
const LABEL = { REQUIRED: "Required", OPTIONAL: "Optional", NOT_REQUIRED: "Not required", CONDITIONAL: "Conditional",
  NONE: "None", STAFF_SPOT_CHECK: "Staff spot-check", PERMANENT_SAMPLE: "Permanent sample" };
const options = values => values.map(value => <option key={value} value={value}>{LABEL[value]}</option>);
const SAMPLING_NUMBERS = [["percentage", "Sampling percentage", 0.01, 100, "Above 0, up to 100."], ["minimum", "Minimum sample count", 1, 10000, "Leave blank to keep pending."],
  ["firstVisitDelayWeeks", "First visit delay (weeks)", 0, 10000, "Leave blank to keep pending."], ["intervalMonths", "Later visit interval (months)", 1, 120, "1 to 120 months."]];
const SAMPLING_TEXT = [["speciesAllocationProcedure", "Approved species allocation procedure"], ["physicalSelectionProcedure", "Approved physical random selection procedure"]];

export default function PurposePolicySettings() {
  const [data, setData] = useState(null), [error, setError] = useState(""), [saving, setSaving] = useState(false), [reason, setReason] = useState("");
  useEffect(() => { let active = true; api().then(value => { if (active) setData(value); }).catch(failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, []);
  function purpose(index, field, value) { setData(current => ({ ...current, purposes: current.purposes.map((row, i) => i === index ? { ...row, [field]: value } : row) })); }
  async function save(event) {
    event.preventDefault(); if (saving) return;
    setSaving(true); setError("");
    try { const updated = await api({ method: "PUT", body: JSON.stringify({ expectedVersion: data.version, purposes: data.purposes, sampling: data.sampling, effectiveDate: data.effectiveDate, reason }) }); setData(updated); setReason(""); }
    catch (failure) { setError(failure.message); } finally { setSaving(false); }
  }
  return <section className="settings-card pp-card" aria-labelledby="pp-title">
    <div className="pp-head">
      <div>
        <h2 id="pp-title">Purpose reporting and permanent sample policies</h2>
        <p>Admin-only, versioned settings for new approvals. Thresholds, minimums and procedures left blank stay pending. Saving does not start automatic sampling or create visits.</p>
      </div>
      {data && <dl className="pp-version"><dt>Policy version</dt><dd>{data.version}</dd><dt>Updated by</dt><dd>{data.updatedBy || "Initial template awaiting Admin configuration"}</dd></dl>}
    </div>
    {error && <p role="alert" className="pp-error">{error}</p>}
    {!data ? !error && <LoadingIndicator message="Loading purpose policies…" /> : <form onSubmit={save} className="pp-form">
      <label className="settings-field pp-date"><span>Effective date</span><input type="date" required value={data.effectiveDate || ""} onChange={event => setData(current => ({ ...current, effectiveDate: event.target.value }))} /></label>

      <fieldset className="pp-group">
        <legend>Reporting and monitoring by purpose</legend>
        <div className="pp-table-wrap">
          <table className="pp-table">
            <thead><tr><th scope="col">Purpose</th><th scope="col">Planting report</th><th scope="col">Monitoring</th><th scope="col">Released quantity threshold</th><th scope="col">Organization rule</th></tr></thead>
            <tbody>{data.purposes.map((row, index) => <tr key={row.purpose}>
              <th scope="row">{row.purpose}</th>
              <td><select aria-label={`Planting report for ${row.purpose}`} value={row.reporting} onChange={event => purpose(index, "reporting", event.target.value)}>{options(["REQUIRED", "OPTIONAL", "NOT_REQUIRED", "CONDITIONAL"])}</select></td>
              <td><select aria-label={`Monitoring for ${row.purpose}`} value={row.monitoring} onChange={event => purpose(index, "monitoring", event.target.value)}>{options(["NONE", "STAFF_SPOT_CHECK", "PERMANENT_SAMPLE"])}</select></td>
              <td><input aria-label={`Released quantity threshold for ${row.purpose}`} placeholder="Pending" type="number" min="1" step="1" value={row.quantityThreshold ?? ""} onChange={event => purpose(index, "quantityThreshold", event.target.value === "" ? null : Number(event.target.value))} /></td>
              <td className="pp-org">
                <select aria-label={`Organization reporting for ${row.purpose}`} value={row.organizationCondition?.reporting || ""} onChange={event => purpose(index, "organizationCondition", event.target.value ? { reporting: event.target.value, monitoring: "NONE", reason: "" } : null)}><option value="">Decided per request by Admin</option>{options(["REQUIRED", "OPTIONAL", "NOT_REQUIRED"])}</select>
                {row.organizationCondition && <>
                  <select aria-label={`Organization monitoring for ${row.purpose}`} value={row.organizationCondition.monitoring} onChange={event => purpose(index, "organizationCondition", { ...row.organizationCondition, monitoring: event.target.value })}>{options(["NONE", "STAFF_SPOT_CHECK", "PERMANENT_SAMPLE"])}</select>
                  <input aria-label={`Organization policy reason for ${row.purpose}`} placeholder="Reason for the organization rule" required value={row.organizationCondition.reason} maxLength={1000} onChange={event => purpose(index, "organizationCondition", { ...row.organizationCondition, reason: event.target.value })} />
                </>}
              </td>
            </tr>)}</tbody>
          </table>
        </div>
      </fieldset>

      <fieldset className="pp-group">
        <legend>New permanent sample cohorts</legend>
        <div className="pp-grid">{SAMPLING_NUMBERS.map(([key, label, min, max, help]) => <div key={key} className="settings-field"><label htmlFor={`pp-${key}`} className="settings-label">{label}</label>
          <input id={`pp-${key}`} aria-describedby={`pp-${key}-help`} type="number" min={min} max={max} step={key === "percentage" ? "any" : "1"} placeholder={key === "minimum" || key === "firstVisitDelayWeeks" ? "Pending" : undefined} value={data.sampling[key] ?? ""} onChange={event => setData(current => ({ ...current, sampling: { ...current.sampling, [key]: event.target.value === "" ? null : Number(event.target.value) } }))} />
          <small id={`pp-${key}-help`} className="pp-help">{help}</small></div>)}</div>
        <div className="pp-grid pp-grid-wide">{SAMPLING_TEXT.map(([key, label]) => <label key={key} className="settings-field"><span>{label}</span>
          <textarea rows={3} placeholder="Pending until approved by MENRO" value={data.sampling[key] || ""} maxLength={2000} onChange={event => setData(current => ({ ...current, sampling: { ...current.sampling, [key]: event.target.value.trim() ? event.target.value : null } }))} /></label>)}</div>
      </fieldset>

      <div className="pp-footer">
        <div className="settings-field pp-reason"><label htmlFor="pp-reason" className="settings-label">Reason for this policy version</label>
          <textarea id="pp-reason" aria-describedby="pp-reason-help" rows={2} required value={reason} maxLength={1000} onChange={event => setReason(event.target.value)} />
          <small id="pp-reason-help" className="pp-help">Saved in the policy history with your name.</small></div>
        <button type="submit" className="settings-btn-primary" disabled={saving}>{saving ? "Saving policy…" : "Save policy version"}</button>
      </div>
    </form>}
  </section>;
}
