import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FiFileText, FiMapPin, FiPlus, FiTrash2, FiUploadCloud } from "react-icons/fi";
import ModalDialog from "./ModalDialog";
import LoadingIndicator from "./LoadingIndicator";
import HistoricalSurvivalMonitoringSection from "./HistoricalSurvivalMonitoringSection";
import { historicalApi } from "../services/historicalPlantingRecordsApi";
import { UPLOAD_TIMEOUT_MS, WRITE_TIMEOUT_MS, isAmbiguousWriteFailure } from "../utils/requestTimeout";
import { backendFieldErrors, focusFirstInvalid, retainInvalidFieldMessages } from "../utils/formValidation";
import { withoutObjectKey } from "../utils/withoutObjectKey";
import {
  DEFAULT_PURPOSES, DOCUMENT_ACCEPT, HISTORICAL_LIMITS, REFERENCE_TYPE_LABELS, documentListError, emptyReferenceRow, emptyTreeRow, selectedTreeChoice, treeNameChoices,
  DUPLICATE_CODES, formFromRecord, formatDisplayDate, historicalRecordBody, initialHistoricalForm, manilaToday, monitoringReference, siteLocation, totalTreesPlanted, validateHistoricalForm,
} from "../utils/historicalPlantingRecord";

import "../styles/official-planting.css";
import "../styles/historical-planting-records.css";

function DocumentPicker({ files, onChange, error, disabled }) {
  const id = useId(), input = useRef(null), helpId = `${id}-help`, errorId = `${id}-error`;
  function add(list) {
    if (disabled) return;
    const next = [...files, ...list];
    onChange(next, documentListError(next));
    if (input.current) input.current.value = "";
  }
  const remove = index => { const next = files.filter((_, i) => i !== index); onChange(next, documentListError(next)); };
  const describedBy = `${helpId}${error ? ` ${errorId}` : ""}`;
  return <div className={`pr-field hpr-documents${error ? " pr-invalid-field" : ""}`}>
    <label htmlFor={id}>Historical Photos or Supporting Documents</label>
    <div className="hpr-dropzone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); add([...event.dataTransfer.files]); }}>
      <input ref={input} id={id} type="file" multiple hidden accept={DOCUMENT_ACCEPT} disabled={disabled} aria-invalid={error ? "true" : undefined} aria-describedby={describedBy} onChange={event => add([...event.target.files])} />
      <button type="button" className="pr-secondary-button" disabled={disabled} aria-describedby={describedBy} onClick={() => input.current.click()}><FiUploadCloud size={15} /> Choose Files</button>
      <span id={helpId} className="pr-helper-text">Optional. Up to {HISTORICAL_LIMITS.documentsPerUpload} PDF, JPEG, PNG or DOCX files, 10 MB each. Scanned or older photos are accepted; geo-tagging is not required.</span>
    </div>
    {files.length > 0 && <ul className="hpr-file-list" aria-label="Selected files">
      {files.map((file, index) => <li key={`${file.name}-${file.size}-${index}`}>
        <FiFileText size={15} aria-hidden="true" />
        <span><strong>{file.name}</strong><small>{(file.size / 1024).toFixed(1)} KB</small></span>
        <button type="button" className="hpr-icon-button" disabled={disabled} aria-label={`Remove ${file.name}`} onClick={() => remove(index)}><FiTrash2 size={14} /></button>
      </li>)}
    </ul>}
    {error && <small className="pr-field-error" id={errorId} role="alert">{error}</small>}
  </div>;
}

// record: an existing Recorded record to edit (MENRO Admin). Without it the form creates a new record.
export default function HistoricalPlantingRecordForm({ record: editing = null, onClose, onSaved }) {
  const [form, setForm] = useState(() => editing ? formFromRecord(editing) : initialHistoricalForm());
  const [editReason, setEditReason] = useState("");
  // { code, rows } after MENRO reports an exact or possible duplicate for the entered planting.
  const [duplicates, setDuplicates] = useState(null);
  const [files, setFiles] = useState([]);
  const [sites, setSites] = useState([]), [purposes, setPurposes] = useState(DEFAULT_PURPOSES), [species, setSpecies] = useState(null);
  const [speciesFailed, setSpeciesFailed] = useState(false), [speciesReload, setSpeciesReload] = useState(0);
  // Species already stored on the record being edited stay selectable even if inventory no longer lists them.
  const preservedSpecies = useMemo(() => (editing?.treesPlanted || []).map(row => row.treeName).filter(Boolean), [editing]);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({}), [error, setError] = useState("");
  // Once the record is saved only the document upload can be retried; the record is never sent twice.
  const [saved, setSaved] = useState(null);
  const root = useRef(null), errorRef = useRef(null);
  // Reused for retries of the same data so MENRO answers with the saved record instead of a duplicate.
  const submissionKey = useRef(crypto.randomUUID());

  useEffect(() => {
    let active = true;
    // Sites and options load independently: a sites failure shows the form error, while an options failure
    // (or a malformed species list) shows the species load error with Retry.
    const loadSites = historicalApi("/sites").then(siteRows => {
      if (!active) return;
      const list = Array.isArray(siteRows) ? siteRows : Array.isArray(siteRows?.sites) ? siteRows.sites : [];
      setSites(list.filter(site => String(site.status || "active").toLowerCase() !== "archived")
        .sort((a, b) => String(a.siteName || "").localeCompare(String(b.siteName || ""))));
    }).catch(failure => { if (active) setError(failure.message || "Planting sites could not be loaded. Please retry."); });
    const loadOptions = historicalApi("/historical-planting-records/options").catch(() => null).then(options => {
      if (!active) return;
      if (Array.isArray(options?.purposes) && options.purposes.length) setPurposes(options.purposes);
      if (Array.isArray(options?.speciesCatalog)) { setSpecies(options.speciesCatalog.map(row => row.treeName).filter(Boolean)); setSpeciesFailed(false); }
      else setSpeciesFailed(true);
    });
    Promise.all([loadSites, loadOptions]).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [speciesReload]);

  useEffect(() => { if (error) errorRef.current?.scrollIntoView?.({ block: "nearest" }); }, [error]);

  const selectedSite = useMemo(() => sites.find(site => String(site.id) === String(form.siteId)) || null, [sites, form.siteId]);
  const location = siteLocation(selectedSite);
  const total = totalTreesPlanted(form.treesPlanted);

  const changed = () => { submissionKey.current = crypto.randomUUID(); setDuplicates(null); };
  const clear = (...keys) => setErrors(current => keys.reduce((next, key) => withoutObjectKey(next, key), current));
  function update(field, value) { setForm(current => ({ ...current, [field]: value })); clear(field, ...(field === "plantingPurpose" ? ["plantingPurposeDetail"] : field === "previousMonitoringStatus" ? ["previousMonitoringNotes"] : [])); changed(); }
  function updateRow(list, index, field, value, errorKey) {
    setForm(current => ({ ...current, [list]: current[list].map((row, i) => i === index ? { ...row, [field]: value } : row) }));
    clear(errorKey, list); changed();
  }
  function addRow(list, make) { setForm(current => ({ ...current, [list]: [...current[list], make()] })); clear(list); changed(); }
  // Row errors are index-based, so clear them all when a row is removed.
  function removeRow(list, index) {
    setForm(current => ({ ...current, [list]: current[list].filter((_, i) => i !== index) }));
    setErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(list))));
    changed();
  }

  const aria = key => ({ "aria-invalid": errors[key] ? "true" : undefined, "aria-describedby": errors[key] ? `hpr-error-${key.replace(/\./g, "-")}` : undefined });
  const feedback = key => errors[key] && <small role="alert" className="pr-field-error" id={`hpr-error-${key.replace(/\./g, "-")}`}>{errors[key]}</small>;

  async function uploadDocuments(record) {
    const data = new FormData(); files.forEach(file => data.append("documents", file));
    return historicalApi(`/historical-planting-records/${encodeURIComponent(record.id)}/documents`, { method: "PUT", body: data }, UPLOAD_TIMEOUT_MS);
  }

  async function save(event, { confirmPossibleDuplicate = false } = {}) {
    event?.preventDefault(); if (saving) return;
    if (!saved) {
      const validation = validateHistoricalForm(form, { sites, files, speciesOptions: species, preservedSpecies, creating: !editing });
      if (editing && !editReason.trim()) validation.editReason = "Enter the reason for this change.";
      else if (editReason.trim().length > 1000) validation.editReason = "Use at most 1000 characters.";
      setErrors(retainInvalidFieldMessages(validation, errors));
      if (Object.keys(validation).length) { setError("Complete the highlighted fields before saving."); return focusFirstInvalid(() => root.current); }
    }
    setSaving(true); setError("");
    let record = saved, completed = false;
    try {
      if (!record) {
        const confirm = confirmPossibleDuplicate ? { confirmPossibleDuplicate: true } : {};
        if (editing) {
          const body = historicalRecordBody(form, ""); delete body.clientSubmissionId;
          record = await historicalApi(`/historical-planting-records/${encodeURIComponent(editing.id)}`, { method: "PATCH",
            body: JSON.stringify({ ...body, ...confirm, editReason: editReason.trim(), expectedVersion: editing.version }) }, WRITE_TIMEOUT_MS);
        } else {
          record = await historicalApi("/historical-planting-records", { method: "POST", body: JSON.stringify({ ...historicalRecordBody(form, submissionKey.current), ...confirm }) }, WRITE_TIMEOUT_MS);
        }
        setSaved(record); setDuplicates(null);
      }
      if (files.length) record = await uploadDocuments(record);
      completed = true;
    } catch (failure) {
      if (record) {
        // The record is saved; only its files failed. Keep the files selected for a retry.
        const detail = backendFieldErrors(failure).documents || failure.message;
        setErrors(current => ({ ...current, documents: detail }));
        setError(`Historical record ${record.historicalRecordId} is saved. The files were not uploaded: ${failure.message} Select Retry File Upload, or close and add them later.`);
      } else if ([DUPLICATE_CODES.EXACT, DUPLICATE_CODES.POSSIBLE].includes(failure.code)) {
        setDuplicates({ code: failure.code, rows: failure.duplicates });
        setErrors(backendFieldErrors(failure));
        setError(failure.code === DUPLICATE_CODES.EXACT ? `${failure.message} Review the existing record instead of encoding it again.` : failure.message);
      } else if (isAmbiguousWriteFailure(failure)) {
        setError(editing ? "MENRO did not confirm the change in time. Close the form and refresh the record to see whether it was saved."
          : "MENRO did not confirm the save in time. It may already be saved. Keep the form unchanged and select Save Historical Record again; it will not be recorded twice.");
      } else {
        const fields = backendFieldErrors(failure);
        if (Object.keys(fields).length) { setErrors(fields); focusFirstInvalid(() => root.current); }
        setError(failure.message);
      }
    } finally { setSaving(false); }
    if (!completed) return;
    onClose();
    try { onSaved?.(record); } catch { /* the parent reports refresh problems */ }
  }

  const locked = saving || Boolean(saved);
  const title = editing ? `Edit Historical Record ${editing.historicalRecordId}` : "Add Historical Planting Record";
  return <ModalDialog className="pr-official-backdrop" label={title} onClose={onClose} dismissible={!saving} busy={saving}>
    <section className="pr-official-dialog hpr-dialog">
      <h2 id="hpr-form-title">{title}</h2>
      {editing ? <p className="pr-helper-text hpr-intro">Correct the details of this Recorded historical planting. The record keeps its ID and original Recorded By/At; your change and its reason are added to the record history.</p> :
      <p className="pr-helper-text hpr-intro">Encode a planting activity that took place before this system was used. The record is saved as <strong>Recorded</strong> without Staff review or Admin approval, and does not create seedling requests or distributions or change inventory.</p>}
      {loading ? <>{error && <p role="alert" className="pr-official-form-error">{error}</p>}<LoadingIndicator message="Loading planting sites…" /></> :
        <form ref={root} onSubmit={save} noValidate aria-labelledby="hpr-form-title">
          <fieldset disabled={locked}>
            <section className="pr-section hpr-section" aria-labelledby="hpr-section-planting">
              <div className="pr-section-header"><h3 id="hpr-section-planting"><FiMapPin size={15} /> 1. Planting Information</h3></div>
              <div className="pr-official-grid">
                <div className="pr-field hpr-span"><label htmlFor="hpr-event">Planting Event Name *</label>
                  <input id="hpr-event" value={form.plantingEventName} maxLength={HISTORICAL_LIMITS.eventName} placeholder="e.g. 2019 Coastal Mangrove Planting" onChange={event => update("plantingEventName", event.target.value)} {...aria("plantingEventName")} />{feedback("plantingEventName")}</div>
                <div className="pr-field"><label htmlFor="hpr-date">Original Planting Date *</label>
                  <input id="hpr-date" type="date" min={`${HISTORICAL_LIMITS.earliestYear}-01-01`} max={manilaToday()} value={form.originalPlantingDate} onChange={event => update("originalPlantingDate", event.target.value)} {...aria("originalPlantingDate")} />{feedback("originalPlantingDate")}</div>
                <div className="pr-field"><label htmlFor="hpr-purpose">Planting Purpose *</label>
                  <select id="hpr-purpose" value={form.plantingPurpose} onChange={event => update("plantingPurpose", event.target.value)} {...aria("plantingPurpose")}>
                    <option value="">Select a planting purpose</option>{purposes.map(purpose => <option key={purpose} value={purpose}>{purpose}</option>)}
                  </select>{feedback("plantingPurpose")}</div>
                {form.plantingPurpose === "Other" && <div className="pr-field hpr-span"><label htmlFor="hpr-purpose-detail">Specify Planting Purpose *</label>
                  <input id="hpr-purpose-detail" value={form.plantingPurposeDetail} maxLength={HISTORICAL_LIMITS.purposeDetail} onChange={event => update("plantingPurposeDetail", event.target.value)} {...aria("plantingPurposeDetail")} />{feedback("plantingPurposeDetail")}</div>}
                <div className="pr-field hpr-span"><label htmlFor="hpr-site">Planting Site *</label>
                  <select id="hpr-site" value={form.siteId} onChange={event => update("siteId", event.target.value)} {...aria("siteId")}>
                    <option value="">{sites.length ? "Select a planting site" : "No active planting sites are available"}</option>
                    {sites.map(site => <option key={site.id} value={site.id}>{site.siteName || site.siteId}{site.barangay ? ` — ${site.barangay}` : ""}</option>)}
                  </select>{feedback("siteId")}</div>
                <label>Barangay<input readOnly value={location.barangay} placeholder="Auto-filled from the planting site" aria-describedby="hpr-site-derived" /></label>
                <label>Coordinates<input readOnly value={location.coordinates || (selectedSite ? "Not recorded for this site" : "")} placeholder="Auto-filled from the planting site" aria-describedby="hpr-site-derived" /></label>
                <small id="hpr-site-derived" className="pr-helper-text hpr-span">Barangay and coordinates come from the registered planting site and cannot be edited here.</small>
                <div className="pr-field hpr-span"><label htmlFor="hpr-organizer">Organizer (Optional)</label>
                  <input id="hpr-organizer" value={form.organizer} maxLength={HISTORICAL_LIMITS.organizer} placeholder="e.g. Barangay Council, school, organization" onChange={event => update("organizer", event.target.value)} {...aria("organizer")} />{feedback("organizer")}</div>
              </div>
            </section>

            <section className="pr-section hpr-section" aria-labelledby="hpr-section-trees">
              <div className="pr-section-header"><h3 id="hpr-section-trees">2. Trees Planted</h3></div>
              {speciesFailed && <p role="alert" className="pr-field-error">Seedling inventory species could not be loaded. {preservedSpecies.length ? "Saved trees remain available. " : ""}<button type="button" className="pr-secondary-button" onClick={() => { setLoading(true); setSpeciesReload(count => count + 1); }}>Retry</button></p>}
              {!speciesFailed && species && !species.length && !loading && <p className="pr-helper-text">No tree species are in the seedling inventory yet. Add the species to Seedling Inventory first.</p>}
              <div className="hpr-tree-rows">
                {form.treesPlanted.map((row, index) => { const choices = treeNameChoices(species || [], form.treesPlanted, index, preservedSpecies); return <div className="hpr-tree-row" key={row.key}>
                  <div className="pr-field"><label htmlFor={`hpr-tree-${index}`}>Tree Name *</label>
                    <select id={`hpr-tree-${index}`} value={selectedTreeChoice(row.treeName, choices)} onChange={event => updateRow("treesPlanted", index, "treeName", event.target.value, `treesPlanted.${index}.treeName`)} {...aria(`treesPlanted.${index}.treeName`)}>
                      <option value="">Select a tree</option>
                      {choices.map(name => <option key={name} value={name}>{name}</option>)}
                    </select>{feedback(`treesPlanted.${index}.treeName`)}</div>
                  <div className="pr-field"><label htmlFor={`hpr-qty-${index}`}>Quantity Planted *</label>
                    <input id={`hpr-qty-${index}`} type="number" inputMode="numeric" min="1" step="1" value={row.quantity} onChange={event => updateRow("treesPlanted", index, "quantity", event.target.value, `treesPlanted.${index}.quantity`)} {...aria(`treesPlanted.${index}.quantity`)} />{feedback(`treesPlanted.${index}.quantity`)}</div>
                  <button type="button" className="hpr-icon-button hpr-row-remove" disabled={form.treesPlanted.length === 1} aria-label={`Remove tree entry ${index + 1}`} onClick={() => removeRow("treesPlanted", index)}><FiTrash2 size={15} /></button>
                </div>; })}
              </div>
              {feedback("treesPlanted")}
              <div className="hpr-tree-footer">
                <button type="button" className="pr-secondary-button" disabled={form.treesPlanted.length >= HISTORICAL_LIMITS.trees} onClick={() => addRow("treesPlanted", emptyTreeRow)}><FiPlus size={15} /> Add Tree</button>
                <dl className="pr-official-totals hpr-total" aria-live="polite"><div><dt>Tree Entries</dt><dd>{form.treesPlanted.length}</dd></div><div><dt>Total Trees Planted</dt><dd>{total.toLocaleString()}</dd></div></dl>
              </div>
              {feedback("totalTreesPlanted")}
            </section>

            <section className="pr-section hpr-section" aria-labelledby="hpr-section-evidence">
              <div className="pr-section-header"><h3 id="hpr-section-evidence"><FiFileText size={15} /> 3. Historical Evidence</h3></div>
              <div className="pr-official-grid">
                <div className="pr-field hpr-span"><label htmlFor="hpr-source">Source of Information *</label>
                  <input id="hpr-source" value={form.sourceOfInformation} maxLength={HISTORICAL_LIMITS.source} placeholder="e.g. MENRO 2019 accomplishment report, logbook, barangay records" onChange={event => update("sourceOfInformation", event.target.value)} {...aria("sourceOfInformation")} />{feedback("sourceOfInformation")}</div>
                <div className="pr-field hpr-span"><label htmlFor="hpr-seedling-source">Seedling Source (Optional)</label>
                  <input id="hpr-seedling-source" value={form.seedlingSource} maxLength={HISTORICAL_LIMITS.seedlingSource} placeholder="e.g. MENRO nursery, DENR, donated" onChange={event => update("seedlingSource", event.target.value)} {...aria("seedlingSource")} />{feedback("seedlingSource")}</div>
              </div>
            </section>
          </fieldset>

          <DocumentPicker files={files} disabled={saving} error={errors.documents} onChange={(next, message) => { setFiles(next); setErrors(current => ({ ...current, documents: message })); }} />

          <fieldset disabled={locked}>
            <div className="pr-field hpr-references">
              <span className="hpr-label" id="hpr-references-label">Existing Request or Distribution References (Optional)</span>
              <small className="pr-helper-text">Link a seedling request or distribution already in the system. Links are references only and do not change those records.</small>
              {form.existingReferences.map((row, index) => <div className="hpr-reference-row" key={row.key}>
                <select aria-label={`Reference ${index + 1} type`} value={row.type} onChange={event => updateRow("existingReferences", index, "type", event.target.value, `existingReferences.${index}`)}>
                  {Object.entries(REFERENCE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <input aria-label={`Reference ${index + 1} number`} value={row.reference} maxLength={HISTORICAL_LIMITS.reference} placeholder={row.type === "request" ? "e.g. REQ-2025-004" : "e.g. DIST-2025-002"} onChange={event => updateRow("existingReferences", index, "reference", event.target.value, `existingReferences.${index}`)} {...aria(`existingReferences.${index}`)} />
                <button type="button" className="hpr-icon-button" aria-label={`Remove reference ${index + 1}`} onClick={() => removeRow("existingReferences", index)}><FiTrash2 size={15} /></button>
                {feedback(`existingReferences.${index}`)}
              </div>)}
              {feedback("existingReferences")}
              <button type="button" className="pr-secondary-button hpr-add-reference" disabled={form.existingReferences.length >= HISTORICAL_LIMITS.references} onClick={() => addRow("existingReferences", emptyReferenceRow)}><FiPlus size={15} /> Add Reference</button>
            </div>
            <div className="pr-field"><label htmlFor="hpr-remarks">Remarks</label>
              <textarea id="hpr-remarks" rows={3} value={form.remarks} maxLength={HISTORICAL_LIMITS.remarks} placeholder="Notes about the planting activity or the records used" onChange={event => update("remarks", event.target.value)} {...aria("remarks")} />{feedback("remarks")}</div>
          </fieldset>

          <fieldset disabled={locked}>
            <HistoricalSurvivalMonitoringSection form={form} reference={monitoringReference(form, { sites, files, record: saved || editing })}
              editing={editing} update={update} aria={aria} feedback={feedback} />
          </fieldset>

          {editing && <fieldset disabled={locked}><div className="pr-field"><label htmlFor="hpr-edit-reason">Reason for Change *</label>
            <textarea id="hpr-edit-reason" rows={2} maxLength={1000} value={editReason} placeholder="e.g. Quantity corrected from the 2019 logbook" onChange={event => { setEditReason(event.target.value); clear("editReason"); }} {...aria("editReason")} />{feedback("editReason")}</div></fieldset>}

          {duplicates?.rows?.length > 0 && <div className={`hpr-duplicates${duplicates.code === DUPLICATE_CODES.EXACT ? " hpr-duplicates-exact" : ""}`} role="note" aria-label="Matching historical records">
            <strong>{duplicates.code === DUPLICATE_CODES.EXACT ? "This planting is already recorded" : "Possible duplicate: another record exists for this site and date"}</strong>
            <ul>{duplicates.rows.map(row => <li key={row.id}><span className="pr-id-text">{row.historicalRecordId || row.id}</span>{row.plantingEventName ? ` — ${row.plantingEventName}` : ""}{row.originalPlantingDate ? `, ${formatDisplayDate(row.originalPlantingDate)}` : ""}{Number.isFinite(row.totalTreesPlanted) ? `, ${row.totalTreesPlanted.toLocaleString()} trees` : ""}</li>)}</ul>
            {duplicates.code === DUPLICATE_CODES.POSSIBLE && <>
              <p>If this is a different planting activity, save it as a separate record. Otherwise cancel and review the existing record.</p>
              <button type="button" className="pr-secondary-button" disabled={saving} onClick={() => save(null, { confirmPossibleDuplicate: true })}>Save as Separate Planting</button>
            </>}
          </div>}

          {error && <p ref={errorRef} role="alert" className="pr-official-form-error">{error}</p>}
          <div className="pr-official-actions">
            <button type="button" className="pr-secondary-button" onClick={onClose} disabled={saving}>{saved ? "Close" : "Cancel"}</button>
            <button type="submit" className="pr-primary-button" disabled={saving || (!saved && !sites.length)}>{saving ? "Saving…" : saved ? "Retry File Upload" : editing ? "Save Changes" : "Save Historical Record"}</button>
          </div>
        </form>}
    </section>
  </ModalDialog>;
}
