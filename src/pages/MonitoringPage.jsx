import PermanentSampleMonitoringPage from "./PermanentSampleMonitoringPage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { authenticatedFetch, beginAccountRequest } from "../services/authenticatedApi";
import { monitoringApiErrorMessage } from "../utils/monitoringApiError";
import { withDeadline, RequestTimeoutError, READ_TIMEOUT_MS } from "../utils/requestTimeout";
import { resolveVerifiedPlantingCohortEnabled } from "../utils/verifiedPlantingCohort";
import { canDecideVisit, createLatestRequestGate, loadSubmittedVisitPages, visitMatchesRecordFilters, visitSearchFields, visitStatusLabel } from "../utils/adminMonitoringVisitReview";
import { buildSearchIndex, matchesSearch } from "../utils/recordSearch";
import { monitoringRecordSearchFields } from "../utils/tableSearchFields";
import { createEvidenceAttempt, assertEvidenceComplete } from "../utils/evidenceAttempt";
import { useSearchParams } from "react-router-dom";
import { TRACKING_STATUS, deriveTrackingRows, isVerifiedPlantingReport, trackingMatchesRecordFilters, trackingNeedsCohortLookup, trackingReportNumber, trackingSearchFields } from "../utils/monitoringTracking";
import { loadReadiness, readinessPath } from "../utils/sampleReadinessLoader";
import { isAwaitingMonitoringSetup, lifecycleMethodLabel, lifecycleMonitoringView, monitoringDisplayId, monitoringSetupBlocker, monitoringStatusLabel, monitoringStatusTone } from "../utils/monitoringRecordView";
import MonitoringTrackingDetails from "../components/MonitoringTrackingDetails";
import HistoricalFieldAssessmentForm from "../components/HistoricalFieldAssessmentForm";
import { canSubmitHistoricalAssessment, historicalMonitoringStatus, isHistoricalLifecycle } from "../utils/historicalMonitoring";
import ModalDialog from "../components/ModalDialog";
import L from "leaflet";
import { MAP_MAX_ZOOM, addBasemap } from "../components/map/basemap";
import {
  CONDITION_SUM_ERROR, EMPTY_MONITORING_EVIDENCE, clearSharedCountError, monitoringPreview,
  isOfficialMonitoringObservation, isFullMonitoringObservation, monitoringScheduleLabel,
} from "../utils/monitoringForm";
import "leaflet/dist/leaflet.css";
import {
  FiActivity,
  FiArchive,
  FiCalendar,
  FiCamera,
  FiEye,
  FiFileText,
  FiImage,
  FiMapPin,
  FiMoreVertical,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTrendingUp,
  FiX,
} from "react-icons/fi";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import FormAlert from "../components/FormAlert";
import ProtectedEvidenceImage from "../components/ProtectedEvidenceImage";
import SecureCameraCapture from "../components/SecureCameraCapture";
import { auth } from "../firebase/config";
import { formatDisplayId } from "../utils/displayId";
import { canResubmitObservation, canStaffReviewObservation, isOwnPendingObservation } from "../utils/monitoringObservationPermissions";
import * as exifr from "exifr";
import KpiCard, { KpiGrid } from "../components/KpiCard";
import { monitoringSampleQuery, monitoringSurvivalView } from "../utils/monitoringSampleView";
import { formatRate } from "../utils/survivalFormat";
import { monitoringResults } from "../utils/monitoringResults";
import "../styles/survival-monitoring.css";
import LoadingIndicator from "../components/LoadingIndicator";
import PageLoadingState from "../components/PageLoadingState";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const MAX_PHOTO_SIZE = 10 * 1024 * 1024;
// Admin Monitoring Records visit rows: read every page; the guard (10,000 rows) only stops a runaway cursor.
const SAMPLE_VISIT_PAGE_SIZE = 50;
// Rows per page in the Monitoring Records table (lifecycles, tracking-only rows and visits together).
const RECORDS_TABLE_PAGE_SIZE = 10;

// Status badge using the MENRO record badge palette (same shape/colors as Planting Reports).
function MonitoringStatusBadge({ label }) {
  return <span className={`sm-status-badge sm-status-${monitoringStatusTone(label)}`}>{label}</span>;
}
const MAX_SAMPLE_VISIT_PAGES = 200;
const MONITORING_CHART_INITIAL_SIZE = { width: 640, height: 260 };

const CONDITION_META = {
  "Not Yet Monitored": {
    color: "#64748b",
    soft: "#f1f5f9",
    label: "Not Yet Monitored",
    description: "No monitoring entry submitted",
  },
  Healthy: {
    color: "#138a4b",
    soft: "#eaf7ef",
    label: "Healthy",
    description: "Good condition",
  },
  Damaged: {
    color: "#d97706",
    soft: "#fff5e8",
    label: "Damaged",
    description: "Needs attention",
  },
  Dead: {
    color: "#dc2626",
    soft: "#fef0f0",
    label: "Dead",
    description: "Did not survive",
  },
};


function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(date);
}

function normalizeTimestamp(value) {
  if (!value) return null;

  if (typeof value?.toDate === "function") {
    return value.toDate();
  }

  if (typeof value === "object") {
    const seconds =
      value._seconds ??
      value.seconds;

    if (Number.isFinite(seconds)) {
      return new Date(seconds * 1000);
    }
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

function formatDateTime(value) {
  const date = normalizeTimestamp(value);

  if (!date) return "—";

  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value)) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function getCurrentUserIdentity(currentUser) {
  return {
    id:
      currentUser?.uid ||
      currentUser?.id ||
      currentUser?.email ||
      "local-participant",
    name:
      currentUser?.displayName ||
      currentUser?.fullName ||
      currentUser?.name ||
      currentUser?.email ||
      "Current User",
  };
}

function deriveCondition(healthy, damaged, dead, totalChecked) {
  if (totalChecked <= 0) return "Healthy";
  if (dead === totalChecked) return "Dead";
  if (damaged > 0 || dead > 0) return "Damaged";
  return "Healthy";
}

function getSurvivalRate(healthy, damaged, totalChecked) {
  if (totalChecked <= 0) return 0;
  return Math.round(((healthy + damaged) / totalChecked) * 100);
}

function getMonthKey(dateValue) {
  const date = new Date(`${String(dateValue).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}`;
}

function getMonthLabel(monthKey) {
  if (!monthKey) return "";

  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month - 1, 1);

  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    year: "2-digit",
  }).format(date);
}

function getRangeStart(range) {
  if (range === "all") return null;

  const months = range === "12" ? 12 : 6;
  const date = new Date();
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  date.setMonth(date.getMonth() - (months - 1));
  return date;
}

function earlyMonitoringLabel(record) {
  const policy = record?.earlyMonitoring;
  if (!policy?.enabled || !policy.applicable) return "Early: Not Applicable";
  if ((record.history || []).some((entry) => entry.observationType === "early")) return "Early: Submitted";
  const today = todayInManila();
  if (today >= policy.officialOpeningDate) return "Early: Closed";
  if (today < policy.openingDate) return "Early: Scheduled";
  if (today > policy.deadlineDate) return "Early: Overdue";
  const twoDays = new Date(`${today}T12:00:00+08:00`);
  twoDays.setDate(twoDays.getDate() + 2);
  const dueSoonDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(twoDays);
  return dueSoonDate >= policy.deadlineDate ? "Early: Due Soon" : "Early: Available";
}

function getRecordId(record) {
  return record?.id || record?.monitoringId || "";
}

function getPlantingReportId(report) {
  return report?.id || report?.reportId || "";
}

function todayInManila() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function normalizeMonitoringRecord(record) {
  const history = Array.isArray(record?.history) ? record.history : [];
  // Latest approved result and, kept apart, a newer unapproved submission (provisional).
  const results = monitoringResults(record || {});
  const latest = history.length > 0 ? history[history.length - 1] : null;
  const healthy = Number(
    latest?.healthyCount ?? record?.healthyCount ??
      record?.healthy ??
      0
  );

  const damaged = Number(
    latest?.damagedCount ?? record?.damagedCount ??
      record?.damaged ??
      0
  );

  const dead = Number(
    latest?.deadCount ?? record?.deadCount ??
      record?.dead ??
      0
  );
  const totalChecked = Number(
    latest?.totalMonitored ?? record?.totalMonitored ??
      ((healthy + damaged + dead) || record?.quantityPlanted || 0)
  );

  return {
    ...record,
    history,
    id: getRecordId(record),
    siteId:
      record?.siteId ||
      record?.plantingSiteId ||
      "",
    siteName:
      record?.siteName ||
      record?.plantingLocation ||
      "",
    barangay: record?.barangay || "",
    participant:
      record?.participantName ||
      record?.participant ||
      "",
    monitoredDate:
      latest?.monitoredDate || record?.monitoringDate ||
      record?.monitoredDate ||
      "",
    nextMonitoringDate:
      record?.nextMonitoringDate || "",
    totalChecked,
    healthy,
    damaged,
    dead,
    cohortQuantityAtObservation: Number(
      latest?.cohortQuantityAtObservation ?? record?.quantityPlanted ?? 0
    ),
    isFullCohortAssessment:
      latest?.isFullCohortAssessment ??
      (totalChecked > 0 && totalChecked === Number(record?.quantityPlanted)),
    monitoredBy: latest?.monitoredBy || record?.monitoredBy || "",
    survivalRate:
      latest?.survivalRate ?? record?.survivalRate ??
      getSurvivalRate(
        healthy,
        damaged,
        totalChecked
      ),
    // A registered lifecycle with no observation (and no stored counts) is not "Healthy".
    condition:
      latest?.condition || record?.condition ||
      (!latest && record?.totalMonitored === undefined && record?.healthyCount === undefined && record?.healthy === undefined
        ? "Not Yet Monitored" : null) ||
      deriveCondition(
        healthy,
        damaged,
        dead,
        totalChecked
      ),
    // The official current condition comes from the latest approved result, never from an unapproved submission.
    ...(results.approved || results.provisional ? { condition: results.condition } : {}),
    results,
    reviewStatus:
      record?.reviewStatus || "Pending",
    archived:
      record?.archived === true,
  };
}

async function getAuthToken(forceRefresh = false) {
  try {
    if (auth && typeof auth.authStateReady === "function") {
      await auth.authStateReady();
    }

    const firebaseUser = auth ? auth.currentUser : null;

    if (firebaseUser) {
      return firebaseUser.getIdToken(forceRefresh);
    }
  } catch (err) {
    console.warn("getAuthToken: Firebase authentication is unavailable", err);
  }
  return "";
}

async function apiRequest(
  path,
  options = {},
  allowRetry = true
) {
  const accountRequest = beginAccountRequest();
  const token =
    await getAuthToken(false);

  if (!token) {
    throw new Error(
      "Your session has expired. Please sign in again."
    );
  }

  accountRequest.assertActive();

  const buildHeaders = (
    authToken
  ) => ({
    Authorization:
      `Bearer ${authToken}`,

    ...(
      options.body instanceof FormData
        ? {}
        : {
            "Content-Type":
              "application/json",
          }
    ),

    ...(options.headers || {}),
  });

  let response = await fetch(
    `${API_BASE_URL}${path}`,
    {
      ...options,
      headers:
        buildHeaders(token),
    }
  );

  if (
    response.status === 401 &&
    allowRetry
  ) {
    accountRequest.assertActive();
    const refreshedToken =
      await getAuthToken(true);
    accountRequest.assertActive();

    if (!refreshedToken) {
      throw new Error(
        "Your session has expired. Please sign in again."
      );
    }

    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        ...options,
        headers:
          buildHeaders(
            refreshedToken
          ),
      }
    );
  }

  accountRequest.assertActive();
  let payload;

  try {
    payload =
      await response.json();
  } catch {
    payload = {};
  }

  assertEvidenceComplete(response, payload, options.headers);
  if (!response.ok) {
    const error = new Error(
      payload.message ||
        "The request could not be completed."
    );
    error.status = response.status;
    error.code = payload.code;
    throw error;
  }

  return payload;
}

export default function MonitoringPage() {
  const evidenceAttempt = useRef(createEvidenceAttempt());
  const [observationType, setObservationType] = useState("official");
  const { userRole, currentUser } = useAuth();
  const { success: showSuccess } = useToast();
  const confirm = useConfirm();
  const [pageSearchParams] = useSearchParams();

  const isParticipant = userRole === "participant";
  const isStaff = userRole === "staff";
  const isAdmin = userRole === "admin";

  const uploadInputRef = useRef(null);
  const previewUrlRef = useRef(null);
  const locationMapContainerRef = useRef(null);
  const hasLoadedMonitoringRef = useRef(false);
  const openedMonitoringFromSearchRef = useRef("");

  const currentIdentity = useMemo(
    () => getCurrentUserIdentity(currentUser),
    [currentUser]
  );
  // Ownership checks use only the authenticated account ID, never a display fallback.
  const actorUid = String(currentUser?.uid || currentUser?.id || "");

  const [records, setRecords] = useState([]);
  // Historical Planting Record lifecycle whose Staff field assessment form is open.
  const [historicalAssessment, setHistoricalAssessment] = useState(null);
  const [plantingReports, setPlantingReports] = useState([]);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [siteFilter, setSiteFilter] = useState("All");
  const [speciesFilter, setSpeciesFilter] = useState("All");
  const [conditionFilter, setConditionFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [trendRange, setTrendRange] = useState("6");

  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [editingObservation, setEditingObservation] = useState(null);
  const [sampleFormMounted, setSampleFormMounted] = useState(false);
  const [sampleFormOpen, setSampleFormOpen] = useState(false);
  // Report chosen from an existing lifecycle ({ plantingReportId, cohortId, key }); the form opens on it.
  const [sampleRequest, setSampleRequest] = useState(null);
  const monitorLifecycle = (record) => {
    setOpenActionMenuId(null);
    setSampleRequest({ plantingReportId: String(record.plantingReportId || ""), cohortId: record.permanentSample?.cohortId || "", key: Date.now() });
    setSampleFormMounted(true); setSampleFormOpen(true);
  };
  // Admin only: Staff-submitted permanent-sample visits shown as rows in Monitoring Records.
  const sampleVisitsEnabled = isAdmin && resolveVerifiedPlantingCohortEnabled();
  const [sampleVisits, setSampleVisits] = useState([]);
  const [sampleVisitsState, setSampleVisitsState] = useState({ loading: false, error: "", writesPaused: false, truncated: false });
  const [reviewVisitId, setReviewVisitId] = useState("");
  const [retainEvidenceRevision, setRetainEvidenceRevision] = useState("");
  const [openActionMenuId, setOpenActionMenuId] = useState(null);

  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [locationLoading, setLocationLoading] = useState(false);

  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [evidenceDescriptor, setEvidenceDescriptor] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [form, setForm] = useState({
    plantingReportId: "",
    siteId: "",
    siteName: "",
    barangay: "",
    species: "",
    monitoredDate: todayInManila(),
    totalChecked: "",
    healthy: "",
    damaged: "",
    dead: "",
    nextMonitoringDate: "",
    latitude: "",
    longitude: "",
    accuracy: "",
    locationCapturedAt: "",
    maturityStatus: "Immature",
    endOfMonitoring: false,
    remarks: "",
  });

  useEffect(() => {
    const monitoringId = pageSearchParams.get("monitoring") || "";
    if (!monitoringId || loading || openedMonitoringFromSearchRef.current === monitoringId) return;
    const record = records.find((item) => String(item.id || item.monitoringId || "") === monitoringId);
    if (!record) return;
    const openTimer = window.setTimeout(() => {
      openedMonitoringFromSearchRef.current = monitoringId;
      setOpenActionMenuId(null);
      setSelectedRecord(record);
      setShowDetails(true);
    }, 0);
    return () => window.clearTimeout(openTimer);
  }, [loading, pageSearchParams, records]);

  useEffect(() => {
    const observationId = pageSearchParams.get("observation") || "";
    if (!showDetails || !observationId || !selectedRecord?.history?.some(
      (entry) => String(entry.id || "") === observationId,
    )) return undefined;
    const focusTimer = window.setTimeout(() => {
      document.getElementById(
        `monitoring-observation-${encodeURIComponent(observationId)}`,
      )?.scrollIntoView({ block: "center" });
    }, 0);
    return () => window.clearTimeout(focusTimer);
  }, [pageSearchParams, selectedRecord, showDetails]);

  useEffect(() => {
    let cancelled = false;

    async function loadMonitoringData() {
      if (!hasLoadedMonitoringRef.current) setLoading(true);
      setLoadError("");

      try {
        const monitoringPath =
          isParticipant
            ? "/monitoring/my-records"
            : "/monitoring";

        const [monitoringResponse, plantingResponse, sitesResponse] = await Promise.all([
          apiRequest(monitoringPath),
          apiRequest(
            isParticipant ? "/planting-reports/my-reports" : "/planting-reports"
          ),
          apiRequest("/sites"),
        ]);

        if (cancelled) return;

        const monitoringRecords =
          Array.isArray(
            monitoringResponse.data
          )
            ? monitoringResponse.data
            : [];

        const reports =
          Array.isArray(
            plantingResponse.data
          )
            ? plantingResponse.data
            : [];

        setRecords(
          monitoringRecords.map(
            normalizeMonitoringRecord
          )
        );

        setPlantingReports(
          reports.filter(
            (report) => isVerifiedPlantingReport(report)
          )
        );
        setSites(Array.isArray(sitesResponse.data) ? sitesResponse.data : []);
      } catch (error) {
        console.error(
          "Failed to load survival monitoring data:",
          error
        );

        if (!cancelled) {
          setRecords([]);
          setPlantingReports([]);
          setSites([]);
          setLoadError("Unable to load survival monitoring data. Please try again.");
        }
      } finally {
        if (!cancelled) {
          hasLoadedMonitoringRef.current = true;
          setLoading(false);
        }
      }
    }

    loadMonitoringData();

    return () => {
      cancelled = true;
    };
  }, [isParticipant, userRole, retryKey]);

  // Admin-approved permanent-sample results (Monitor Planted Trees), from the analytics service: the same figures the
  // Analytics and Visualization module shows, for the page's Site and Species filters; reloaded with the page's refresh.
  // Each result is kept with the filter query it answers, so figures for earlier filters are never shown as current.
  const sampleQuery = monitoringSampleQuery({ site: siteFilter, species: speciesFilter });
  const [sampleState, setSampleState] = useState({ query: null, data: null, error: false });
  useEffect(() => {
    if (isParticipant || !userRole) return undefined;
    let cancelled = false;
    apiRequest(`/analytics/dashboard${sampleQuery ? `?${sampleQuery}` : ""}`)
      .then((response) => {
        if (cancelled) return;
        const sample = response?.data?.permanentSample;
        if (!sample?.summary) throw new Error("Invalid analytics response.");
        setSampleState({ query: sampleQuery, data: sample, coverage: response?.data?.monitoringCoverage || null, error: false });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Failed to load approved sample monitoring results:", error);
        // A failed refresh keeps the figures already shown for these filters; a failed load for new filters shows none.
        setSampleState((current) => (current.query === sampleQuery ? { ...current, error: true } : { query: sampleQuery, data: null, coverage: null, error: true }));
      });
    return () => { cancelled = true; };
  }, [isParticipant, userRole, retryKey, sampleQuery]);
  const sampleCurrent = sampleState.query === sampleQuery;
  const sampleResults = sampleCurrent ? sampleState.data : null;
  const sampleResultsError = sampleCurrent && sampleState.error;

  useEffect(() => {
    const refresh = () => setRetryKey((current) => current + 1);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    function handleOutsideMenu(event) {
      if (!event.target.closest("[data-monitoring-action-menu]")) {
        setOpenActionMenuId(null);
      }
    }

    document.addEventListener("mousedown", handleOutsideMenu);
    return () => document.removeEventListener("mousedown", handleOutsideMenu);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const refreshLoadSeq = useRef(0);

  async function refreshPlantingReports() {
    const refreshSeq = ++refreshLoadSeq.current;
    setActionLoading(true);
    setFormError("");

    try {
      const [
        monitoringResponse,
        plantingResponse,
      ] = await Promise.all([
        apiRequest(
          isParticipant
            ? "/monitoring/my-records"
            : "/monitoring"
        ),
        apiRequest(
          isParticipant ? "/planting-reports/my-reports" : "/planting-reports"
        ),
      ]);

      if (refreshSeq !== refreshLoadSeq.current) return;

      setRecords(
        (
          Array.isArray(
            monitoringResponse.data
          )
            ? monitoringResponse.data
            : []
        ).map(
          normalizeMonitoringRecord
        )
      );

      setPlantingReports(
        (
          Array.isArray(
            plantingResponse.data
          )
            ? plantingResponse.data
            : []
        ).filter(
          (report) => isVerifiedPlantingReport(report)
        )
      );

      showSuccess(
        "Monitoring data refreshed."
      );
    } catch (error) {
      console.error(error);
      if (refreshSeq === refreshLoadSeq.current) setFormError(
        error.message ||
          "Unable to refresh monitoring data."
      );
    } finally {
      if (refreshSeq === refreshLoadSeq.current) setActionLoading(false);
    }
  }

  const eligiblePlantingReports = useMemo(() => {
    if (!isParticipant) return plantingReports;

    return plantingReports.filter(
      (report) =>
        String(report.participantId || "") ===
        String(currentIdentity.id)
    );
  }, [plantingReports, isParticipant, currentIdentity.id]);

  const selectedReport = useMemo(() => eligiblePlantingReports.find(
    (report) => String(getPlantingReportId(report)) === String(form.plantingReportId)
  ) || null, [eligiblePlantingReports, form.plantingReportId]);
  const preview = useMemo(() => monitoringPreview(form, selectedReport?.quantityPlanted),
    [form, selectedReport?.quantityPlanted]);

  const selectedLifecycle = useMemo(() => records.find((record) =>
    String(record.plantingReportId) === String(form.plantingReportId)
  ) || null, [records, form.plantingReportId]);
  const selectedEarlyPolicy = selectedLifecycle?.earlyMonitoring || selectedReport?.earlyMonitoring || null;

  const selectedSite = useMemo(() => sites.find((site) =>
    String(site.id || site.siteId) === String(form.siteId)
  ) || null, [sites, form.siteId]);

  useEffect(() => {
    if (!showForm || !locationMapContainerRef.current || !selectedSite || !form.latitude || !form.longitude) {
      return undefined;
    }
    const siteLatitude = Number(selectedSite.latitude);
    const siteLongitude = Number(selectedSite.longitude);
    const photoLatitude = Number(form.latitude);
    const photoLongitude = Number(form.longitude);
    if (![siteLatitude, siteLongitude, photoLatitude, photoLongitude].every(Number.isFinite)) return undefined;

    // Zoom stays within what the basemap can draw (OpenStreetMap serves tiles to z19), so the map never turns gray.
    const map = L.map(locationMapContainerRef.current, { zoomControl: true, attributionControl: true, maxZoom: MAP_MAX_ZOOM });
    addBasemap(map);
    const bounds = L.latLngBounds([[siteLatitude, siteLongitude], [photoLatitude, photoLongitude]]);
    const polygon = Array.isArray(selectedSite.polygon)
      ? selectedSite.polygon.map((point) => [Number(point.lat), Number(point.lng)]).filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng))
      : [];
    if (polygon.length >= 3) {
      L.polygon(polygon, { color: "#17643a", weight: 2, fillOpacity: 0.12 }).addTo(map);
      polygon.forEach((point) => bounds.extend(point));
    }
    L.circleMarker([siteLatitude, siteLongitude], { radius: 8, color: "#17643a", fillColor: "#22c55e", fillOpacity: 0.9 })
      .bindTooltip("Registered planting site").addTo(map);
    L.circleMarker([photoLatitude, photoLongitude], { radius: 8, color: "#991b1b", fillColor: "#ef4444", fillOpacity: 0.95 })
      .bindTooltip("Photo EXIF location").addTo(map);
    map.fitBounds(bounds.pad(0.25), { maxZoom: 18 });
    window.setTimeout(() => map.invalidateSize(), 0);
    return () => map.remove();
  }, [showForm, selectedSite, form.latitude, form.longitude]);

  const visibleRecords = useMemo(() => {
    const active = records.filter((record) => record.archived !== true);

    if (!isParticipant) return active;

    return active.filter(
      (record) => record.participantId === currentIdentity.id
    );
  }, [records, isParticipant, currentIdentity.id]);

  // Staff/Admin read-only tracking: Admin-verified planting reports that have no actual monitoring
  // lifecycle yet, derived from records already loaded. No monitoring record, cohort or visit is created,
  // tracking rows are never counted as monitoring records or observations, and stored policies are shown as-is.
  const trackingEnabled = isStaff || isAdmin;
  const cohortFeatureEnabled = resolveVerifiedPlantingCohortEnabled();
  const trackingLookup = trackingEnabled && trackingNeedsCohortLookup(plantingReports, cohortFeatureEnabled, records);
  // Stable key of the reports that can become tracking rows; readiness is requested only when one has a cohort.
  const trackingCandidateKey = useMemo(() => {
    const tracked = new Set(records.map((record) => String(record.plantingReportId || "")));
    return plantingReports.filter((report) => isVerifiedPlantingReport(report) && !tracked.has(String(getPlantingReportId(report))))
      .map((report) => String(getPlantingReportId(report))).sort().join("|");
  }, [plantingReports, records]);
  const [trackingLookupRun, setTrackingLookupRun] = useState(0);
  const [trackingLookupState, setTrackingLookupState] = useState({ run: -1, cohortState: "idle", cohorts: [], readinessState: "idle", readiness: null });
  useEffect(() => {
    if (!trackingLookup) return undefined;
    let active = true;
    const run = trackingLookupRun;
    const read = async (path) => {
      const response = await authenticatedFetch(path);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) throw new Error("unavailable");
      return payload.data;
    };
    const update = (patch) => active && setTrackingLookupState((state) => ({ ...(state.run === run ? state : { run, cohortState: "loading", cohorts: [], readinessState: "loading", readiness: null }), ...patch }));
    const candidates = new Set(trackingCandidateKey.split("|").filter(Boolean));
    read("/verified-planting-cohorts")
      .then(async (data) => {
        const cohorts = Array.isArray(data) ? data : [];
        update({ cohortState: "ready", cohorts });
        // Visit readiness only describes cohorts; skip the request when no tracked report has one.
        if (!cohorts.some((cohort) => candidates.has(String(cohort?.source?.plantingReportId || "")))) {
          update({ readinessState: "ready", readiness: { cohorts: [] } });
          return;
        }
        try { update({ readinessState: "ready", readiness: await loadReadiness((cursor) => read(readinessPath(cursor))) }); }
        catch { update({ readinessState: "error" }); }
      })
      .catch(() => update({ cohortState: "error", readinessState: "error" }));
    return () => { active = false; };
  }, [trackingLookup, trackingLookupRun, trackingCandidateKey]);
  const trackingLookupCurrent = useMemo(() => (trackingLookupState.run === trackingLookupRun ? trackingLookupState
    : { cohortState: "loading", cohorts: [], readinessState: "loading", readiness: null }), [trackingLookupState, trackingLookupRun]);
  const trackingRows = useMemo(() => (trackingEnabled ? deriveTrackingRows({
    reports: plantingReports, lifecycles: records,
    visitCohortIds: new Set(sampleVisits.map((visit) => String(visit.cohortId || "")).filter(Boolean)),
    cohortEnabled: cohortFeatureEnabled,
    cohortState: trackingLookup ? trackingLookupCurrent.cohortState : "idle", cohorts: trackingLookupCurrent.cohorts,
    readinessState: trackingLookup ? trackingLookupCurrent.readinessState : "idle", readiness: trackingLookupCurrent.readiness,
    sites,
  }) : []), [trackingEnabled, plantingReports, records, sampleVisits, cohortFeatureEnabled, trackingLookup, trackingLookupCurrent, sites]);
  // Staff "Monitor Planted Trees" dropdown only: the same verified reports including those that already have a monitoring
  // record. Kept apart from trackingRows, so table rows, counts, filters and the table's retry notice never change.
  // The cohort list is reused when the table already reads it; visit readiness is read by the form itself.
  const formLookup = isStaff && sampleFormMounted && trackingNeedsCohortLookup(plantingReports, cohortFeatureEnabled);
  const formOwnLookup = formLookup && !trackingLookup && sampleFormOpen;
  const [formCohorts, setFormCohorts] = useState({ state: "loading", rows: [] });
  useEffect(() => {
    if (!formOwnLookup) return undefined;
    let active = true;
    authenticatedFetch("/verified-planting-cohorts")
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.success) throw new Error("unavailable");
        if (active) setFormCohorts({ state: "ready", rows: Array.isArray(payload.data) ? payload.data : [] });
      })
      .catch(() => active && setFormCohorts({ state: "error", rows: [] }));
    return () => { active = false; };
  }, [formOwnLookup]);
  const formRows = useMemo(() => (isStaff && sampleFormMounted ? deriveTrackingRows({
    reports: plantingReports, lifecycles: records, cohortEnabled: cohortFeatureEnabled, includeTracked: true, sites,
    cohortState: !formLookup ? "idle" : trackingLookup ? trackingLookupCurrent.cohortState : formCohorts.state,
    cohorts: trackingLookup ? trackingLookupCurrent.cohorts : formCohorts.rows,
  }) : []), [isStaff, sampleFormMounted, plantingReports, records, cohortFeatureEnabled, sites, formLookup, trackingLookup, trackingLookupCurrent, formCohorts]);
  // Tracking row opened in the read-only Monitoring Record Details drawer (no navigation).
  const [trackingDetailsId, setTrackingDetailsId] = useState("");
  const trackingDetails = trackingRows.find((row) => row.plantingReportId === trackingDetailsId) || null;
  const trackingLookupFailed = trackingLookup && (trackingLookupCurrent.cohortState === "error" || trackingLookupCurrent.readinessState === "error" || trackingLookupCurrent.readiness?.partial === true);

  const siteOptions = useMemo(
    () =>
      [...new Set([...visibleRecords, ...sampleVisits, ...trackingRows].map((record) => record.siteName).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b)),
    [visibleRecords, sampleVisits, trackingRows]
  );

  const speciesOptions = useMemo(
    () =>
      [...new Set(visibleRecords.map((record) => record.species).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b)),
    [visibleRecords]
  );

  // One search index per loaded lifecycle row (every column the table shows), built once per data change.
  const lifecycleSearchIndexes = useMemo(() => new Map(visibleRecords.map((record) => [
    record,
    buildSearchIndex(monitoringRecordSearchFields(record, { earlyLabel: earlyMonitoringLabel(record) })),
  ])), [visibleRecords]);

  const filteredRecords = useMemo(() => {
    return visibleRecords.filter((record) => {
      const matchesQuery = matchesSearch(lifecycleSearchIndexes.get(record), searchTerm);

      const matchesSite =
        siteFilter === "All" || record.siteName === siteFilter;

      const matchesSpecies =
        speciesFilter === "All" || record.species === speciesFilter;

      const matchesCondition =
        conditionFilter === "All" || record.condition === conditionFilter;

      const monitoredDate = record.monitoredDate || record.date || "";
      const matchesFrom = !dateFrom || monitoredDate >= dateFrom;
      const matchesTo = !dateTo || monitoredDate <= dateTo;

      return (
        matchesQuery &&
        matchesSite &&
        matchesSpecies &&
        matchesCondition &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [
    visibleRecords,
    lifecycleSearchIndexes,
    searchTerm,
    siteFilter,
    speciesFilter,
    conditionFilter,
    dateFrom,
    dateTo,
  ]);

  // Unfiltered authorized list (existing index), paged client-side; drafts dropped by submittedVisits.
  // Every page is read (drafts share the pages, so stopping early could hide older pending visits); the
  // page guard only stops a runaway cursor. Only the newest load may update the table, so a slow earlier
  // load (initial, Retry or post-decision refresh) never overwrites newer rows.
  const [sampleVisitsGate] = useState(createLatestRequestGate);
  useEffect(() => () => sampleVisitsGate.cancel(), [sampleVisitsGate]);
  const loadSampleVisits = useCallback(async () => {
    if (!sampleVisitsEnabled) return;
    const current = sampleVisitsGate.begin();
    setSampleVisitsState((state) => ({ ...state, loading: true, error: "" }));
    try {
      const result = await loadSubmittedVisitPages(({ cursor, limit }) => {
        const query = new URLSearchParams({ limit: String(limit), labels: "1" });
        if (cursor) query.set("cursor", cursor);
        return withDeadline((async () => {
          const response = await authenticatedFetch(`/verified-sample-monitoring/visits?${query}`);
          const body = await response.json().catch(() => ({}));
          if (!response.ok || !body.success) throw new Error(monitoringApiErrorMessage(body));
          return body.data || {};
        })(), READ_TIMEOUT_MS, () => new RequestTimeoutError("Monitoring visits could not be loaded in time. Please retry."));
      }, { pageSize: SAMPLE_VISIT_PAGE_SIZE, maxPages: MAX_SAMPLE_VISIT_PAGES, isCurrent: current });
      if (!result || !current()) return;
      setSampleVisits(result.rows);
      setSampleVisitsState({ loading: false, error: "", writesPaused: result.writesPaused, labelsIncomplete: result.labelsIncomplete, truncated: result.truncated });
    } catch (error) {
      if (!current()) return;
      setSampleVisitsState((state) => ({ ...state, loading: false, error: error.message || "Monitoring visits could not be loaded." }));
    }
  }, [sampleVisitsEnabled, sampleVisitsGate]);

  useEffect(() => {
    if (!sampleVisitsEnabled) return undefined;
    const timer = window.setTimeout(() => loadSampleVisits(), 0);
    return () => window.clearTimeout(timer);
  }, [sampleVisitsEnabled, loadSampleVisits]);

  const visitSearchIndexes = useMemo(() => new Map(sampleVisits.map((visit) => [visit, buildSearchIndex(visitSearchFields(visit))])), [sampleVisits]);
  const filteredSampleVisits = useMemo(() => sampleVisits.filter((visit) => visitMatchesRecordFilters(visit, {
    search: searchTerm, index: visitSearchIndexes.get(visit), site: siteFilter, species: speciesFilter, condition: conditionFilter, from: dateFrom, to: dateTo,
  })), [sampleVisits, visitSearchIndexes, searchTerm, siteFilter, speciesFilter, conditionFilter, dateFrom, dateTo]);
  // Actual monitoring records (aggregate lifecycles and permanent-sample visits). Tracking rows are counted separately.
  const totalRows = filteredRecords.length + filteredSampleVisits.length;
  const trackingSearchIndexes = useMemo(() => new Map(trackingRows.map((row) => [row, buildSearchIndex(trackingSearchFields(row))])), [trackingRows]);
  const filteredTrackingRows = useMemo(() => trackingRows.filter((row) => trackingMatchesRecordFilters(row, {
    search: searchTerm, index: trackingSearchIndexes.get(row), site: siteFilter, species: speciesFilter, condition: conditionFilter, from: dateFrom, to: dateTo,
  })), [trackingRows, trackingSearchIndexes, searchTerm, siteFilter, speciesFilter, conditionFilter, dateFrom, dateTo]);
  const tableRows = totalRows + filteredTrackingRows.length;
  // Client-side pagination over the displayed rows in table order: lifecycles, tracking rows, visits.
  // The page resets to 1 whenever a filter changes (keyed state, no effect needed).
  const recordsFilterKey = JSON.stringify([searchTerm, siteFilter, speciesFilter, conditionFilter, dateFrom, dateTo]);
  const [recordsPageState, setRecordsPageState] = useState({ key: recordsFilterKey, page: 1 });
  // Any filter change stores page 1 (React's adjust-state-while-rendering pattern), so restoring an
  // earlier filter never brings back the page that was open before.
  if (recordsPageState.key !== recordsFilterKey) setRecordsPageState({ key: recordsFilterKey, page: 1 });
  const recordsPageCount = Math.max(1, Math.ceil(tableRows / RECORDS_TABLE_PAGE_SIZE));
  const recordsPage = Math.min(recordsPageState.key === recordsFilterKey ? recordsPageState.page : 1, recordsPageCount);
  const setRecordsPage = (page) => setRecordsPageState({ key: recordsFilterKey, page });
  const pageStart = (recordsPage - 1) * RECORDS_TABLE_PAGE_SIZE;
  const pageEnd = Math.min(pageStart + RECORDS_TABLE_PAGE_SIZE, tableRows);
  const pageSlice = (list, offset) => list.slice(Math.max(0, pageStart - offset), Math.max(0, pageEnd - offset));
  const pagedRecords = pageSlice(filteredRecords, 0);
  const pagedTrackingRows = pageSlice(filteredTrackingRows, filteredRecords.length);
  const pagedSampleVisits = pageSlice(filteredSampleVisits, filteredRecords.length + filteredTrackingRows.length);

  const officialEntries = useMemo(() => visibleRecords.flatMap((record) => {
    const approved = (record.history || []).filter((entry) =>
      isOfficialMonitoringObservation(entry, record));
    if (!approved.length) return [];
    const latest = approved.map((entry, index) => ({ entry, index }))
      .sort((a, b) => String(a.entry.monitoredDate || "").localeCompare(String(b.entry.monitoredDate || "")) ||
        Number(a.entry.monitoredAt?.seconds || a.entry.monitoredAt?._seconds || 0) -
        Number(b.entry.monitoredAt?.seconds || b.entry.monitoredAt?._seconds || 0) || a.index - b.index)
      .at(-1)?.entry;
    return latest && isFullMonitoringObservation(latest, record)
      ? [{ ...latest, lifecycleId: record.id }]
      : [];
  }), [visibleRecords]);

  const summary = useMemo(() => {
    const totalRecords = officialEntries.length;
    const totalTreesMonitored = officialEntries.reduce(
      (sum, record) => sum + (Number(record.totalMonitored) || 0), 0);
    const healthy = officialEntries.reduce(
      (sum, record) => sum + (Number(record.healthyCount) || 0), 0);
    const damaged = officialEntries.reduce(
      (sum, record) => sum + (Number(record.damagedCount) || 0), 0);
    const dead = officialEntries.reduce(
      (sum, record) => sum + (Number(record.deadCount) || 0), 0);

    // Two decimals, as the analytics service rounds the same official rate.
    const survivalRate =
      totalTreesMonitored > 0
        ? Number((((healthy + damaged) / totalTreesMonitored) * 100).toFixed(2))
        : null;

    const healthyPercent =
      totalTreesMonitored > 0
        ? Math.round((healthy / totalTreesMonitored) * 100)
        : 0;

    const damagedPercent =
      totalTreesMonitored > 0
        ? Math.round((damaged / totalTreesMonitored) * 100)
        : 0;

    const deadPercent =
      totalTreesMonitored > 0
        ? Math.round((dead / totalTreesMonitored) * 100)
        : 0;

    return {
      totalRecords,
      totalTreesMonitored,
      healthy,
      damaged,
      dead,
      survivalRate,
      healthyPercent,
      damagedPercent,
      deadPercent,
    };
  }, [officialEntries]);

  const trendData = useMemo(() => {
    const start = getRangeStart(trendRange);
    const grouped = new Map();

    const latestByLifecycleMonth = new Map();
    visibleRecords.flatMap((record) =>
      (record.history || []).filter((entry) => isOfficialMonitoringObservation(entry, record))
        .map((entry, index) => ({ ...entry, lifecycleId: record.id, lifecycle: record, __index: index })))
      .sort((a, b) => String(a.monitoredDate || "").localeCompare(String(b.monitoredDate || "")) ||
        Number(a.monitoredAt?.seconds || a.monitoredAt?._seconds || 0) -
        Number(b.monitoredAt?.seconds || b.monitoredAt?._seconds || 0) || a.__index - b.__index)
      .forEach((entry) => {
        const month = String(entry.monitoredDate || "").slice(0, 7);
        if (month) latestByLifecycleMonth.set(`${entry.lifecycleId}|${month}`, entry);
      });
    const entries = [...latestByLifecycleMonth.values()]
      .filter((entry) => isFullMonitoringObservation(entry, entry.lifecycle));
    entries.forEach((record) => {
      const dateValue = record.monitoredDate || record.monitoringDate || record.monitoredAt || record.createdAt;
      if (!dateValue) return;

      const date = normalizeTimestamp(dateValue);
      if (!date) return;
      if (start && date < start) return;

      const key = getMonthKey(date.toISOString());
      if (!key) return;

      const current = grouped.get(key) || {
        month: key,
        alive: 0,
        total: 0,
      };

      current.alive +=
        (Number(record.healthyCount ?? record.healthy) || 0) +
        (Number(record.damagedCount ?? record.damaged) || 0);
      current.total += Number(record.totalMonitored ?? record.totalChecked) || 0;

      grouped.set(key, current);
    });

    const monthCount = trendRange === "12" ? 12 : 6;
    if (trendRange !== "all" || grouped.size === 0) {
      const now = new Date();
      for (let offset = monthCount - 1; offset >= 0; offset -= 1) {
        const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        if (!grouped.has(month)) grouped.set(month, { month, alive: 0, total: 0 });
      }
    }

    return [...grouped.values()].sort((a, b) => a.month.localeCompare(b.month)).map((item) => ({
      month: getMonthLabel(item.month),
      // A month without official observations is a gap, never 0%.
      survivalRate: item.total > 0 ? Number(((item.alive / item.total) * 100).toFixed(2)) : null,
    }));
  }, [visibleRecords, trendRange]);

  const hasMonitoringHistory = visibleRecords.some((record) => (record.history || []).length > 0);

  // Survival KPI, condition summary and trend: approved sample results when there are any (Staff/Admin), otherwise the
  // official full-cohort figures, each labelled for what it is.
  const survivalView = useMemo(() => monitoringSurvivalView({
    sample: isParticipant ? null : sampleResults,
    sampleLoading: !isParticipant && !sampleCurrent,
    sampleError: !isParticipant && sampleResultsError,
    filtered: Boolean(sampleQuery),
    official: { ...summary, survivalRate: loadError ? null : summary.survivalRate, trend: trendData },
    coverage: isParticipant || !sampleCurrent ? null : sampleState.coverage,
    trendRange,
  }), [isParticipant, sampleResults, sampleCurrent, sampleResultsError, sampleQuery, summary, loadError, trendData, trendRange, sampleState.coverage]);
  const survivalTrendEmpty = survivalView.mode === "official" ? !hasMonitoringHistory : !survivalView.trend.some((row) => row.survivalRate !== null);

  const hasGps = form.latitude !== "" && form.longitude !== "";

  function clearPreview() {
    setPhotoFile(null);
    setEvidenceDescriptor(null);

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setPhotoPreview("");
    setForm((previous) => ({ ...previous, latitude: "", longitude: "", accuracy: "", locationCapturedAt: "" }));

    if (uploadInputRef.current) {
      uploadInputRef.current.value = "";
    }
  }

  function resetForm() {
    evidenceAttempt.current.reset();
    setObservationType("official");
    setEditingObservation(null);
    setRetainEvidenceRevision("");
    setForm({
      plantingReportId: "",
      siteId: "",
      siteName: "",
      barangay: "",
      species: "",
      monitoredDate: todayInManila(),
      totalChecked: "",
      healthy: "",
      damaged: "",
      dead: "",
      nextMonitoringDate: "",
      latitude: "",
      longitude: "",
      accuracy: "",
      locationCapturedAt: "",
      maturityStatus: "Immature",
      endOfMonitoring: false,
      remarks: "",
    });

    setFormError("");
    setFieldErrors({});
    setLocationLoading(false);
    setCameraOpen(false);
    clearPreview();
  }

  function closeForm() {
    setCameraOpen(false);
    setShowForm(false);
    resetForm();
  }

  // Historical aggregate monitoring: a follow-up official or early observation for an existing lifecycle.
  // It reuses the legacy aggregate form and APIs and never writes permanent-sample visits.
  function openAggregateObservation(record) {
    setOpenActionMenuId(null);
    resetForm();
    handlePlantingReportChange({ target: { value: record.plantingReportId } });
    setShowForm(true);
  }

  function updateFormField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    if (formError) setFormError("");
    setFieldErrors((previous) => {
      const cleared = clearSharedCountError(previous, field);
      if (!cleared[field]) return cleared;
      const next = { ...cleared };
      delete next[field];
      return next;
    });
  }

  function handlePlantingReportChange(event) {
    const reportId = event.target.value;

    const report = eligiblePlantingReports.find(
      (item) =>
        String(
          getPlantingReportId(item)
        ) === String(reportId)
    );
    clearPreview();
    setLocationLoading(false);

    if (!report) {
      setForm((previous) => ({
        ...previous,
        plantingReportId: "",
        siteId: "",
        siteName: "",
        barangay: "",
        species: "",
        totalChecked: "",
        healthy: "",
        damaged: "",
        dead: "",
        ...EMPTY_MONITORING_EVIDENCE,
      }));
      return;
    }

    setForm((previous) => ({
      ...previous,
      plantingReportId:
        getPlantingReportId(report),
      siteId:
        report.siteId ||
        report.plantingSiteId ||
        "",
      siteName:
        report.siteName ||
        report.plantingLocation ||
        "",
      barangay:
        report.barangay || "",
      species:
        report.species || "",
      totalChecked: "",
      healthy: "",
      damaged: "",
      dead: "",
      ...EMPTY_MONITORING_EVIDENCE,
    }));

    setFormError("");
    setFieldErrors({});
  }

  async function verifyPhotoLocation(file = photoFile) {
    if (!file) {
      setFormError("Please upload or take a photo first.");
      return false;
    }
    setLocationLoading(true);
    try {
      const metadata = await exifr.parse(file, { gps: true, tiff: true, exif: true });
      const latitude = Number(metadata?.latitude);
      const longitude = Number(metadata?.longitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
          !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        throw new Error();
      }
      const captured = metadata?.DateTimeOriginal ?? metadata?.CreateDate;
      setForm((previous) => ({
        ...previous,
        latitude: String(latitude), longitude: String(longitude), accuracy: "",
        locationCapturedAt: captured && !Number.isNaN(new Date(captured).getTime())
          ? new Date(captured).toISOString() : "",
      }));
      setFormError("");
      return true;
    } catch {
      setForm((previous) => ({ ...previous, latitude: "", longitude: "", accuracy: "", locationCapturedAt: "" }));
      setFormError("This photo does not contain GPS location metadata. Please upload an original geotagged photo with location information.");
      return false;
    } finally {
      setLocationLoading(false);
    }
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setFormError("Monitoring photo must be JPG, PNG, or WEBP.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setFormError("The monitoring photo must not exceed 10 MB.");
      event.target.value = "";
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    const preview = URL.createObjectURL(file);
    previewUrlRef.current = preview;

    setPhotoFile(file);
    setEvidenceDescriptor({ source: "uploaded-original" });
    setPhotoPreview(preview);
    await verifyPhotoLocation(file);
  }

  function startSecureCamera() {
    if (!form.plantingReportId || !form.siteId) {
      setFormError("Select an approved planting report before taking a verified photo.");
      return;
    }
    setCameraOpen(true);
  }

  function handleVerifiedCameraCapture({ file, descriptor, location }) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPhotoFile(file);
    setPhotoPreview(url);
    setEvidenceDescriptor(descriptor);
    setForm(previous => ({ ...previous, latitude: String(location.latitude),
      longitude: String(location.longitude), accuracy: String(location.accuracy),
      locationCapturedAt: new Date().toISOString() }));
    setFormError("");
    setCameraOpen(false);
  }

  const cameraBinding = useMemo(() => editingObservation ? {
    workflow: "monitoring-resubmit",
    plantingReportId: form.plantingReportId,
    siteId: form.siteId,
    monitoringId: editingObservation.monitoringId,
    observationId: editingObservation.observationId,
    expectedVersion: editingObservation.expectedVersion,
  } : {
    workflow: observationType === "early" ? "monitoring-early" : "monitoring-official",
    plantingReportId: form.plantingReportId,
    siteId: form.siteId,
  }, [editingObservation, form.plantingReportId, form.siteId, observationType]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    const errors = {};
    if (!form.plantingReportId) errors.plantingReportId = "Select an approved planting report to monitor.";

    if (observationType === "official" && selectedLifecycle?.status === "Not Yet Available") {
      setFormError(`Monitoring is not available yet. You can submit the first monitoring record starting on ${selectedLifecycle.startMonitoringDate}.`);
      return;
    }
    if (observationType === "official" && selectedLifecycle?.status === "Next Monitoring Scheduled") {
      setFormError(`Monitoring is not due yet. You can submit the next monitoring record starting on ${selectedLifecycle.nextMonitoringDate}.`);
      return;
    }
    if (observationType === "official" && selectedLifecycle?.status === "Monitoring Completed") {
      setFormError("The two-year monitoring period for this planting record has been completed. No additional monitoring record can be submitted.");
      return;
    }

    const totalChecked =
      Number(form.totalChecked);
    const healthy =
      Number(form.healthy);
    const damaged =
      Number(form.damaged);
    const dead =
      Number(form.dead);
    const quantityPlanted = Number(selectedReport?.quantityPlanted);

    if (!Number.isInteger(totalChecked) || totalChecked <= 0) {
      errors.totalChecked = "Enter a positive whole number of trees checked.";
    } else if (Number.isInteger(quantityPlanted) && quantityPlanted > 0 && totalChecked > quantityPlanted) {
      errors.totalChecked = `Trees checked cannot exceed the verified planted quantity (${quantityPlanted}).`;
    }
    if (!Number.isInteger(healthy) || healthy < 0) errors.healthy = "Enter a whole number of zero or more.";
    if (!Number.isInteger(damaged) || damaged < 0) errors.damaged = "Enter a whole number of zero or more.";
    if (!Number.isInteger(dead) || dead < 0) errors.dead = "Enter a whole number of zero or more.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.monitoredDate) || form.monitoredDate > todayInManila()) {
      errors.monitoredDate = "Select a valid monitoring date that is not in the future.";
    }

    if (Object.keys(errors).length === 0 &&
      healthy +
        damaged +
        dead !==
      totalChecked
    ) {
      errors.totalChecked = CONDITION_SUM_ERROR;
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstField = Object.keys(errors)[0];
      window.setTimeout(() => document.querySelector(`[data-monitoring-field="${firstField}"]`)?.focus(), 0);
      return;
    }

    if (!photoFile && !editingObservation) {
      setFormError(
        "A monitoring photo is required."
      );
      return;
    }

    if (!hasGps && (!editingObservation || photoFile)) {
      setFormError("This photo does not contain GPS location metadata. Please upload an original geotagged photo with location information.");
      return;
    }

    setActionLoading(true);

    try {
      const payload =
        new FormData();

      payload.append(
        "plantingReportId",
        form.plantingReportId
      );
      payload.append("siteId", form.siteId);
      payload.append("totalMonitored", String(totalChecked));
      payload.append("monitoredDate", form.monitoredDate);
      if (editingObservation && !photoFile) {
        payload.append("retainEvidenceRevision", retainEvidenceRevision);
        payload.append("expectedVersion", String(editingObservation.expectedVersion));
      } else if (editingObservation) {
        payload.append("expectedVersion", String(editingObservation.expectedVersion));
      }
      payload.append(
        "healthyCount",
        String(healthy)
      );
      payload.append(
        "damagedCount",
        String(damaged)
      );
      payload.append(
        "deadCount",
        String(dead)
      );
      payload.append(
        "maturityStatus",
        form.maturityStatus
      );
      payload.append(
        "remarks",
        form.remarks.trim()
      );
      if (photoFile) {
        payload.append("photo", photoFile);
        payload.append("evidenceManifest", JSON.stringify([evidenceDescriptor || { source: "uploaded-original" }]));
      }

      const response =
        await apiRequest(
          editingObservation
            ? `/monitoring/${encodeURIComponent(editingObservation.monitoringId)}/observations/${encodeURIComponent(editingObservation.observationId)}/resubmit`
            : observationType === "early" ? "/monitoring/early" : "/monitoring",
          {
            method: editingObservation ? "PATCH" : "POST",
            body: payload,
            headers: evidenceAttempt.current.headers(),
          }
        );

      const newRecord =
        normalizeMonitoringRecord(
          response.data || {}
        );

      setRecords((previous) => [newRecord, ...previous.filter((item) => item.id !== newRecord.id)]);

      resetForm();
      showSuccess(editingObservation
        ? "Monitoring observation resubmitted for review."
        : "Monitoring record submitted successfully.");
    } catch (error) {
      console.error(
        "Failed to submit monitoring record:",
        error
      );

      setFormError(
        error.message ||
          "Failed to submit monitoring record."
      );
    } finally {
      setActionLoading(false);
    }
  }

  function openDetails(record) {
    setOpenActionMenuId(null);
    setSelectedRecord(record);
    setShowDetails(true);
  }

  function closeDetails() {
    openedMonitoringFromSearchRef.current = "";
    setSelectedRecord(null);
    setShowDetails(false);
  }

  function applyUpdatedRecord(response) {
    const updated = normalizeMonitoringRecord(response.data || {});
    setRecords((previous) => previous.map((record) => record.id === updated.id ? updated : record));
    setSelectedRecord(updated);
  }

  async function runObservationAction(entry, action) {
    if (!selectedRecord || !entry?.id) return;
    let body = { expectedVersion: Number(entry.reviewVersion || 0) };
    if (action === "return" || action === "reject") {
      const reason = window.prompt(action === "return"
        ? "Reason for returning this observation for rechecking:"
        : "Reason for rejecting this observation:");
      if (reason === null) return;
      if (!reason.trim()) {
        setFormError(action === "return" ? "A return reason is required." : "A rejection reason is required.");
        return;
      }
      body = { ...body, reason: reason.trim() };
    } else if (!(await confirm(action === "review"
      ? { title: "Send for Admin decision?", message: "Mark this observation as reviewed and send it to the MENRO Admin for a decision.", confirmLabel: "Mark as reviewed", tone: "primary" }
      : { title: "Approve observation?", message: "Approved results are added to the official survival figures.", confirmLabel: "Approve", tone: "primary" }))) return;
    setActionLoading(true);
    try {
      const response = await apiRequest(
        `/monitoring/${encodeURIComponent(selectedRecord.id)}/observations/${encodeURIComponent(entry.id)}/${action}`,
        { method: "PATCH", body: JSON.stringify(body) });
      applyUpdatedRecord(response);
      showSuccess(action === "review" ? "Monitoring observation reviewed."
        : action === "return" ? "Observation returned for rechecking."
          : action === "approve" ? "Monitoring observation approved."
            : "Monitoring observation rejected.");
    } catch (error) {
      console.error(error);
      if (error.status === 409) {
        setRetryKey((current) => current + 1);
        setFormError("This observation changed while you were reviewing it. The latest information has been loaded.");
      } else setFormError(error.message || "Unable to update monitoring observation.");
    } finally {
      setActionLoading(false);
    }
  }

  function openCorrection(record, entry) {
    evidenceAttempt.current.reset();
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPhotoFile(null);
    setPhotoPreview("");
    setEditingObservation({ monitoringId: record.id, observationId: entry.id,
      expectedVersion: Number(entry.reviewVersion || 0) });
    setObservationType(entry.observationType === "early" ? "early" : "official");
    setRetainEvidenceRevision(String(entry.currentEvidenceRevision || entry.revisionNumber || 1));
    setForm({ plantingReportId: record.plantingReportId, siteId: record.siteId,
      siteName: record.siteName, barangay: record.barangay, species: record.species,
      monitoredDate: entry.monitoredDate || todayInManila(), totalChecked: String(entry.totalMonitored || ""),
      healthy: String(entry.healthyCount ?? ""), damaged: String(entry.damagedCount ?? ""),
      dead: String(entry.deadCount ?? ""), nextMonitoringDate: record.nextMonitoringDate || "",
      latitude: String(entry.latitude ?? ""), longitude: String(entry.longitude ?? ""), accuracy: "",
      locationCapturedAt: "", maturityStatus: entry.maturityStatus || "Immature",
      endOfMonitoring: false, remarks: entry.remarks || "" });
    setFormError(""); setFieldErrors({}); setShowDetails(false); setShowForm(true);
  }

  async function archiveRecord(record) {
    const confirmed = await confirm({
      title: "Archive monitoring record?",
      message: `${monitoringDisplayId(record)} will be removed from the active list. Its history is kept.`,
      confirmLabel: "Archive record",
    });

    if (!confirmed) return;

    setActionLoading(true);

    try {
      await apiRequest(
        `/monitoring/${record.id}/archive`,
        {
          method: "PATCH",
          body: JSON.stringify({}),
        }
      );

      setRecords(
        (previous) =>
          previous.filter(
            (item) =>
              item.id !== record.id
          )
      );

      setOpenActionMenuId(null);

      if (
        selectedRecord?.id ===
        record.id
      ) {
        closeDetails();
      }

      showSuccess(
        "Monitoring record archived."
      );
    } catch (error) {
      console.error(error);
      setFormError(
        error.message ||
          "Unable to archive monitoring record."
      );
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="sm-page">
        <PageLoadingState message="Loading survival monitoring..." />
      </div>
    );
  }

  const selectedView = selectedRecord ? lifecycleMonitoringView(selectedRecord) : null;
  if (loadError && !isParticipant) {
    return <div className="sm-page"><div role="alert" style={{ minHeight: "420px", display: "grid", placeContent: "center", justifyItems: "center", gap: "14px", color: "#526159", fontSize: "13px", fontWeight: 600 }}><span>{loadError}</span><button type="button" className="sm-secondary-button" onClick={() => setRetryKey((key) => key + 1)}>Retry</button></div></div>;
  }

  return (
    <div className="sm-page">
      <h1 className="page-title">Survival Monitoring</h1>

      {/* Admin: the read-only seven-section form for one visit chosen from Monitoring Records. Remounted per
          visit; Approve/Return sit at its bottom and refresh the table after a decision. */}
      {sampleVisitsEnabled && reviewVisitId && (
        <PermanentSampleMonitoringPage key={reviewVisitId} embedded open reviewVisitId={reviewVisitId}
          onClose={() => setReviewVisitId("")} onReviewed={() => { loadSampleVisits(); setRetryKey((current) => current + 1); }} />
      )}

      {/* Mounted on first use and kept mounted, so unsaved per-tree edits survive closing and reopening. */}
      {isStaff && sampleFormMounted && (
        <PermanentSampleMonitoringPage embedded open={sampleFormOpen} onClose={() => { setSampleFormOpen(false); setRetryKey((current) => current + 1); }} setupPendingReports={formRows} requestedReport={sampleRequest} />
      )}

      {isParticipant && loadError && (
        <p role="status">Monitoring data is unavailable right now. Refresh to try again.</p>
      )}

      {/* KPI CARDS */}
      <KpiGrid label="Survival monitoring summary">
        <KpiCard title="Approved Full Cohorts" value={loadError ? "—" : summary.totalRecords} description="Official observations" tone="total" />
        <KpiCard title="Total Trees Monitored" value={loadError ? "—" : summary.totalTreesMonitored} description="Admin-approved full cohorts" tone="blue" />
        <KpiCard title={survivalView.kpi.title} value={survivalView.kpi.value} description={survivalView.kpi.description} tone="green" />
        <KpiCard title="Total Trees Lost" value={loadError ? "—" : summary.dead} description="Approved full-cohort records" tone="red" />
      </KpiGrid>

      {/* FILTERS */}
      <div className="sm-filter-row">
        <div className="sm-search-wrap">
          <FiSearch size={15} />
          <input
            type="text"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search monitoring records..."
          />
        </div>

        <select
          className="sm-filter-select"
          value={siteFilter}
          onChange={(event) => setSiteFilter(event.target.value)}
        >
          <option value="All">All Sites</option>
          {siteOptions.map((site) => (
            <option key={site} value={site}>
              {site}
            </option>
          ))}
        </select>

        <select
          className="sm-filter-select"
          value={speciesFilter}
          onChange={(event) => setSpeciesFilter(event.target.value)}
        >
          <option value="All">All Species</option>
          {speciesOptions.map((species) => (
            <option key={species} value={species}>
              {species}
            </option>
          ))}
        </select>

        <select
          className="sm-filter-select"
          value={conditionFilter}
          onChange={(event) => setConditionFilter(event.target.value)}
        >
          <option value="All">All Conditions</option>
          <option value="Healthy">Healthy</option>
          <option value="Damaged">Damaged</option>
          <option value="Dead">Dead</option>
        </select>

        <div className="sm-date-filter-wrap">
          <button
            type="button"
            className="sm-filter-button"
            onClick={() => setShowDateFilter((current) => !current)}
          >
            <FiCalendar size={14} />
            {dateFrom || dateTo ? "Date Range Applied" : "Select Date Range"}
          </button>

          {showDateFilter && (
            <div className="sm-date-popover">
              <div className="sm-date-field">
                <label>From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                />
              </div>

              <div className="sm-date-field">
                <label>To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                />
              </div>

              <div className="sm-date-actions">
                <button
                  type="button"
                  className="sm-text-button"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                  }}
                >
                  Clear
                </button>

                <button
                  type="button"
                  className="sm-primary-small"
                  onClick={() => setShowDateFilter(false)}
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="sm-header-actions">
          <button
            type="button"
            className="sm-icon-button"
            title="Refresh data"
            onClick={refreshPlantingReports}
            disabled={actionLoading}
          >
            <FiRefreshCw size={16} />
          </button>

          {/* The single monitoring action, for authorized MENRO Staff only (label requested by MENRO). It opens
              the Monitor Planted Trees modal; per-tree data never goes to aggregate records. Admin never creates
              or submits monitoring records, so Admin has no such button; Admin keeps read-only record details
              and the review actions inside them (backend RBAC enforces both). */}
          {isStaff && (
            <button
              type="button"
              className="sm-primary-button"
              onClick={() => { setSampleRequest(null); setSampleFormMounted(true); setSampleFormOpen(true); }}
            >
              <FiPlus size={15} aria-hidden="true" data-testid="monitor-planted-trees-add-icon" />
              Monitor Planted Trees
            </button>
          )}
        </div>
      </div>

      {/* ANALYTICS */}
      <div className="sm-analytics-grid">
        <section className="sm-chart-card">
          <div className="sm-card-heading-row">
            <div>
              <h2>{survivalView.trendTitle}</h2>
              <p>{survivalView.trendSubtitle}</p>
            </div>

            <select
              className="sm-trend-select"
              value={trendRange}
              onChange={(event) => setTrendRange(event.target.value)}
            >
              <option value="6">Last 6 Months</option>
              <option value="12">Last 12 Months</option>
              <option value="all">All Time</option>
            </select>
          </div>

          <div className="sm-chart-area">
              <ResponsiveContainer
                width="100%"
                height="100%"
                initialDimension={MONITORING_CHART_INITIAL_SIZE}
              >
                <LineChart data={survivalView.trend} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} minTickGap={20} />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(value) => `${value}%`}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [formatRate(value), survivalView.survivalLabel]}
                  />
                  <Line
                    type="monotone"
                    dataKey="survivalRate"
                    connectNulls={false}
                    stroke="#138a4b"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
          </div>
          {survivalTrendEmpty && (survivalView.mode === "loading" ? (
            <div className="sm-chart-empty-message">
              <LoadingIndicator variant="inline" message={survivalView.emptyMessage} />
            </div>
          ) : (
            <p className="sm-chart-empty-message" role="status">
              {survivalView.emptyMessage}
            </p>
          ))}
        </section>

        <section className="sm-summary-card">
          <div className="sm-card-heading-row">
            <div>
              <h2>Monitoring Summary</h2>
              <p>{survivalView.mode === "sample"
                ? "Permanent sample trees, latest Admin-approved visit"
                : "Overall condition of approved full-cohort trees"}</p>
            </div>
          </div>

          <div className="sm-volume-list">
            {survivalView.conditions.map((row) => (
              <div className="sm-volume-row" key={row.condition}>
                <div className="sm-volume-label">
                  <span
                    className={`sm-volume-dot sm-fill-${row.condition === "Needs Rechecking" ? "rechecking" : row.condition.toLowerCase()}`}
                  />
                  <div>
                    <strong>{row.label}</strong>
                    <small>{row.note}</small>
                  </div>
                </div>

                <div className="sm-volume-progress">
                  <div className="sm-volume-top">
                    <span>
                      {row.count} ({row.percent}%)
                    </span>
                    <strong>{row.percent}%</strong>
                  </div>
                  <div className="sm-progress-track">
                    <div
                      className={`sm-progress-fill sm-fill-${row.condition === "Needs Rechecking" ? "rechecking" : row.condition.toLowerCase()}`}
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}

            <div className="sm-volume-row sm-survival-row">
              <div className="sm-volume-label">
                <div className="sm-survival-icon">
                  <FiTrendingUp size={16} />
                </div>
                <div>
                  <strong>{survivalView.survivalLabel}</strong>
                  <small>{survivalView.mode === "sample" ? "Healthy and damaged (living) sample trees" : "Overall percentage"}</small>
                </div>
              </div>

              <div className="sm-volume-progress">
                <div className="sm-volume-top">
                  <span>{formatRate(survivalView.survivalRate)}</span>
                  <strong>{formatRate(survivalView.survivalRate)}</strong>
                </div>
                <div className="sm-progress-track">
                  <div
                    className="sm-progress-fill sm-fill-survival"
                    style={{ width: `${survivalView.survivalRate ?? 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* RECORDS */}
      <section className="sm-records-card">
        <div className="sm-records-header">
          <h2>Monitoring Lifecycles</h2>
          {sampleVisitsEnabled && sampleVisitsState.loading && <LoadingIndicator message="Loading permanent-sample monitoring visits…" />}
          {sampleVisitsEnabled && sampleVisitsState.error && (
            <p role="alert" className="sm-site-sub">
              {sampleVisitsState.error} Aggregate monitoring records are unaffected.{" "}
              <button type="button" className="sm-text-button" onClick={loadSampleVisits}>Retry</button>
            </p>
          )}
          {sampleVisitsEnabled && sampleVisitsState.writesPaused && <p role="status" className="sm-site-sub">Permanent-sample changes are paused. Visits stay viewable; Approve and Return are unavailable.</p>}
          {sampleVisitsEnabled && sampleVisitsState.labelsIncomplete && <p role="status" className="sm-site-sub">Some submitter, report or site labels could not be loaded and are shown as unavailable.</p>}
          {trackingLookupFailed && (
            <p role="alert" className="sm-site-sub">
              Monitoring setup status for verified planting reports could not be loaded. Verified reports are still listed.{" "}
              <button type="button" className="sm-text-button" onClick={() => setTrackingLookupRun((run) => run + 1)}>Retry setup status</button>
            </p>
          )}
          {sampleVisitsEnabled && sampleVisitsState.truncated && <p role="alert" className="sm-site-sub">Not every permanent-sample visit could be listed (more than {(MAX_SAMPLE_VISIT_PAGES * SAMPLE_VISIT_PAGE_SIZE).toLocaleString()} visits). Contact the system administrator.</p>}
        </div>

        <div className="sm-table-wrap">
          <table className="sm-table">
            <thead>
              <tr>
                <th>Monitoring ID</th>
                <th>Planting Report</th>
                <th>Planting Site</th>
                <th>Start Monitoring Date</th>
                <th>Next Monitoring Date</th>
                <th>Status</th>
                <th>Latest Condition</th>
                <th className="sm-actions-heading">Actions</th>
              </tr>
            </thead>

            {tableRows > 0 && (
              <tbody>
                {pagedRecords.map((record) => {
                  const view = lifecycleMonitoringView(record);
                  const condition = view?.condition || record.condition;
                  const meta =
                    CONDITION_META[condition] || (condition === "Needs Rechecking" ? CONDITION_META.Damaged : CONDITION_META.Healthy);
                  const canMonitor = isStaff && cohortFeatureEnabled && !record.archived && Boolean(view?.action) && Boolean(record.plantingReportId);

                  return (
                    <tr key={record.id} data-lifecycle-row={monitoringDisplayId(record)}>
                      <td>
                        <span className="sm-record-id">{monitoringDisplayId(record)}</span>
                      </td>
                      <td>{isHistoricalLifecycle(record)
                        ? <>{record.historicalRecordId}<span className="sm-site-sub">Historical planting record</span></>
                        : formatDisplayId("RPT", record.plantingReportNumber, record.plantingReportId)}</td>
                      <td>
                        <strong className="sm-site-name">
                          {record.siteName || "—"}
                        </strong>
                        {record.barangay && (
                          <span className="sm-site-sub">
                            Barangay {record.barangay}
                          </span>
                        )}
                      </td>
                      <td>{view ? <>{view.start ? formatDate(view.start) : "—"}{view.startNote && <span className="sm-site-sub">{view.startNote}</span>}</> : formatDate(record.startMonitoringDate)}</td>
                      <td>{view ? <>{view.next ? formatDate(view.next) : "Not Scheduled"}{view.nextNote && <span className="sm-site-sub">{view.nextNote}</span>}</> : record.nextMonitoringDate ? formatDate(record.nextMonitoringDate) : monitoringScheduleLabel(record)}</td>
                      <td>
                        <MonitoringStatusBadge label={view?.status || monitoringStatusLabel(record.status) || "—"} />
                        {!view && <span className="sm-site-sub">{earlyMonitoringLabel(record)}</span>}
                        {canMonitor && <button type="button" className="sm-row-monitor-button" aria-label={`${view.action} for ${monitoringDisplayId(record)}`} onClick={() => monitorLifecycle(record)}>{view.action}</button>}
                        {isHistoricalLifecycle(record) && <span className="sm-site-sub" data-historical-monitoring-status>{historicalMonitoringStatus(record)}</span>}
                        {canSubmitHistoricalAssessment(record, userRole) && <button type="button" className="sm-row-monitor-button" aria-label={`Submit Field Assessment for ${monitoringDisplayId(record)}`} onClick={() => setHistoricalAssessment(record)}>Submit Field Assessment</button>}
                      </td>
                      <td>
                        <span
                          className="sm-condition-badge"
                          style={{
                            background: meta.soft,
                            color: meta.color,
                          }}
                        >
                          {condition}
                        </span>
                        {view?.latest && <span className="sm-site-sub">{view.latest}</span>}
                        {!view && record.results?.provisional && <span className="sm-site-sub">Latest submission: {record.results.provisional.status} (provisional)</span>}
                      </td>
                      <td>
                        <div
                          className="sm-row-actions"
                          data-monitoring-action-menu
                        >
                          <button
                            type="button"
                            className="sm-row-icon-button"
                            title="View monitoring record"
                            onClick={() => openDetails(record)}
                          >
                            <FiEye size={14} />
                          </button>

                          {(isStaff || isAdmin) && (
                            <>
                              <button
                                type="button"
                                className="sm-row-icon-button"
                                title="More actions"
                                onClick={() =>
                                  setOpenActionMenuId((current) =>
                                    current === record.id ? null : record.id
                                  )
                                }
                              >
                                <FiMoreVertical size={15} />
                              </button>

                              {openActionMenuId === record.id && (
                                <div className="sm-action-menu">
                                  {isStaff && !isHistoricalLifecycle(record) && !record.archived && record.status !== "Monitoring Completed" && !isAwaitingMonitoringSetup(record) && (
                                    <button
                                      type="button"
                                      onClick={() => openAggregateObservation(record)}
                                    >
                                      <FiPlus size={14} />
                                      Record Aggregate Observation
                                    </button>
                                  )}
                                  {/* A historical lifecycle is archived and restored with its historical record. */}
                                  {isHistoricalLifecycle(record) ? (
                                    canSubmitHistoricalAssessment(record, userRole) && (
                                      <button type="button" onClick={() => { setOpenActionMenuId(null); setHistoricalAssessment(record); }}>
                                        <FiPlus size={14} />
                                        Submit Field Assessment
                                      </button>
                                    )
                                  ) : (
                                  <button
                                    type="button"
                                    onClick={() => archiveRecord(record)}
                                  >
                                    <FiArchive size={14} />
                                    Archive Record
                                  </button>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {/* Staff/Admin: verified planting reports with no monitoring record yet. Tracking only — no
                    observation, approval or monitoring action; View opens the report and its Monitoring Status. */}
                {pagedTrackingRows.map((row) => (
                  <tr key={`tracking-${row.plantingReportId}`} data-tracking-row={row.plantingReportId} data-monitoring-policy={row.policy} className="sm-tracking-row">
                    <td>
                      <span className="sm-record-id sm-record-id-pending">Not yet assigned</span>
                      <span className="sm-tracking-badge">Tracking only</span>
                      <span className="sm-site-sub">Verified planting report · no monitoring record yet</span>
                    </td>
                    <td>{trackingReportNumber(row)}</td>
                    <td>
                      <strong className="sm-site-name">{row.siteName || "Site not recorded"}</strong>
                      {row.barangay && <span className="sm-site-sub">Barangay {row.barangay}</span>}
                    </td>
                    <td>{row.startMonitoringDate ? <>{formatDate(row.startMonitoringDate)}<span className="sm-site-sub">{row.policy === "LEGACY" ? "Opens for first observation" : "First visit due"}</span></> : row.startLabel}</td>
                    <td>{row.nextLabel}</td>
                    <td>
                      <MonitoringStatusBadge label={row.stage} />
                      {/* Specific readiness reason; the Staff Spot-Check policy explanation and the
                          monitoring method are not repeated in the table (method stays in details). */}
                      {row.status !== TRACKING_STATUS.SPOT_CHECK && <span className="sm-site-sub">{row.status}</span>}
                      {row.setup && <span className="sm-site-sub">{row.setup}</span>}
                    </td>
                    <td>
                      <span className="sm-condition-badge" style={{ background: CONDITION_META["Not Yet Monitored"].soft, color: CONDITION_META["Not Yet Monitored"].color }}>
                        Not Yet Monitored
                      </span>
                    </td>
                    <td>
                      <div className="sm-row-actions">
                        <button
                          type="button"
                          className="sm-row-icon-button"
                          title="View monitoring record details"
                          aria-label={`View monitoring record details for ${trackingReportNumber(row)}`}
                          onClick={() => setTrackingDetailsId(row.plantingReportId)}
                        >
                          <FiEye size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {/* Admin only: Staff-submitted permanent-sample visits (never drafts). View opens the read-only
                    seven-section form; Approve/Return appear at its bottom only for eligible pending visits. */}
                {pagedSampleVisits.map((visit) => {
                  const decidable = canDecideVisit(visit, { writesPaused: sampleVisitsState.writesPaused });
                  return (
                    <tr key={`visit-${visit.id}`} data-sample-visit-row={visit.id}>
                      <td>
                        <span className="sm-record-id">{visit.id}</span>
                        <span className="sm-site-sub">Permanent sample visit</span>
                      </td>
                      <td>{visit.reportNumber || "—"}</td>
                      <td>
                        <strong className="sm-site-name">{visit.siteName || "—"}</strong>
                        {visit.barangay && <span className="sm-site-sub">Barangay {visit.barangay}</span>}
                      </td>
                      <td>{formatDate(visit.visitDate)}<span className="sm-site-sub">Scheduled visit</span></td>
                      <td>—</td>
                      <td>
                        <MonitoringStatusBadge label={visitStatusLabel(visit.status)} />
                        <span className="sm-site-sub">{visit.submittedByName === null ? "Submitter unavailable" : `Submitted by ${visit.submittedByName || "MENRO Staff"}`}</span>
                        <span className="sm-site-sub">Monitored {visit.dateMonitored ? formatDate(visit.dateMonitored) : "date not recorded"}</span>
                      </td>
                      <td>{`${visit.progress?.completed ?? 0}/${visit.progress?.total ?? 0} sample trees assessed`}</td>
                      <td>
                        <div className="sm-row-actions">
                          <button
                            type="button"
                            className="sm-row-icon-button"
                            title={decidable ? "View monitoring visit (awaiting Admin review)" : "View monitoring visit"}
                            aria-label={`View monitoring visit ${visit.id}`}
                            onClick={() => setReviewVisitId(visit.id)}
                          >
                            <FiEye size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>

          {tableRows === 0 && (
            <div className="sm-empty-state">
              <div className="sm-empty-illustration">
                <FiFileText size={28} />
                <FiSearch size={22} />
              </div>

              <strong>
                {loadError
                  ? "Monitoring data unavailable"
                  : visibleRecords.length === 0 && sampleVisits.length === 0 && trackingRows.length === 0
                  ? "No monitoring records yet"
                  : "No matching monitoring records"}
              </strong>

              <p>
                {loadError
                  ? "Refresh the page to try loading your records again."
                  : visibleRecords.length === 0 && sampleVisits.length === 0 && trackingRows.length === 0
                  ? isParticipant
                    ? "Your monitoring records will appear here after you submit updates for verified planting reports."
                    : "Survival monitoring records will appear here after MENRO Staff submit authorized observations."
                  : "Try changing or clearing the current filters."}
              </p>
            </div>
          )}
        </div>

        <div className="sm-table-footer">
          {/* Rows shown vs. persistent monitoring records: tracking-only rows are never counted as records. */}
          <span data-records-count={totalRows} data-tracking-count={filteredTrackingRows.length}>
            Showing {tableRows === 0 ? 0 : pageStart + 1} to {pageEnd} of {tableRows} {tableRows === 1 ? "row" : "rows"}
            {" · "}{totalRows} monitoring {totalRows === 1 ? "record" : "records"}
            {filteredTrackingRows.length > 0 && (
              <span className="sm-tracking-count">
                {" · "}{filteredTrackingRows.length} verified planting {filteredTrackingRows.length === 1 ? "report" : "reports"} awaiting monitoring (tracking only, not monitoring records)
              </span>
            )}
          </span>

          <nav className="sm-pagination" aria-label="Monitoring records pages">
            <button type="button" aria-label="Previous page" disabled={recordsPage <= 1} onClick={() => setRecordsPage(recordsPage - 1)}>
              ‹
            </button>
            {Array.from({ length: recordsPageCount }, (_, index) => index + 1)
              .filter((page) => recordsPageCount <= 7 || Math.abs(page - recordsPage) <= 2 || page === 1 || page === recordsPageCount)
              .map((page) => (
                <button key={page} type="button" className={page === recordsPage ? "is-active" : undefined}
                  aria-label={`Page ${page}`} aria-current={page === recordsPage ? "page" : undefined} onClick={() => setRecordsPage(page)}>
                  {page}
                </button>
              ))}
            <button type="button" aria-label="Next page" disabled={recordsPage >= recordsPageCount} onClick={() => setRecordsPage(recordsPage + 1)}>
              ›
            </button>
          </nav>
        </div>
      </section>

      {/* ADD MONITORING RECORD */}
      {showForm && isStaff && (
        <div className="sm-modal-backdrop">
          <div className="sm-modal">
            <div className="sm-modal-header">
              <div>
                <h2>{editingObservation ? "Edit Returned Monitoring Observation" : "Record Aggregate Monitoring Observation"}</h2>
                <p>
                  Monitor a verified planting report and document the current
                  survival condition.
                </p>
              </div>

              <button
                type="button"
                className="sm-modal-close"
                onClick={closeForm}
              >
                <FiX size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="sm-modal-body">
                <FormAlert type="error">{formError}</FormAlert>
                {!editingObservation && selectedEarlyPolicy?.enabled && (
                  <div className="sm-form-section">
                    <label className="sm-label">Monitoring Type</label>
                    <select className="sm-input" value={observationType}
                      onChange={(event) => setObservationType(event.target.value)}>
                      <option value="official">Official Survival Monitoring</option>
                      <option value="early">Early Survival Monitoring</option>
                    </select>
                    {observationType === "early" && <div className="sm-helper">
                      Opens {formatDate(selectedEarlyPolicy.openingDate)}; on-time deadline {formatDate(selectedEarlyPolicy.deadlineDate)}. New early submissions close when official monitoring opens on {formatDate(selectedEarlyPolicy.officialOpeningDate)}.
                    </div>}
                  </div>
                )}
                {!formError && observationType === "official" && selectedLifecycle?.status === "Not Yet Available" && (
                  <FormAlert type="info">Monitoring is not available yet. You can submit the first monitoring record starting on {formatDate(selectedLifecycle.startMonitoringDate)}, which is two weeks after the planting event.</FormAlert>
                )}
                {!formError && observationType === "official" && selectedLifecycle?.status === "Next Monitoring Scheduled" && (
                  <FormAlert type="info">Monitoring is not due yet. You can submit the next monitoring record starting on {formatDate(selectedLifecycle.nextMonitoringDate)}.</FormAlert>
                )}
                {!formError && observationType === "official" && selectedLifecycle?.status === "Monitoring Completed" && (
                  <FormAlert type="info">The two-year monitoring period for this planting record has been completed. No additional monitoring record can be submitted.</FormAlert>
                )}

                <div className="sm-form-section">
                  <div className="sm-form-section-title">
                    <FiFileText size={15} />
                    Verified Planting Report
                  </div>

                  <label className="sm-label">
                    Planting Report <span>*</span>
                  </label>

                  <select
                    className={`sm-input ${fieldErrors.plantingReportId ? "is-invalid" : ""}`}
                    data-monitoring-field="plantingReportId"
                    value={form.plantingReportId}
                    onChange={handlePlantingReportChange}
                  >
                    <option value="">Select verified planting report</option>
                    {eligiblePlantingReports.map((report) => (
                      <option
                        key={getPlantingReportId(report)}
                        value={getPlantingReportId(report)}
                      >
                        {formatDisplayId("RPT", report.reportNumber, report.reportId, getPlantingReportId(report))} — {report.eventName || "Planting Event"} — {report.siteName || report.plantingLocation || "Planting Site"}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.plantingReportId && <div className="sm-field-error">{fieldErrors.plantingReportId}</div>}

                  {eligiblePlantingReports.length === 0 && (
                    <div className="sm-helper">
                      No verified planting report is currently available for
                      monitoring.
                    </div>
                  )}

                  {form.plantingReportId && (
                    <>
                      <div className="sm-selected-report">
                        <div>
                          <span>Planting Site</span>
                          <strong>{form.siteName || "—"}</strong>
                        </div>
                        <div>
                          <span>Barangay</span>
                          <strong>{form.barangay || "—"}</strong>
                        </div>
                        <div>
                          <span>Species</span>
                          <strong>{form.species || "—"}</strong>
                        </div>
                        <div>
                          <span>Planting Event / Group</span>
                          <strong>{selectedReport?.eventName || selectedReport?.organizationName || selectedReport?.participantName || "—"}</strong>
                        </div>
                        <div>
                          <span>Verified Planted Quantity</span>
                          <strong>{selectedReport?.quantityPlanted ?? "—"}</strong>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="sm-form-section sm-summary-section">
                  <div className="sm-form-section-title">
                    <FiActivity size={15} />
                    Monitoring Summary
                  </div>

                  <div className="sm-form-grid">
                    <div><label className="sm-label">Start Monitoring Date</label><div className="sm-input">{selectedLifecycle?.startMonitoringDate ? formatDate(selectedLifecycle.startMonitoringDate) : "Select a planting report"}</div></div>
                    <div><label className="sm-label">Next Monitoring Date</label><div className="sm-input">{selectedLifecycle?.nextMonitoringDate ? formatDate(selectedLifecycle.nextMonitoringDate) : "Available after first monitoring submission"}</div></div>
                    <div>
                      <label className="sm-label">Date Monitored <span>*</span></label>
                      <input type="date" max={todayInManila()} data-monitoring-field="monitoredDate"
                        className={`sm-input ${fieldErrors.monitoredDate ? "is-invalid" : ""}`}
                        value={form.monitoredDate} onChange={(event) => updateFormField("monitoredDate", event.target.value)} />
                      {fieldErrors.monitoredDate && <div className="sm-field-error">{fieldErrors.monitoredDate}</div>}
                    </div>

                    <div>
                      <label className="sm-label">
                        Total Trees Checked <span>*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={selectedReport?.quantityPlanted || undefined}
                        step="1"
                        data-monitoring-field="totalChecked"
                        className={`sm-input ${fieldErrors.totalChecked ? "is-invalid" : ""}`}
                        value={form.totalChecked}
                        onChange={(event) =>
                          updateFormField("totalChecked", event.target.value)
                        }
                        placeholder="0"
                      />
                      {fieldErrors.totalChecked && <div className="sm-field-error">{fieldErrors.totalChecked}</div>}
                    </div>

                    <div>
                      <label className="sm-label">
                        Healthy <span>*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        data-monitoring-field="healthy"
                        className={`sm-input ${fieldErrors.healthy ? "is-invalid" : ""}`}
                        value={form.healthy}
                        onChange={(event) =>
                          updateFormField("healthy", event.target.value)
                        }
                        placeholder="0"
                      />
                      {fieldErrors.healthy && <div className="sm-field-error">{fieldErrors.healthy}</div>}
                    </div>

                    <div>
                      <label className="sm-label">
                        Damaged <span>*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        data-monitoring-field="damaged"
                        className={`sm-input ${fieldErrors.damaged ? "is-invalid" : ""}`}
                        value={form.damaged}
                        onChange={(event) =>
                          updateFormField("damaged", event.target.value)
                        }
                        placeholder="0"
                      />
                      {fieldErrors.damaged && <div className="sm-field-error">{fieldErrors.damaged}</div>}
                    </div>

                    <div>
                      <label className="sm-label">
                        Dead <span>*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        data-monitoring-field="dead"
                        className={`sm-input ${fieldErrors.dead ? "is-invalid" : ""}`}
                        value={form.dead}
                        onChange={(event) =>
                          updateFormField("dead", event.target.value)
                        }
                        placeholder="0"
                      />
                      {fieldErrors.dead && <div className="sm-field-error">{fieldErrors.dead}</div>}
                    </div>

                    <div>
                      <label className="sm-label">
                        Maturity Status <span>*</span>
                      </label>
                      <select
                        className="sm-input"
                        value={form.maturityStatus}
                        onChange={(event) =>
                          updateFormField(
                            "maturityStatus",
                            event.target.value
                          )
                        }
                      >
                        <option value="Immature">Immature</option>
                        <option value="Mature">Mature</option>
                      </select>
                    </div>

                  </div>

                  <div className="sm-helper">
                    Healthy + Damaged + Dead must equal Total Trees Checked.
                    Survival rate counts Healthy and Damaged trees as surviving.
                  </div>
                  {editingObservation && !photoFile && (
                    <div className="sm-helper">
                      Validated evidence revision {retainEvidenceRevision} will be reused unless you select a replacement photo.
                    </div>
                  )}
                  {preview.validTotal && (
                    <div className="sm-selected-report">
                      <div><span>Verified Planted Trees</span><strong>{preview.verifiedQuantity}</strong></div>
                      <div><span>Total Trees Checked</span><strong>{preview.totalChecked}</strong></div>
                      <div><span>Unassessed Trees</span><strong>{preview.unassessed}</strong></div>
                      <div><span>Observation Coverage</span><strong>{Math.round(preview.coverageRate * 100) / 100}%</strong></div>
                      <div><span>Observation Survival Rate</span><strong>{preview.validCounts ? `${Math.round(preview.survivalRate * 100) / 100}%` : "Complete valid tree counts"}</strong></div>
                      <div><span>Observation Mortality Rate</span><strong>{preview.validCounts ? `${Math.round(preview.mortalityRate * 100) / 100}%` : "Complete valid tree counts"}</strong></div>
                      <div><span>Assessment Type</span><strong>{preview.assessmentType}</strong></div>
                    </div>
                  )}
                </div>

                <div className="sm-form-section sm-location-section">
                  <div className="sm-form-section-title">
                    <FiMapPin size={15} />
                    Photo Location Verification
                  </div>

                  <div className="sm-gps-card">
                    <div>
                      <strong>
                        {hasGps
                          ? "Photo GPS found"
                          : "Verify photo location"}
                      </strong>
                      <span>
                        Location is read from the selected photo's EXIF metadata.
                      </span>
                    </div>

                    <button
                      type="button"
                      className="sm-secondary-button"
                      onClick={() => void verifyPhotoLocation()}
                      disabled={locationLoading}
                    >
                      <FiMapPin size={14} />
                      {locationLoading ? "Reading Photo..." : "Verify Photo Location"}
                    </button>
                  </div>

                  {hasGps && (
                    <>
                      <div className="sm-gps-values">
                        <div>
                          <span>Latitude</span>
                          <strong>{form.latitude}</strong>
                        </div>
                        <div>
                          <span>Longitude</span>
                          <strong>{form.longitude}</strong>
                        </div>
                        <div>
                          <span>Source</span>
                          <strong>{evidenceDescriptor?.source === "browser-camera" ? "Verified browser camera session" : "Photo EXIF metadata"}</strong>
                        </div>
                      </div>
                      {selectedSite && <div ref={locationMapContainerRef} className="sm-location-map" aria-label="Photo and planting site location map" />}
                    </>
                  )}
                </div>

                <div className="sm-form-section sm-photo-section">
                  <div className="sm-form-section-title">
                    <FiCamera size={15} />
                    Monitoring Photo
                  </div>

                  <input
                    ref={uploadInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sm-hidden-input"
                    onChange={handlePhotoChange}
                  />

                  {photoPreview ? (
                    <div className="sm-photo-preview-wrap">
                      <img
                        src={photoPreview}
                        alt="Monitoring preview"
                        className="sm-photo-preview"
                      />
                      <div className="sm-photo-preview-footer">
                        <span>
                          {photoFile?.name} •{" "}
                          {photoFile ? formatFileSize(photoFile.size) : ""}
                        </span>
                        <button
                          type="button"
                          className="sm-text-button"
                          onClick={clearPreview}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="sm-upload-box">
                      <FiCamera size={23} />
                      <strong>Monitoring Photo Evidence</strong>
                      <span>JPG, PNG, or WEBP up to 10 MB</span>

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "center",
                          gap: "10px",
                          flexWrap: "wrap",
                          marginTop: "12px",
                        }}
                      >
                        <button
                          type="button"
                          className="sm-primary-button"
                          onClick={startSecureCamera}
                        >
                          <FiCamera size={14} />
                          Take Photo
                        </button>

                        <button
                          type="button"
                          className="sm-secondary-button"
                          onClick={() => uploadInputRef.current?.click()}
                        >
                          <FiImage size={14} />
                          Upload Existing Photo
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="sm-form-section sm-form-section-last">
                  <label className="sm-label">Remarks</label>
                  <textarea
                    className="sm-textarea"
                    value={form.remarks}
                    onChange={(event) =>
                      updateFormField("remarks", event.target.value)
                    }
                    placeholder="Describe the current condition of the monitored trees..."
                  />
                </div>
              </div>

              <div className="sm-modal-footer">
                <button
                  type="button"
                  className="sm-secondary-button"
                  onClick={closeForm}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="sm-primary-button"
                  disabled={actionLoading}
                >
                  {actionLoading
                    ? "Submitting..."
                    : "Submit Aggregate Monitoring Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MONITORING DETAILS DRAWER */}
      {trackingDetails && (
        <MonitoringTrackingDetails row={trackingDetails} onClose={() => setTrackingDetailsId("")} />
      )}

      {showDetails && selectedRecord && (
        // Centered Monitoring Record Details popup (same modal behavior and layout as View Planting Report).
        <ModalDialog label="Monitoring Record Details" className="sm-record-dialog" onClose={closeDetails} returnFocusSelector=".sm-records-card">
        <div
          className="sm-record-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetails();
          }}
        >
          <section className="sm-record-modal sm-record-modal-full" data-monitoring-record={selectedRecord.id}>
            <div className="sm-drawer-header sm-record-modal-header">
              <div>
                <h2>Monitoring Record Details</h2>
                <p className="sm-record-modal-subtitle">Survival Monitoring</p>
                <div className="sm-drawer-meta">
                  <span
                    className="sm-condition-badge"
                    style={{
                      background:
                        CONDITION_META[selectedRecord.condition]?.soft,
                      color: CONDITION_META[selectedRecord.condition]?.color,
                    }}
                  >
                    {selectedView?.condition || selectedRecord.condition}
                  </span>
                  <span>Monitoring ID: {monitoringDisplayId(selectedRecord)}</span>
                </div>
              </div>

              <button
                type="button"
                className="sm-modal-close sm-record-modal-close"
                onClick={closeDetails}
                aria-label="Close monitoring record details"
              >
                <FiX size={19} />
              </button>
            </div>

            <div className="sm-drawer-body">
              <section className="sm-detail-section">
                <h3>Basic Information</h3>
                <div className="sm-detail-grid">
                  <div>
                    <span>Planting Report ID</span>
                    <strong>{formatDisplayId("RPT", selectedRecord.plantingReportNumber, selectedRecord.plantingReportId)}</strong>
                  </div>
                  <div>
                    <span>Planting Event</span>
                    <strong>{selectedRecord.eventName || "—"}</strong>
                  </div>
                  <div>
                    <span>Planting Site</span>
                    <strong>{selectedRecord.siteName || "—"}</strong>
                  </div>
                  <div>
                    <span>Authoritative Planting Date</span>
                    <strong>{formatDate(selectedRecord.authoritativePlantingDate)}</strong>
                  </div>
                  <div>
                    <span>Monitoring Method</span>
                    <strong>{lifecycleMethodLabel(selectedRecord)}</strong>
                  </div>
                  <div>
                    <span>Start Monitoring Date</span>
                    <strong>{selectedView ? `${selectedView.start ? formatDate(selectedView.start) : "—"}${selectedView.startNote ? ` (${selectedView.startNote})` : ""}` : formatDate(selectedRecord.startMonitoringDate)}</strong>
                  </div>
                  <div>
                    <span>Next Monitoring Date</span>
                    <strong>{selectedView ? selectedView.next ? formatDate(selectedView.next) : "Not Scheduled" : selectedRecord.nextMonitoringDate ? formatDate(selectedRecord.nextMonitoringDate) : monitoringScheduleLabel(selectedRecord)}</strong>
                  </div>
                  <div>
                    <span>Lifecycle Status</span>
                    <strong>{selectedView?.status || monitoringStatusLabel(selectedRecord.status) || "—"}</strong>
                  </div>
                  <div>
                    <span>Monitoring Entries</span>
                    <strong>{selectedRecord.history?.length || 0}</strong>
                  </div>
                  <div>
                    <span>Submitted By</span>
                    <strong>{selectedRecord.participant || "—"}</strong>
                  </div>
                  <div>
                    <span>Monitoring Ends</span>
                    <strong>{isAwaitingMonitoringSetup(selectedRecord) ? "Not Scheduled" : formatDate(selectedRecord.monitoringEndDate)}</strong>
                  </div>
                </div>
                {selectedView?.latest && <p className="sm-helper">Permanent sample — {selectedView.latest}</p>}
                {isStaff && cohortFeatureEnabled && !selectedRecord.archived && selectedView?.action && selectedRecord.plantingReportId && <button type="button" className="sm-primary-small" onClick={() => { const record = selectedRecord; closeDetails(); monitorLifecycle(record); }}>{selectedView.action}</button>}
                {monitoringSetupBlocker(selectedRecord) && <p className="sm-helper sm-setup-blocker" role="note">{monitoringSetupBlocker(selectedRecord)}</p>}
              </section>

              {selectedRecord.history?.length > 0 && (
                <section className="sm-detail-section">
                  <h3>Latest Approved Result</h3>
                  {selectedRecord.results?.approved ? (
                    <>
                      <div className="sm-detail-summary-grid">
                        <div><span>Healthy</span><strong>{selectedRecord.results.approved.healthy}</strong></div>
                        <div><span>Damaged</span><strong>{selectedRecord.results.approved.damaged}</strong></div>
                        <div><span>Dead</span><strong>{selectedRecord.results.approved.dead}</strong></div>
                        <div className="is-survival"><span>Survival Rate</span><strong>{selectedRecord.results.approved.fullCount ? formatRate(selectedRecord.results.approved.survivalRate) : "—"}</strong></div>
                      </div>
                      <p className="sm-site-sub">
                        {formatDate(selectedRecord.results.approved.date)} · {selectedRecord.results.approved.fullCount
                          ? `${selectedRecord.results.approved.total} trees counted`
                          : `Partial check of ${selectedRecord.results.approved.total} trees — not a final survival rate`}
                      </p>
                    </>
                  ) : (
                    <p className="sm-site-sub">No approved monitoring result yet.</p>
                  )}
                </section>
              )}

              {selectedRecord.results?.provisional && (
                <section className="sm-detail-section">
                  <h3>Latest Submission — {selectedRecord.results.provisional.status}</h3>
                  <div className="sm-detail-summary-grid">
                    <div><span>Healthy</span><strong>{selectedRecord.results.provisional.healthy}</strong></div>
                    <div><span>Damaged</span><strong>{selectedRecord.results.provisional.damaged}</strong></div>
                    <div><span>Dead</span><strong>{selectedRecord.results.provisional.dead}</strong></div>
                    <div className="is-survival"><span>Survival Rate</span><strong>{selectedRecord.results.provisional.fullCount ? formatRate(selectedRecord.results.provisional.survivalRate) : "—"}</strong></div>
                  </div>
                  <p className="sm-site-sub">
                    {formatDate(selectedRecord.results.provisional.date)} · Provisional: not included in official survival figures
                    {selectedRecord.results.provisional.fullCount ? "" : ` · partial check of ${selectedRecord.results.provisional.total} trees`}
                  </p>
                </section>
              )}

              {selectedRecord.history?.length > 0 && <section className="sm-detail-section">
                <h3>Monitoring Photo</h3>

                {selectedRecord.photoPreview || selectedRecord.hasEvidence ? (
                  selectedRecord.photoPreview ? (
                    <img
                      className="sm-detail-photo"
                      src={selectedRecord.photoPreview}
                      alt="Monitoring evidence preview"
                    />
                  ) : (
                    <ProtectedEvidenceImage
                      className="sm-detail-photo"
                      endpoint={selectedRecord.history.at(-1)?.workflowVersion >= 2
                        ? `/evidence/monitoring/${encodeURIComponent(selectedRecord.id)}/observations/${encodeURIComponent(selectedRecord.history.at(-1).id)}/revisions/${encodeURIComponent(selectedRecord.history.at(-1).currentEvidenceRevision || selectedRecord.history.at(-1).revisionNumber || 1)}`
                        : `/evidence/monitoring/${encodeURIComponent(selectedRecord.id)}/photos/${selectedRecord.history.length - 1}`}
                      alt="Monitoring evidence"
                    />
                  )
                ) : (
                  <div className="sm-photo-unavailable">
                    <FiImage size={22} />
                    <div>
                      <strong>Photo metadata recorded</strong>
                      <span>
                        {selectedRecord.photoName || "Monitoring photo"}
                        {selectedRecord.photoSize
                          ? ` • ${formatFileSize(selectedRecord.photoSize)}`
                          : ""}
                      </span>
                      <span>
                        The saved monitoring image will appear here when a photo
                        is available for this record.
                      </span>
                    </div>
                  </div>
                )}
              </section>}

              {selectedRecord.history?.length > 0 && <section className="sm-detail-section">
                <h3>Location Information</h3>
                <div className="sm-detail-grid">
                  <div>
                    <span>Latitude</span>
                    <strong>{selectedRecord.latitude ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Longitude</span>
                    <strong>{selectedRecord.longitude ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Accuracy</span>
                    <strong>
                      {selectedRecord.accuracy
                        ? `± ${selectedRecord.accuracy} m`
                        : "—"}
                    </strong>
                  </div>
                  <div>
                    <span>Captured</span>
                    <strong>
                      {formatDateTime(selectedRecord.locationCapturedAt)}
                    </strong>
                  </div>
                </div>
              </section>}

              <section className="sm-detail-section sm-detail-section-last">
                <h3>Monitoring History</h3>

                {selectedRecord.history?.length ? (
                  <div className="sm-history-entry-list">
                    {selectedRecord.history.map((entry, index) => (
                      <article
                        className="sm-history-entry"
                        id={entry.id ? `monitoring-observation-${encodeURIComponent(entry.id)}` : undefined}
                        key={entry.id || `${entry.monitoredDate}-${index}`}
                      >
                        <div className="sm-history-entry-header">
                          <strong>{entry.observationType === "early" ? "Early" : "Official"} Monitoring Entry {index + 1}</strong>
                          <span>{formatDateTime(entry.monitoredAt || entry.createdAt)}</span>
                        </div>
                        <div className="sm-detail-grid">
                          <div><span>Condition</span><strong>{entry.condition || "—"}</strong></div>
                          <div><span>Date Monitored</span><strong>{formatDate(entry.monitoredDate)}</strong></div>
                          <div><span>Healthy / Damaged / Dead</span><strong>{entry.healthyCount || 0} / {entry.damagedCount || 0} / {entry.deadCount || 0}</strong></div>
                          <div><span>Total Trees Checked</span><strong>{entry.totalMonitored ?? ((entry.healthyCount || 0) + (entry.damagedCount || 0) + (entry.deadCount || 0))}</strong></div>
                          <div><span>Survival Rate</span><strong>{entry.survivalRate ?? 0}%</strong></div>
                          <div><span>Mortality Rate</span><strong>{entry.mortalityRate ?? 0}%</strong></div>
                          <div><span>Coverage</span><strong>{entry.isFullCohortAssessment === true ? "Full cohort" : entry.isFullCohortAssessment === false ? "Partial observation" : "Legacy observation"}</strong></div>
                          <div><span>Workflow Status</span><strong>{entry.reviewStatus || "Legacy observation"}</strong></div>
                          <div><span>Observation ID</span><strong>{entry.id || "Legacy observation"}</strong></div>
                          <div><span>Revision</span><strong>{entry.revisionNumber || 1}</strong></div>
                          <div><span>Reporter ID</span><strong>{entry.monitoredBy || selectedRecord.participantId || "—"}</strong></div>
                          <div><span>Photo Coordinates</span><strong>{entry.latitude ?? "—"}, {entry.longitude ?? "—"}</strong></div>
                          <div><span>Site Verification</span><strong>{entry.automatedVerificationStatus || "—"}</strong></div>
                          <div><span>Remarks</span><strong>{entry.remarks || "—"}</strong></div>
                        </div>
                        {entry.hasEvidence && entry.id && (
                          <ProtectedEvidenceImage
                            className="sm-detail-photo"
                            endpoint={`/evidence/monitoring/${encodeURIComponent(selectedRecord.id)}/observations/${encodeURIComponent(entry.id)}/revisions/${encodeURIComponent(entry.currentEvidenceRevision || entry.revisionNumber || 1)}`}
                            alt={`Monitoring evidence ${index + 1}`}
                          />
                        )}
                        {entry.returnReason && <div className="sm-field-error">Returned for rechecking: {entry.returnReason}</div>}
                        {Array.isArray(entry.revisionHistory) && entry.revisionHistory.length > 1 && (
                          <div className="sm-helper">Revision history: {entry.revisionHistory.map((revision) => `Revision ${revision.revisionNumber}`).join(", ")}</div>
                        )}
                        {canStaffReviewObservation({ entry, role: userRole, userId: actorUid }) && (
                          <div className="sm-review-actions">
                            <button type="button" className="sm-primary-button" onClick={() => runObservationAction(entry, "review")} disabled={actionLoading}>Review</button>
                            <button type="button" className="sm-secondary-button" onClick={() => runObservationAction(entry, "return")} disabled={actionLoading}>Return for Rechecking</button>
                          </div>
                        )}
                        {isOwnPendingObservation({ entry, role: userRole, userId: actorUid }) && (
                          <p className="sm-helper" role="note">You reported this observation. Another MENRO Staff member must review it.</p>
                        )}
                        {isAdmin && entry.workflowVersion >= 2 && entry.reviewStatus === "Reviewed" && (
                          <div className="sm-review-actions">
                            <button type="button" className="sm-primary-button" onClick={() => runObservationAction(entry, "approve")} disabled={actionLoading}>Approve</button>
                            <button type="button" className="sm-secondary-button" onClick={() => runObservationAction(entry, "reject")} disabled={actionLoading}>Reject</button>
                          </div>
                        )}
                        {/* Only the original Staff reporter corrects a returned observation. Participants keep
                            read-only history (status and return reason above); they never get a resubmit action. */}
                        {canResubmitObservation({ entry, role: userRole, userId: actorUid }) && (
                          <div className="sm-review-actions">
                            <button type="button" className="sm-primary-button" onClick={() => openCorrection(selectedRecord, entry)}>Edit and Resubmit</button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="sm-helper">No monitoring entries have been submitted for this planting record.</p>
                )}

              </section>
            </div>
          </section>
        </div>
        </ModalDialog>
      )}
      {historicalAssessment && isStaff && <HistoricalFieldAssessmentForm lifecycle={historicalAssessment} onClose={() => setHistoricalAssessment(null)}
        onSaved={(saved) => {
          if (saved?.id) setRecords((rows) => rows.map((row) => row.id === saved.id ? normalizeMonitoringRecord(saved) : row));
          showSuccess("Field assessment submitted for MENRO Staff review.");
        }} />}
      <SecureCameraCapture
        open={cameraOpen}
        request={apiRequest}
        binding={cameraBinding}
        onVerified={handleVerifiedCameraCapture}
        onCancel={() => setCameraOpen(false)}
      />
    </div>
  );
}
