import { useEffect, useId, useRef, useState } from "react";
import { FiDownload, FiEye, FiFileText, FiImage, FiUploadCloud } from "react-icons/fi";
import ModalDialog from "./ModalDialog";
import { fetchHistoricalDocument, historicalApi } from "../services/historicalPlantingRecordsApi";
import { historicalMonitoringStatus } from "../utils/historicalMonitoring";
import { UPLOAD_TIMEOUT_MS } from "../utils/requestTimeout";
import {
  DOCUMENT_ACCEPT, HISTORICAL_STATUS, REFERENCE_TYPE_LABELS, documentListError, formatDisplayDate, formatDisplayDateTime,
} from "../utils/historicalPlantingRecord";
import "../styles/official-planting.css";
import "../styles/historical-planting-records.css";

function ImagePreview({ blob, name }) {
  const image = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob); image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <img ref={image} className="hpr-preview-image" alt={`Historical evidence: ${name}`} />;
}

function EvidenceItem({ record, document }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [preview, setPreview] = useState(null);
  const isImage = String(document.contentType || "").startsWith("image/");
  async function open(download) {
    if (busy) return; setBusy(true); setError("");
    try {
      const blob = await fetchHistoricalDocument(record, document);
      if (!download && isImage) { setPreview(blob); return; }
      const url = URL.createObjectURL(blob), link = window.document.createElement("a");
      link.href = url; link.download = document.originalName || `${record.historicalRecordId}-evidence`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  return <li className="hpr-evidence-item">
    <div className="hpr-evidence-row">
      {isImage ? <FiImage size={16} aria-hidden="true" /> : <FiFileText size={16} aria-hidden="true" />}
      <span><strong>{document.originalName || "Supporting file"}</strong><small>{(Number(document.sizeBytes || 0) / 1024).toFixed(1)} KB · {formatDisplayDateTime(document.uploadedAt)}</small></span>
      {isImage && <button type="button" className="pr-secondary-button" disabled={busy} onClick={() => preview ? setPreview(null) : open(false)} aria-label={`${preview ? "Hide" : "View"} ${document.originalName}`}><FiEye size={14} /> {preview ? "Hide" : "View"}</button>}
      <button type="button" className="pr-secondary-button" disabled={busy} onClick={() => open(true)} aria-label={`Download ${document.originalName}`}><FiDownload size={14} /> {busy ? "Loading…" : "Download"}</button>
    </div>
    {preview && <ImagePreview blob={preview} name={document.originalName} />}
    {error && <small className="pr-field-error" role="alert">{error}</small>}
  </li>;
}

function AddFiles({ record, onUploaded }) {
  const id = useId(), input = useRef(null);
  const [files, setFiles] = useState([]), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function upload() {
    const message = documentListError(files) || (!files.length ? "Choose at least one file." : "");
    if (message) return setError(message);
    setBusy(true); setError("");
    try {
      const data = new FormData(); files.forEach(file => data.append("documents", file));
      onUploaded(await historicalApi(`/historical-planting-records/${encodeURIComponent(record.id)}/documents`, { method: "PUT", body: data }, UPLOAD_TIMEOUT_MS));
      setFiles([]);
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  return <div className="hpr-add-files">
    <label htmlFor={id} className="hpr-label">Add Photos or Documents</label>
    <div className="hpr-dropzone">
      <input ref={input} id={id} type="file" multiple hidden accept={DOCUMENT_ACCEPT} onChange={event => { const next = [...event.target.files]; setFiles(next); setError(documentListError(next)); event.target.value = ""; }} />
      <button type="button" className="pr-secondary-button" disabled={busy} onClick={() => input.current.click()}><FiUploadCloud size={15} /> Choose Files</button>
      <span className="pr-helper-text">{files.length ? files.map(file => file.name).join(", ") : "PDF, JPEG, PNG or DOCX, 10 MB each. Geo-tagging is not required."}</span>
      {files.length > 0 && <button type="button" className="pr-primary-button" disabled={busy} onClick={upload}>{busy ? "Uploading…" : `Upload ${files.length} File${files.length === 1 ? "" : "s"}`}</button>}
    </div>
    {error && <small className="pr-field-error" role="alert">{error}</small>}
  </div>;
}

const FIELD_LABELS = { plantingEventName: "Event name", originalPlantingDate: "Planting date", plantingPurpose: "Purpose", plantingPurposeDetail: "Purpose details",
  plantingSite: "Planting site", barangay: "Barangay", coordinates: "Coordinates", organizer: "Organizer", treesPlanted: "Trees planted",
  totalTreesPlanted: "Total trees", sourceOfInformation: "Source of information", seedlingSource: "Seedling source", existingReferences: "References", remarks: "Remarks", recordStatus: "Status" };
// The linked Monitoring Lifecycle (Tree Survival Monitoring stays a separate process).
function MonitoringLink({ record }) {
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
  return <dl className="hpr-details-grid">
    <Field label="Monitoring ID">{record.monitoringNumber || record.monitoringLifecycleId}</Field>
    <Field label="Monitoring Status">{lifecycle ? historicalMonitoringStatus(lifecycle) : error || "Loading…"}</Field>
    {lifecycle && <Field label="Monitoring Period">{lifecycle.startMonitoringDate ? `${formatDisplayDate(lifecycle.startMonitoringDate)} to ${formatDisplayDate(lifecycle.monitoringEndDate)}` : ""}</Field>}
    {lifecycle && <Field label="Latest Approved Condition">{historicalMonitoringStatus(lifecycle) === "Monitored" ? lifecycle.condition : "Not Yet Monitored"}</Field>}
  </dl>;
}

const Field = ({ label, children }) => <div className="hpr-detail"><dt>{label}</dt><dd>{children === null || children === undefined || children === "" ? "—" : children}</dd></div>;

export default function HistoricalPlantingRecordDetails({ record: initial, canManage, onClose, onChanged }) {
  const [record, setRecord] = useState(initial);
  const coordinates = record.coordinates ? `${Number(record.coordinates.latitude).toFixed(6)}, ${Number(record.coordinates.longitude).toFixed(6)}` : "";
  const documents = record.supportingDocuments || [];
  const title = `Historical Record ${record.historicalRecordId}`;
  return <ModalDialog className="pr-official-backdrop" label={title} onClose={onClose}>
    <section className="pr-official-dialog hpr-dialog">
      <div className="hpr-details-heading">
        <h2>{title}</h2>
        <span className={`hpr-status hpr-status-${String(record.recordStatus).toLowerCase()}`}>{record.recordStatus}</span>
      </div>
      {record.recordStatus === HISTORICAL_STATUS.ARCHIVED && <p className="pr-correction-banner" role="note">Archived {formatDisplayDateTime(record.archivedAt)} by {record.archivedBy?.name || "MENRO Admin"}. Reason: {record.archiveReason || "—"}</p>}

      <h3 className="hpr-details-title">Planting Information</h3>
      <dl className="hpr-details-grid">
        <Field label="Planting Event Name">{record.plantingEventName}</Field>
        <Field label="Original Planting Date">{formatDisplayDate(record.originalPlantingDate)}</Field>
        <Field label="Planting Purpose">{record.plantingPurpose === "Other" && record.plantingPurposeDetail ? `Other — ${record.plantingPurposeDetail}` : record.plantingPurpose}</Field>
        <Field label="Planting Site">{record.plantingSite?.siteName}{record.plantingSite?.siteId ? ` (${record.plantingSite.siteId})` : ""}</Field>
        <Field label="Barangay">{record.barangay}</Field>
        <Field label="Coordinates">{coordinates || "Not recorded for this site"}</Field>
        <Field label="Organizer">{record.organizer}</Field>
        <Field label="Record Type">Historical</Field>
      </dl>

      <h3 className="hpr-details-title">Trees Planted</h3>
      <div className="pr-table-wrap"><table className="pr-table hpr-trees-table">
        <thead><tr><th className="pr-th">Tree Name</th><th className="pr-th">Quantity Planted</th></tr></thead>
        <tbody>{(record.treesPlanted || []).map(row => <tr key={row.treeName}><td className="pr-td">{row.treeName}{row.scientificName && <div className="pr-table-sub"><i>{row.scientificName}</i></div>}</td><td className="pr-td">{Number(row.quantity).toLocaleString()}</td></tr>)}</tbody>
        <tfoot><tr><th className="pr-td" scope="row">Total Trees Planted</th><td className="pr-td"><strong>{Number(record.totalTreesPlanted || 0).toLocaleString()}</strong></td></tr></tfoot>
      </table></div>

      <h3 className="hpr-details-title">Historical Evidence</h3>
      <dl className="hpr-details-grid">
        <Field label="Source of Information">{record.sourceOfInformation}</Field>
        <Field label="Seedling Source">{record.seedlingSource}</Field>
        <Field label="Existing References">{(record.existingReferences || []).length ? record.existingReferences.map(row => `${REFERENCE_TYPE_LABELS[row.type] || row.type} ${row.number}`).join(", ") : ""}</Field>
        <Field label="Remarks">{record.remarks}</Field>
      </dl>
      {documents.length ? <ul className="hpr-evidence-list" aria-label="Historical photos and supporting documents">{documents.map(document => <EvidenceItem key={document.documentId} record={record} document={document} />)}</ul>
        : <p className="pr-helper-text">No historical photos or supporting documents were attached.</p>}
      {canManage && record.recordStatus === HISTORICAL_STATUS.RECORDED && <AddFiles record={record} onUploaded={next => { setRecord(next); onChanged?.(next); }} />}

      <h3 className="hpr-details-title">Tree Survival Monitoring</h3>
      <MonitoringLink record={record} />
      <p className="pr-helper-text">Field assessments are submitted by MENRO Staff from Survival Monitoring and count only after Admin approval.</p>

      <h3 className="hpr-details-title">Record History</h3>
      <dl className="hpr-details-grid">
        <Field label="Recorded By">{record.recordedBy?.name || "MENRO Admin"}</Field>
        <Field label="Recorded At">{formatDisplayDateTime(record.recordedAt)}</Field>
        <Field label="Status">{record.recordStatus}</Field>
        <Field label="Last Updated">{formatDisplayDateTime(record.updatedAt)}</Field>
      </dl>
      {(record.changeHistory || []).length > 0 && <ol className="hpr-history">{[...record.changeHistory].reverse().map((entry, index) => <li key={`${entry.at}-${index}`}>
        <strong>{entry.action}</strong> by {entry.by?.name || "MENRO Admin"} · {formatDisplayDateTime(entry.at)}
        <div className="pr-table-sub">Reason: {entry.reason}{entry.action === "Edited" && entry.changedFields?.length ? ` · Changed: ${entry.changedFields.map(field => FIELD_LABELS[field] || field).join(", ")}` : ""}</div>
      </li>)}</ol>}

      <div className="pr-official-actions"><button type="button" className="pr-secondary-button" onClick={onClose}>Close</button></div>
    </section>
  </ModalDialog>;
}
