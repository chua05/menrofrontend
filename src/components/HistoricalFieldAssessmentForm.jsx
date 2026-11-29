import { useRef, useState } from "react";
import { FiCamera, FiTrash2 } from "react-icons/fi";
import ModalDialog from "./ModalDialog";
import { historicalApi } from "../services/historicalPlantingRecordsApi";
import { UPLOAD_TIMEOUT_MS } from "../utils/requestTimeout";
import { focusFirstInvalid } from "../utils/formValidation";
import { isSupportedPhotoFile, photoAccept, photoMetadataProblem, readPhoto, UNSUPPORTED_PHOTO_MESSAGE } from "../utils/photoFile";
import { coverageLabel, validateHistoricalAssessment } from "../utils/historicalMonitoring";
import { manilaToday } from "../utils/historicalPlantingRecord";
import "../styles/official-planting.css";
import "../styles/historical-planting-records.css";

// MENRO Staff field assessment of a historical planting's Monitoring Lifecycle. It is saved as Pending Review
// and follows the existing Staff review and Admin approval; nothing here marks the trees monitored.
export default function HistoricalFieldAssessmentForm({ lifecycle, onClose, onSaved }) {
  const quantity = Number(lifecycle.quantityPlanted || 0);
  const today = manilaToday();
  const [form, setForm] = useState({ monitoredDate: today, totalMonitored: "", healthyCount: "", damagedCount: "", deadCount: "", maturityStatus: "", remarks: "", photo: null });
  const [photoProblem, setPhotoProblem] = useState(""), [errors, setErrors] = useState({}), [error, setError] = useState(""), [saving, setSaving] = useState(false);
  const root = useRef(null), input = useRef(null), key = useRef(crypto.randomUUID());
  const set = (field, value) => { setForm(current => ({ ...current, [field]: value })); setErrors(current => ({ ...current, [field]: "", ...(["healthyCount", "damagedCount", "totalMonitored"].includes(field) ? { deadCount: "" } : {}) })); key.current = crypto.randomUUID(); };

  async function choosePhoto(file) {
    if (input.current) input.current.value = "";
    if (!file) return;
    set("photo", file);
    if (!isSupportedPhotoFile(file)) { setPhotoProblem(UNSUPPORTED_PHOTO_MESSAGE); return; }
    try { setPhotoProblem(photoMetadataProblem(await readPhoto(file))?.message || ""); }
    catch { setPhotoProblem("This photo could not be read on this device. Remove it and add it again."); }
  }

  async function submit(event) {
    event.preventDefault(); if (saving) return;
    const validation = validateHistoricalAssessment(form, { quantity, today, photoProblem });
    setErrors(validation);
    if (Object.keys(validation).length) return focusFirstInvalid(() => root.current);
    setSaving(true); setError("");
    try {
      const data = new FormData();
      data.append("historicalRecordId", lifecycle.historicalRecordId);
      for (const field of ["monitoredDate", "totalMonitored", "healthyCount", "damagedCount", "deadCount", "maturityStatus", "remarks"]) data.append(field, String(form[field]).trim());
      data.append("photo", form.photo);
      const saved = await historicalApi("/monitoring", { method: "POST", body: data, headers: { "Idempotency-Key": key.current } }, UPLOAD_TIMEOUT_MS);
      onClose();
      onSaved?.(saved);
    } catch (failure) { setError(failure.message || "The field assessment could not be submitted."); }
    finally { setSaving(false); }
  }

  const aria = field => ({ "aria-invalid": errors[field] ? "true" : undefined, "aria-describedby": errors[field] ? `hfa-error-${field}` : undefined });
  const feedback = field => errors[field] && <small role="alert" className="pr-field-error" id={`hfa-error-${field}`}>{errors[field]}</small>;
  const count = (field, label) => <div className="pr-field"><label htmlFor={`hfa-${field}`}>{label} *</label>
    <input id={`hfa-${field}`} type="number" inputMode="numeric" min="0" step="1" value={form[field]} onChange={event => set(field, event.target.value)} {...aria(field)} />{feedback(field)}</div>;
  const title = "Submit Field Assessment";
  return <ModalDialog className="pr-official-backdrop" label={title} onClose={onClose} dismissible={!saving} busy={saving}>
    <section className="pr-official-dialog hpr-dialog">
      <h2>{title}</h2>
      <dl className="hpr-details-grid hfa-context">
        <div className="hpr-detail"><dt>Monitoring ID</dt><dd>{lifecycle.monitoringNumber || lifecycle.id}</dd></div>
        <div className="hpr-detail"><dt>Historical Record</dt><dd>{lifecycle.historicalRecordId}</dd></div>
        <div className="hpr-detail"><dt>Planting Site</dt><dd>{lifecycle.siteName || "—"}{lifecycle.barangay ? ` · ${lifecycle.barangay}` : ""}</dd></div>
        <div className="hpr-detail"><dt>Total Trees Planted</dt><dd>{quantity.toLocaleString()}</dd></div>
      </dl>
      <p className="pr-helper-text">The assessment is sent for MENRO Staff review and Admin approval. Only an approved assessment updates the survival results.</p>
      <form ref={root} onSubmit={submit} noValidate>
        <fieldset disabled={saving}>
          <div className="pr-official-grid">
            <div className="pr-field"><label htmlFor="hfa-monitoredDate">Date Monitored *</label>
              <input id="hfa-monitoredDate" type="date" max={today} min={lifecycle.startMonitoringDate || undefined} value={form.monitoredDate} onChange={event => set("monitoredDate", event.target.value)} {...aria("monitoredDate")} />{feedback("monitoredDate")}</div>
            <div className="pr-field"><label htmlFor="hfa-totalMonitored">Total Trees Checked *</label>
              <input id="hfa-totalMonitored" type="number" inputMode="numeric" min="1" max={quantity} step="1" value={form.totalMonitored} onChange={event => set("totalMonitored", event.target.value)} {...aria("totalMonitored")} aria-describedby={["hfa-coverage", errors.totalMonitored && "hfa-error-totalMonitored"].filter(Boolean).join(" ")} />
              <small id="hfa-coverage" className="pr-helper-text">{coverageLabel(form.totalMonitored, quantity) || `Up to ${quantity.toLocaleString()} trees.`}</small>{feedback("totalMonitored")}</div>
            {count("healthyCount", "Healthy")}
            {count("damagedCount", "Damaged (Living)")}
            {count("deadCount", "Dead")}
            <div className="pr-field"><label htmlFor="hfa-maturityStatus">Maturity Status *</label>
              <select id="hfa-maturityStatus" value={form.maturityStatus} onChange={event => set("maturityStatus", event.target.value)} {...aria("maturityStatus")}>
                <option value="">Select maturity status</option><option value="Immature">Immature</option><option value="Mature">Mature</option>
              </select>{feedback("maturityStatus")}</div>
          </div>
          <div className={`pr-field hpr-documents${errors.photo ? " pr-invalid-field" : ""}`}>
            <label htmlFor="hfa-photo">Geotagged Field Photo *</label>
            <div className="hpr-dropzone">
              <input ref={input} id="hfa-photo" type="file" hidden accept={photoAccept()} onChange={event => choosePhoto(event.target.files?.[0])} {...aria("photo")} />
              <button type="button" className="pr-secondary-button" onClick={() => input.current.click()}><FiCamera size={15} /> {form.photo ? "Replace Photo" : "Choose Photo"}</button>
              <span className="pr-helper-text">An original photo taken at the site during this assessment, with its GPS location.</span>
            </div>
            {form.photo && <ul className="hpr-file-list"><li><span><strong>{form.photo.name}</strong><small>{photoProblem ? "Location not verified" : "GPS location found"}</small></span>
              <button type="button" className="hpr-icon-button" aria-label={`Remove ${form.photo.name}`} onClick={() => { set("photo", null); setPhotoProblem(""); }}><FiTrash2 size={14} /></button></li></ul>}
            {(errors.photo || (form.photo && photoProblem)) && <small role="alert" className="pr-field-error" id="hfa-error-photo">{errors.photo || photoProblem}</small>}
          </div>
          <div className="pr-field"><label htmlFor="hfa-remarks">Remarks</label>
            <textarea id="hfa-remarks" rows={3} maxLength={1000} value={form.remarks} onChange={event => set("remarks", event.target.value)} {...aria("remarks")} />{feedback("remarks")}</div>
        </fieldset>
        {error && <p role="alert" className="pr-official-form-error">{error}</p>}
        <div className="pr-official-actions">
          <button type="button" className="pr-secondary-button" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="pr-primary-button" disabled={saving}>{saving ? "Submitting…" : "Submit for Staff Review"}</button>
        </div>
      </form>
    </section>
  </ModalDialog>;
}
