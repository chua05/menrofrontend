import { useEffect, useState } from "react";
import { FiArchive, FiPlus, FiRefreshCw } from "react-icons/fi";
import HistoricalPlantingRecordForm from "./HistoricalPlantingRecordForm";
import { listHistoricalRecords } from "../services/historicalPlantingRecordsApi";
import LoadingIndicator from "./LoadingIndicator";
import { canCreateHistoricalRecords } from "../utils/historicalPlantingRecord";
import { useToast } from "../context/ToastContext";
import "../styles/historical-planting-records.css";

// Historical Planting Records tab. MENRO Admin encodes records; MENRO Staff view them.
// The backend enforces the same roles.
export default function HistoricalPlantingRecordsPanel({ userRole }) {
  const toast = useToast();
  const canCreate = canCreateHistoricalRecords(userRole);
  const [records, setRecords] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const show = rows => { setRecords(rows); setError(""); };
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

  return <div className="pr-panel hpr-panel">
    <div className="pr-toolbar">
      <div className="pr-toolbar-left"><p className="pr-helper-text hpr-panel-intro">Plantings that took place before this system was used. Historical records are documentation only and are kept separate from submitted Planting Reports.</p></div>
      <div className="pr-toolbar-actions">
        <button type="button" className="pr-secondary-button" onClick={load} disabled={loading}><FiRefreshCw size={14} /> Refresh</button>
        {canCreate && <button type="button" className="pr-primary-button" onClick={() => setFormOpen(true)}><FiPlus size={15} /> Add Historical Record</button>}
      </div>
    </div>
    {loading ? <LoadingIndicator message="Loading historical planting records…" />
      : error ? <div role="alert" className="pr-empty-state"><div className="pr-empty-text">{error}</div><button type="button" className="pr-secondary-button" onClick={load}>Retry</button></div>
        : records.length === 0 ? <div className="pr-empty-state">
          <div className="pr-empty-icon"><FiArchive size={25} /></div>
          <div className="pr-empty-title">No historical planting records yet</div>
          <div className="pr-empty-text">{canCreate ? "Select Add Historical Record to encode a planting that predates the system." : "Historical records encoded by the MENRO Admin will appear here."}</div>
        </div>
          : <ul className="hpr-simple-list" aria-label="Historical planting records">
            {records.map(record => <li key={record.id}>
              <span className="pr-id-text">{record.historicalRecordId}</span>
              <strong>{record.plantingEventName}</strong>
              <span>{record.originalPlantingDate} · {record.plantingSite?.siteName || "—"}</span>
              <span>{Number(record.totalTreesPlanted || 0).toLocaleString()} trees · {record.recordStatus}</span>
            </li>)}
          </ul>}
    {formOpen && canCreate && <HistoricalPlantingRecordForm onClose={() => { setFormOpen(false); void load(); }}
      onSaved={record => toast.showToast(`Historical record ${record.historicalRecordId} saved as Recorded.`, { type: "success" })} />}
  </div>;
}
