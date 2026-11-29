import { useEffect, useMemo, useState } from "react";
import { FiArchive, FiEdit2, FiEye, FiFilter, FiPlus, FiRefreshCw, FiRotateCcw, FiSearch } from "react-icons/fi";
import HistoricalPlantingRecordForm from "./HistoricalPlantingRecordForm";
import HistoricalPlantingRecordDetails from "./HistoricalPlantingRecordDetails";
import ModalDialog from "./ModalDialog";
import LoadingIndicator from "./LoadingIndicator";
import { changeHistoricalRecordStatus, listHistoricalRecords } from "../services/historicalPlantingRecordsApi";
import {
  HISTORICAL_STATUS, canCreateHistoricalRecords, canManageHistoricalRecords, evidenceSummary, filterHistoricalRecords,
  formatDisplayDate, formatDisplayDateTime, historicalFilterOptions, sortHistoricalRecords,
} from "../utils/historicalPlantingRecord";
import { useToast } from "../context/ToastContext";
import "../styles/historical-planting-records.css";

// Archive or restore with a required reason (MENRO Admin).
function StatusChangeDialog({ record, archive, onClose, onDone }) {
  const [reason, setReason] = useState(""), [error, setError] = useState(""), [saving, setSaving] = useState(false);
  const label = archive ? "Archive Historical Record" : "Restore Historical Record";
  async function submit(event) {
    event.preventDefault();
    if (!reason.trim()) return setError("Enter the reason for this change.");
    setSaving(true); setError("");
    try { onDone(await changeHistoricalRecordStatus(record, archive, reason.trim())); }
    catch (failure) { setError(failure.message); setSaving(false); }
  }
  return <ModalDialog className="pr-official-backdrop" label={label} onClose={onClose} dismissible={!saving} busy={saving}>
    <form className="pr-official-dialog hpr-confirm-dialog" onSubmit={submit} noValidate>
      <h2>{label}</h2>
      <p>{archive
        ? <>Archiving <strong>{record.historicalRecordId}</strong> withdraws it from the active records without deleting it. It can be restored later.</>
        : <>Restoring <strong>{record.historicalRecordId}</strong> returns it to the Recorded records.</>}</p>
      <div className="pr-field"><label htmlFor="hpr-status-reason">Reason *</label>
        <textarea id="hpr-status-reason" rows={3} maxLength={1000} value={reason} aria-invalid={error ? "true" : undefined} aria-describedby={error ? "hpr-status-error" : undefined}
          placeholder={archive ? "e.g. Encoded in error; duplicate of another record" : "e.g. Archived by mistake"} onChange={event => { setReason(event.target.value); setError(""); }} />
        {error && <small id="hpr-status-error" className="pr-field-error" role="alert">{error}</small>}</div>
      <div className="pr-official-actions">
        <button type="button" className="pr-secondary-button" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className={archive ? "pr-danger-button" : "pr-primary-button"} disabled={saving}>{saving ? "Saving…" : archive ? "Archive Record" : "Restore Record"}</button>
      </div>
    </form>
  </ModalDialog>;
}

// Historical Planting Records tab. MENRO Admin encodes and manages records; MENRO Staff view them.
// The backend enforces the same roles.
export default function HistoricalPlantingRecordsPanel({ userRole }) {
  const toast = useToast();
  const canCreate = canCreateHistoricalRecords(userRole), canManage = canManageHistoricalRecords(userRole);
  const [records, setRecords] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [search, setSearch] = useState(""), [status, setStatus] = useState(HISTORICAL_STATUS.RECORDED), [year, setYear] = useState("All"), [barangay, setBarangay] = useState("All");
  // { mode: "create" | "edit" | "view" | "archive" | "restore", record }
  const [dialog, setDialog] = useState(null);

  const show = rows => { setRecords(sortHistoricalRecords(rows)); setError(""); };
  const showError = failure => setError(failure.message || "Historical planting records could not be loaded.");
  async function load() {
    setLoading(true);
    try { show(await listHistoricalRecords()); } catch (failure) { showError(failure); } finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    listHistoricalRecords().then(rows => { if (active) show(rows); }).catch(failure => { if (active) showError(failure); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const replace = record => setRecords(rows => sortHistoricalRecords([record, ...rows.filter(row => row.id !== record.id)]));
  const options = useMemo(() => historicalFilterOptions(records), [records]);
  const visible = useMemo(() => filterHistoricalRecords(records, { search, status, year, barangay }), [records, search, status, year, barangay]);
  const filtered = search.trim() || status !== HISTORICAL_STATUS.RECORDED || year !== "All" || barangay !== "All";
  const visibleTrees = visible.filter(record => record.recordStatus === HISTORICAL_STATUS.RECORDED).reduce((sum, record) => sum + Number(record.totalTreesPlanted || 0), 0);
  function reset() { setSearch(""); setStatus(HISTORICAL_STATUS.RECORDED); setYear("All"); setBarangay("All"); void load(); }

  return <div className="pr-panel hpr-panel">
    <div className="pr-toolbar">
      <div className="pr-toolbar-left">
        <div className="pr-search-wrap">
          <FiSearch size={15} className="pr-search-icon" />
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search ID, event, site, barangay, tree..." className="pr-search-input" aria-label="Search historical records" />
        </div>
        <div className="pr-filter-wrap"><FiFilter size={14} />
          <select className="pr-select" value={status} onChange={event => setStatus(event.target.value)} aria-label="Filter by status">
            <option value={HISTORICAL_STATUS.RECORDED}>Recorded</option><option value={HISTORICAL_STATUS.ARCHIVED}>Archived</option><option value="All">All Status</option>
          </select></div>
        <div className="pr-filter-wrap">
          <select className="pr-select" value={year} onChange={event => setYear(event.target.value)} aria-label="Filter by planting year">
            <option value="All">All Years</option>{options.years.map(value => <option key={value} value={value}>{value}</option>)}
          </select></div>
        <div className="pr-filter-wrap">
          <select className="pr-select" value={barangay} onChange={event => setBarangay(event.target.value)} aria-label="Filter by barangay">
            <option value="All">All Barangays</option>{options.barangays.map(value => <option key={value} value={value}>{value}</option>)}
          </select></div>
      </div>
      <div className="pr-toolbar-actions">
        <button type="button" className="pr-secondary-button" onClick={reset} disabled={loading}><FiRefreshCw size={14} /> Reset</button>
        {canCreate && <button type="button" className="pr-primary-button" onClick={() => setDialog({ mode: "create" })}><FiPlus size={15} /> Add Historical Record</button>}
      </div>
    </div>

    {loading ? <LoadingIndicator message="Loading historical planting records…" />
      : error ? <div role="alert" className="pr-empty-state"><div className="pr-empty-text">{error}</div><button type="button" className="pr-secondary-button" onClick={load}>Retry</button></div>
        : visible.length === 0 ? <div className="pr-empty-state">
          <div className="pr-empty-icon"><FiArchive size={25} /></div>
          <div className="pr-empty-title">{records.length === 0 ? "No historical planting records yet" : "No matching historical records found"}</div>
          <div className="pr-empty-text">{records.length === 0
            ? canCreate ? "Select Add Historical Record to encode a planting that predates the system." : "Historical records encoded by the MENRO Admin will appear here."
            : "Try changing the current search or filters."}</div>
        </div>
          : <>
            <p className="pr-helper-text hpr-result-summary" aria-live="polite">{visible.length} record{visible.length === 1 ? "" : "s"}{filtered ? " match the current filters" : ""} · {visibleTrees.toLocaleString()} trees in Recorded records</p>
            <div className="pr-table-wrap">
              <table className="pr-table hpr-table">
                <thead><tr>
                  <th className="pr-th">Historical Record ID</th><th className="pr-th">Planting Event Name</th><th className="pr-th">Original Planting Date</th>
                  <th className="pr-th">Planting Site</th><th className="pr-th">Trees Planted</th><th className="pr-th">Total Trees Planted</th>
                  <th className="pr-th">Recorded By</th><th className="pr-th">Recorded At</th><th className="pr-th">Status</th>
                  <th className="pr-th">Available Evidence</th><th className="pr-th pr-center">Actions</th>
                </tr></thead>
                <tbody>{visible.map(record => <tr key={record.id}>
                  <td className="pr-td"><span className="pr-id-text">{record.historicalRecordId}</span></td>
                  <td className="pr-td"><div className="pr-table-main">{record.plantingEventName}</div>{record.organizer && <div className="pr-table-sub">{record.organizer}</div>}</td>
                  <td className="pr-td">{formatDisplayDate(record.originalPlantingDate)}</td>
                  <td className="pr-td"><div className="pr-table-main">{record.plantingSite?.siteName || "—"}</div>{record.barangay && <div className="pr-table-sub">{record.barangay}</div>}</td>
                  <td className="pr-td"><ul className="pr-seedling-list">{(record.treesPlanted || []).map(row => <li key={row.treeName} className="pr-seedling-item"><span className="pr-seedling-name">{row.treeName}</span><span className="pr-seedling-qty">{Number(row.quantity).toLocaleString()}</span></li>)}</ul></td>
                  <td className="pr-td"><strong>{Number(record.totalTreesPlanted || 0).toLocaleString()}</strong></td>
                  <td className="pr-td">{record.recordedBy?.name || "MENRO Admin"}</td>
                  <td className="pr-td">{formatDisplayDateTime(record.recordedAt)}</td>
                  <td className="pr-td"><span className={`hpr-status hpr-status-${String(record.recordStatus).toLowerCase()}`}>{record.recordStatus}</span></td>
                  <td className="pr-td">{evidenceSummary(record)}</td>
                  <td className="pr-td pr-center"><div className="hpr-actions">
                    <button type="button" className="pr-view-button" title="View record" aria-label={`View ${record.historicalRecordId}`} onClick={() => setDialog({ mode: "view", record })}><FiEye size={15} /></button>
                    {canManage && record.recordStatus === HISTORICAL_STATUS.RECORDED && <>
                      <button type="button" className="pr-view-button" title="Edit record" aria-label={`Edit ${record.historicalRecordId}`} onClick={() => setDialog({ mode: "edit", record })}><FiEdit2 size={15} /></button>
                      <button type="button" className="pr-view-button" title="Archive record" aria-label={`Archive ${record.historicalRecordId}`} onClick={() => setDialog({ mode: "archive", record })}><FiArchive size={15} /></button>
                    </>}
                    {canManage && record.recordStatus === HISTORICAL_STATUS.ARCHIVED &&
                      <button type="button" className="pr-view-button" title="Restore record" aria-label={`Restore ${record.historicalRecordId}`} onClick={() => setDialog({ mode: "restore", record })}><FiRotateCcw size={15} /></button>}
                  </div></td>
                </tr>)}</tbody>
              </table>
            </div>
          </>}

    {canCreate && ["create", "edit"].includes(dialog?.mode) && <HistoricalPlantingRecordForm record={dialog.mode === "edit" ? dialog.record : null}
      onClose={() => { setDialog(null); void load(); }}
      onSaved={record => toast.showToast(dialog.mode === "edit" ? `Historical record ${record.historicalRecordId} updated.` : `Historical record ${record.historicalRecordId} saved as Recorded.`, { type: "success" })} />}
    {dialog?.mode === "view" && <HistoricalPlantingRecordDetails record={dialog.record} canManage={canManage} onClose={() => setDialog(null)} onChanged={replace} />}
    {canManage && ["archive", "restore"].includes(dialog?.mode) && <StatusChangeDialog record={dialog.record} archive={dialog.mode === "archive"} onClose={() => setDialog(null)}
      onDone={record => { replace(record); setDialog(null); toast.showToast(`Historical record ${record.historicalRecordId} ${record.recordStatus === HISTORICAL_STATUS.ARCHIVED ? "archived" : "restored"}.`, { type: "success" }); }} />}
  </div>;
}
