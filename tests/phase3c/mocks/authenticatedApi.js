export const API_BASE_URL = "http://127.0.0.1:5184/api";

export class MenroApiError extends Error {}

export async function verifyMenroSession() {
  return { uid: "staff-fixture", role: "Staff" };
}

export function resetMenroSessionRequest() {}

export function beginAccountRequest() {
  return { assertActive() {}, signal: undefined };
}

export async function getAuthToken() {
  return "phase3c-test-token";
}

const baseVisit = {
  cohortId: "cohort-fixture",
  siteId: "site-fixture",
  visitDate: "2026-11-03",
  version: 4,
  samplingPlanVersion: 1,
  baselineVersion: 1,
  actions: { view: true, saveDraft: true, submit: true, review: false },
};
const draftVisit = { ...baseVisit, id: "VPMV-STAFF-001", status: "DRAFT", progress: { completed: 1, total: 2, rechecking: 1 } };
const returnedVisit = { ...baseVisit, id: "VPMV-STAFF-002", status: "RETURNED", progress: { completed: 2, total: 2, rechecking: 0 } };
const detail = {
  ...draftVisit,
  sampleAssessments: [
    { sampleId: "TREE-001", condition: "Healthy", remarks: "Stable growth.", assessmentRevision: 0, evidenceHistory: [], previousAssessmentReference: { condition: "Healthy" } },
    { sampleId: "TREE-002", condition: "Needs Rechecking", remarks: "Tag needs verification.", assessmentRevision: 0, evidenceHistory: [], recheckQueued: true },
  ],
};
const returnedDetail = {
  ...detail,
  id: "VPMV-RETURNED-001",
  status: "RETURNED",
  version: 7,
  sampleAssessments: detail.sampleAssessments.map((assessment) => ({
    ...assessment,
    assessmentRevision: assessment.sampleId === "TREE-001" ? 1 : 0,
    evidenceHistory: assessment.sampleId === "TREE-001"
      ? [{ revision: 0, privateEvidence: "server-only-reference" }]
      : [],
  })),
};
const approvedDetail = { ...detail, id: "VPMV-APPROVED-001", status: "APPROVED", version: 9 };
const pendingReviewDetail = {
  ...detail,
  id: "VPMV-PENDING-REVIEW-001",
  status: "PENDING_ADMIN_APPROVAL",
  version: 11,
  sampleAssessments: detail.sampleAssessments.map((assessment, index) => ({
    ...assessment,
    heightCentimeters: index === 0 ? 120 : 98,
    diameterCentimeters: index === 0 ? 6 : 5,
    investigationOutcome: index === 1 ? "Not Located After Rechecking" : null,
    searchFindings: index === 1 ? "Searched assigned sample area." : null,
    evidenceHistory: index === 0 ? [{ revision: 0, privateEvidence: "server-only-reference" }] : [],
  })),
  history: [{ version: 10, status: "DRAFT" }, { version: 11, status: "PENDING_ADMIN_APPROVAL" }],
};

const fixture = () => new URLSearchParams(window.location.search).get("fixture") || "default";
const response = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const failure = (status, message) => response(status, { success: false, message });

// Admin Monitoring Records rows: one of each status, with the Admin-only display labels the backend adds.
function adminRecordsResponse(paused, { labelsIncomplete = false, nextCursor = null } = {}) {
  const decision = (window.__PHASE3C_REVIEWS__ || []).filter((entry) => entry.visitId === pendingReviewDetail.id).at(-1);
  const labels = labelsIncomplete ? { reportNumber: null, siteName: null, barangay: null, submittedByName: null }
    : { reportNumber: "RPT-2026-101", siteName: "Bical Reforestation Site", barangay: "Bical", submittedByName: "Ana Staff" };
  const pendingStatus = decision ? (decision.payload.approve ? "APPROVED" : "RETURNED") : "PENDING_ADMIN_APPROVAL";
  return response(200, { success: true, data: { writesPaused: paused, nextCursor, ...(labelsIncomplete ? { labelsIncomplete: true } : {}), visits: [
    { ...draftVisit, id: "VPMV-ADMIN-DRAFT-001", actions: { view: true, saveDraft: false, submit: false, review: false } },
    { ...baseVisit, ...labels, id: pendingReviewDetail.id, status: pendingStatus, version: pendingReviewDetail.version, dateMonitored: "2026-11-02",
      progress: { completed: 2, total: 2, rechecking: 1 }, actions: { view: true, saveDraft: false, submit: false, review: !paused && pendingStatus === "PENDING_ADMIN_APPROVAL" } },
    { ...baseVisit, ...labels, id: approvedDetail.id, status: "APPROVED", dateMonitored: "2026-10-01", submittedByName: "Ben Staff",
      progress: { completed: 2, total: 2, rechecking: 0 }, actions: { view: true, saveDraft: false, submit: false, review: false } },
  ] } });
}

function listResponse(url, activeFixture) {
  if (["admin-records", "admin-records-paused", "admin-records-review-timeout", "admin-records-detail-error"].includes(activeFixture)) return adminRecordsResponse(activeFixture === "admin-records-paused");
  if (activeFixture === "admin-records-labels-incomplete") return adminRecordsResponse(false, { labelsIncomplete: true });
  if (activeFixture === "admin-records-many-pages") {
    // Six full pages of Staff drafts (beyond the old 4-page cap) before the submitted visits on page 7.
    const page = Number(String(url.searchParams.get("cursor") || "PAGE-0").replace("PAGE-", ""));
    if (page >= 6) return adminRecordsResponse(false);
    return response(200, { success: true, data: { writesPaused: false, nextCursor: `PAGE-${page + 1}`, visits: Array.from({ length: 50 }, (_, row) => ({
      ...draftVisit, id: `VPMV-DRAFT-P${page}-${row}`, actions: { view: true, saveDraft: false, submit: false, review: false } })) } });
  }
  if (activeFixture === "two-visits") return response(200, { success: true, data: { visits: [
    { ...returnedDetail, progress: { completed: 2, total: 2, rechecking: 0 } },
    { ...approvedDetail, progress: { completed: 2, total: 2, rechecking: 0 } },
  ], nextCursor: null } });
  if (activeFixture === "empty") return response(200, { success: true, data: { visits: [], nextCursor: null } });
  // Same shape as the backend gate: 409 with a code and no message.
  if (activeFixture === "server-disabled") return response(409, { success: false, code: "COHORT_WORKFLOW_DISABLED" });
  // Production Admin list before the composite index is deployed: older backend (raw 400) and sanitized backend (503).
  if (activeFixture === "index-missing-raw") return response(400, { success: false, code: 9, message: "9 FAILED_PRECONDITION: The query requires an index. You can create it here: https://console.firebase.google.com/v1/r/project/fixture/firestore/indexes?create_composite=CmBwcm9qZWN0cy9maXh0dXJlL2RhdGFiYXNlcy8oZGVmYXVsdCkvY29sbGVjdGlvbkdyb3Vwcy9zYW1wbGVNb25pdG9yaW5nVmlzaXRzL2luZGV4ZXMvXxABGg0KCXZpc2l0RGF0ZRACGgwKCF9fbmFtZV9fEAE" });
  if (activeFixture === "index-missing") return response(503, { success: false, code: "MONITORING_QUERY_INDEX_MISSING", message: "Monitoring visits are temporarily unavailable because a required database index is not ready. Contact the MENRO system administrator." });
  if (activeFixture === "discovery-401") return failure(401, "Credentials required.");
  if (activeFixture === "discovery-403") return failure(403, "Forbidden.");
  if (activeFixture === "discovery-500") return failure(500, "Discovery unavailable.");
  if (activeFixture === "detail-404") return response(200, { success: true, data: { visits: [{ ...draftVisit, id: "VPMV-DETAIL-ERROR" }], nextCursor: null } });
  if (activeFixture === "detail-500") return response(200, { success: true, data: { visits: [{ ...draftVisit, id: "VPMV-DETAIL-SERVER-ERROR" }], nextCursor: null } });
  if (activeFixture === "detail-401") return response(200, { success: true, data: { visits: [{ ...draftVisit, id: "VPMV-DETAIL-UNAUTHORIZED" }], nextCursor: null } });
  if (activeFixture === "detail-403") return response(200, { success: true, data: { visits: [{ ...draftVisit, id: "VPMV-DETAIL-FORBIDDEN" }], nextCursor: null } });
  if (activeFixture === "returned") return response(200, { success: true, data: { visits: [{ ...returnedVisit, id: returnedDetail.id }], nextCursor: null } });
  if (activeFixture === "approved") return response(200, { success: true, data: { visits: [{ ...draftVisit, id: approvedDetail.id, status: "APPROVED", actions: { view: true, saveDraft: false, submit: false, review: false } }], nextCursor: null } });
  if (["review-pending", "review-stale", "review-failure", "review-forbidden"].includes(activeFixture)) {
    return response(200, { success: true, data: { visits: [{ ...draftVisit, id: pendingReviewDetail.id, status: "PENDING_ADMIN_APPROVAL", version: pendingReviewDetail.version, actions: { view: true, saveDraft: false, submit: false, review: true } }], nextCursor: null } });
  }
  const status = url.searchParams.get("status");
  const cursor = url.searchParams.get("cursor");
  if (status === "RETURNED") return response(200, { success: true, data: { visits: [returnedVisit], nextCursor: null } });
  if (cursor === "VPMV-STAFF-001") return response(200, { success: true, data: { visits: [returnedVisit], nextCursor: null } });
  return response(200, { success: true, data: { visits: [draftVisit], nextCursor: "VPMV-STAFF-001" } });
}

function detailResponse(visitId, activeFixture) {
  if (activeFixture === "two-visits") {
    const source = visitId === returnedDetail.id ? returnedDetail : approvedDetail;
    return response(200, { success: true, data: { ...source, sampleAssessments: source.sampleAssessments.map((row, index) => ({
      ...row, evidenceHistory: index === 0 ? [{ revision: 0 }] : [],
    })) } });
  }
  if (activeFixture === "detail-404") return failure(404, "private://fixture-object");
  if (activeFixture === "detail-500") return failure(500, "Detail unavailable.");
  if (activeFixture === "detail-401") return failure(401, "Sign in is required.");
  if (activeFixture === "detail-403") return failure(403, "Access is forbidden.");
  const uploaded = window.__PHASE3C_EVIDENCE__ || {};
  const withEvidence = (source) => ({
    ...source,
    sampleAssessments: source.sampleAssessments.map((assessment) => ({
      ...assessment,
      evidenceHistory: [
        ...(assessment.evidenceHistory || []),
        ...(uploaded[`${source.id}:${assessment.sampleId}`] || []),
      ],
    })),
  });
  if (visitId === draftVisit.id) return response(200, { success: true, data: withEvidence(detail) });
  if (visitId === returnedDetail.id) return response(200, { success: true, data: withEvidence(returnedDetail) });
  if (visitId === approvedDetail.id) return response(200, { success: true, data: withEvidence(approvedDetail) });
  if (visitId === pendingReviewDetail.id) return response(200, { success: true, data: withEvidence(pendingReviewDetail) });
  if (visitId === returnedVisit.id) return response(200, { success: true, data: { ...returnedVisit, sampleAssessments: [] } });
  return failure(404, "Monitoring visit not found.");
}

function saveResponse(visitId, options, activeFixture) {
  if (activeFixture === "stale-save") return failure(409, "This monitoring visit is no longer editable.");
  const payload = JSON.parse(options.body || "{}");
  window.__PHASE3C_MUTATIONS__ = [...(window.__PHASE3C_MUTATIONS__ || []), { path: String(visitId), payload }];
  if (!Array.isArray(payload.assessments) || (payload.submit && payload.assessments.some((assessment) => !assessment.condition))) {
    return failure(409, "Every approved sample requires an assessment before submission.");
  }
  const source = visitId === returnedDetail.id ? returnedDetail : detail;
  const sampleAssessments = payload.assessments.map((assessment) => {
    const prior = source.sampleAssessments.find((item) => item.sampleId === assessment.sampleId) || {};
    const corrected = source.status === "RETURNED" && assessment.sampleId === "TREE-001";
    return {
      ...assessment,
      assessmentRevision: Number(prior.assessmentRevision || 0) + (corrected ? 1 : 0),
      evidenceHistory: prior.evidenceHistory || [],
    };
  });
  return response(200, { success: true, data: {
    ...source,
    status: payload.submit ? "PENDING_ADMIN_APPROVAL" : "DRAFT",
    version: Number(source.version) + 1,
    sampleAssessments,
    visitRemarks: payload.visitRemarks || "",
    dateMonitored: payload.dateMonitored,
  } });
}

function captureResponse(binding) {
  window.__PHASE3C_CAPTURE_BINDINGS__ = [...(window.__PHASE3C_CAPTURE_BINDINGS__ || []), binding];
  return response(201, { success: true, data: {
    captureSessionId: "capture-session-fixture",
    nonce: "fixture-nonce",
    expiresAt: "2026-11-03T00:05:00.000Z",
  } });
}

function uploadEvidenceResponse(url, options, activeFixture) {
  if (activeFixture === "stale-upload") return failure(409, "Assessment evidence changed while uploading.");
  const match = url.pathname.match(/^\/verified-sample-monitoring\/visits\/([^/]+)\/samples\/([^/]+)\/evidence$/);
  const visitId = decodeURIComponent(match[1]);
  const sampleId = decodeURIComponent(match[2]);
  const manifest = JSON.parse(options.body.get("evidenceManifest"));
  const revision = Number(options.body.get("assessmentRevision"));
  const expectedVisitVersion = Number(options.body.get("expectedVisitVersion"));
  window.__PHASE3C_UPLOADS__ = [...(window.__PHASE3C_UPLOADS__ || []), {
    visitId, sampleId, revision, expectedVisitVersion, manifest, idempotencyKey: options.headers?.["Idempotency-Key"],
  }];
  const key = `${visitId}:${sampleId}`;
  const current = window.__PHASE3C_EVIDENCE__ || {};
  window.__PHASE3C_EVIDENCE__ = {
    ...current,
    [key]: [...(current[key] || []), { revision, privateEvidence: "server-only-reference", captureSessionId: manifest[0].captureSessionId }],
  };
  return response(200, { success: true, data: { visitId, sampleId } });
}

function reviewResponse(visitId, options, activeFixture) {
  if (activeFixture === "review-stale") return failure(409, "Monitoring visit is not ready for review.");
  if (activeFixture === "review-failure") return failure(500, "Review service is unavailable.");
  if (activeFixture === "review-forbidden") return failure(403, "Forbidden");
  if (visitId !== pendingReviewDetail.id) return failure(404, "Monitoring visit not found.");
  const payload = JSON.parse(options.body || "{}");
  window.__PHASE3C_REVIEWS__ = [...(window.__PHASE3C_REVIEWS__ || []), { visitId, payload }];
  // Saved by MENRO, but the response never arrives: the form must reconcile with "Check saved outcome".
  if (activeFixture === "admin-records-review-timeout") return new Promise(() => {});
  const status = payload.approve ? "APPROVED" : "RETURNED";
  return response(200, { success: true, data: {
    ...pendingReviewDetail,
    status,
    reviewReasons: String(payload.reasons || ""),
    history: [...pendingReviewDetail.history, { version: pendingReviewDetail.version, status }],
  } });
}

export async function authenticatedFetch(path, options = {}) {
  // Read-only cohort list used by Survival Monitoring tracking rows (GET only).
  if (String(path) === "/verified-planting-cohorts" && (!options.method || options.method === "GET")) {
    window.__PHASE3C_COHORT_CALLS__ = (window.__PHASE3C_COHORT_CALLS__ || 0) + 1;
    if (fixture() === "tracking-cohort-error" && !window.__PHASE3C_COHORTS_RECOVERED__) return failure(500, "Cohorts unavailable.");
    return response(200, { success: true, data: window.__PHASE3C_COHORTS__ || [] });
  }
  if (!String(path).startsWith("/verified-sample-monitoring/") && !String(path).startsWith("/evidence-capture-sessions") && !String(path).startsWith("/evidence/")) throw new Error(`Unregistered test API: ${path}`);
  window.__PHASE3C_REQUESTS__ = [...(window.__PHASE3C_REQUESTS__ || []), String(path)];
  const activeFixture = fixture();
  if (activeFixture === "network-error") throw new TypeError("Monitoring network unavailable.");
  if (activeFixture === "loading") await (window.__PHASE3C_DISCOVERY_GATE__ || new Promise((resolve) => window.setTimeout(resolve, 150)));
  const url = new URL(path, API_BASE_URL);
  if (url.pathname === "/evidence-capture-sessions" && options.method === "POST") {
    return captureResponse(JSON.parse(options.body || "{}"));
  }
  if (/^\/evidence-capture-sessions\/[^/]+\/verify$/.test(url.pathname) && options.method === "POST") {
    return response(200, { success: true, data: {
      verificationId: "verification-fixture",
      imageSha256: "fixture-sha256",
      location: { latitude: 12.5, longitude: 123.5, accuracy: 5 },
    } });
  }
  if (/^\/evidence\/sample-monitoring\/visits\/[^/]+\/samples\/[^/]+\/evidence\/\d+$/.test(url.pathname)) {
    if (activeFixture === "evidence-403") return failure(403, "Forbidden");
    return new Response("fixture-private-photo", { status: 200, headers: { "Content-Type": "image/jpeg" } });
  }
  if (/^\/verified-sample-monitoring\/visits\/[^/]+\/samples\/[^/]+\/evidence$/.test(url.pathname) && options.method === "PUT") {
    return uploadEvidenceResponse(url, options, activeFixture);
  }
  if (/^\/verified-sample-monitoring\/visits\/[^/]+\/review$/.test(url.pathname) && options.method === "POST") {
    return reviewResponse(decodeURIComponent(url.pathname.split("/")[3]), options, activeFixture);
  }
  // Verified reports without a cohort: a test supplies the page; otherwise the mock is a backend without this list.
  if (url.pathname === "/verified-sample-monitoring/verified-reports") {
    window.__PHASE3C_REPORT_LIST_CALLS__ = (window.__PHASE3C_REPORT_LIST_CALLS__ || 0) + 1;
    return window.__PHASE3C_VERIFIED_REPORTS__ ? response(200, { success: true, data: window.__PHASE3C_VERIFIED_REPORTS__ }) : failure(404, "Route not found");
  }
  const reportStart = url.pathname.match(/^\/verified-sample-monitoring\/verified-reports\/([^/]+)\/first-visit$/);
  if (reportStart && options.method === "POST") {
    window.__PHASE3C_CREATED__ = [...(window.__PHASE3C_CREATED__ || []), { reportId: decodeURIComponent(reportStart[1]), payload: JSON.parse(options.body || "{}") }];
    if (window.__PHASE3C_START_FAILURE__) return failure(409, window.__PHASE3C_START_FAILURE__);
    return response(201, { success: true, data: { ...detail, id: "VPMV-CREATED-001", cohortId: "VPC-started", visitNumber: 1 } });
  }
  if (url.pathname === "/verified-sample-monitoring/readiness") {
    window.__PHASE3C_READINESS_CALLS__ = (window.__PHASE3C_READINESS_CALLS__ || 0) + 1;
    // Tests may answer readiness per page/call: (cursor, callNumber) => ({ data } | { status, code, message }).
    if (window.__PHASE3C_READINESS_HANDLER__) {
      const answer = await window.__PHASE3C_READINESS_HANDLER__(url.searchParams.get("cursor") || "", window.__PHASE3C_READINESS_CALLS__);
      return answer.data ? response(200, { success: true, data: answer.data }) : response(answer.status || 500, { success: false, code: answer.code, message: answer.message });
    }
    if (activeFixture === "empty-readiness-error") return failure(500, "Readiness unavailable.");
    if (activeFixture === "empty-no-cohorts") return response(200, { success: true, data: { cohorts: [], truncated: false, visitCreationAvailable: false, schedulingPolicyStatus: "PENDING_MENRO_APPROVAL" } });
    return response(200, { success: true, data: { truncated: false, visitCreationAvailable: false, schedulingPolicyStatus: "PENDING_MENRO_APPROVAL", cohorts: [
      { cohortId: "cohort-ready", reportNumber: "PR-READY", siteName: "Bical ready site", canCreateVisit: false,
        reasons: [{ code: "OPEN_VISIT_EXISTS", visitStatus: "PENDING_ADMIN_APPROVAL", ownedByYou: false }, { code: "VISIT_SCHEDULING_POLICY_PENDING" }] },
      { cohortId: "cohort-pending", reportNumber: null, siteName: null, canCreateVisit: false,
        reasons: [{ code: "SAMPLING_POLICY_PENDING", pending: ["MINIMUM_SAMPLE_POLICY_PENDING"] }, { code: "SAMPLING_PLAN_NOT_APPROVED", planStatus: "DRAFT" }, { code: "VISIT_SCHEDULING_POLICY_PENDING" }] },
    ] } });
  }
  const createMatch = url.pathname.match(/^\/verified-sample-monitoring\/cohorts\/([^/]+)\/visits$/);
  if (createMatch && options.method === "POST") {
    const cohortId = decodeURIComponent(createMatch[1]);
    window.__PHASE3C_CREATED__ = [...(window.__PHASE3C_CREATED__ || []), { cohortId, payload: JSON.parse(options.body || "{}") }];
    return response(201, { success: true, data: { ...detail, id: "VPMV-CREATED-001", cohortId, visitNumber: 1 } });
  }
  if (url.pathname === "/verified-sample-monitoring/visits/VPMV-CREATED-001" && window.__PHASE3C_CREATED__?.length) {
    return response(200, { success: true, data: { ...detail, id: "VPMV-CREATED-001", cohortId: window.__PHASE3C_CREATED__[0].cohortId, visitNumber: 1 } });
  }
  if (url.pathname === "/verified-sample-monitoring/visits") return listResponse(url, ["empty-readiness-error", "empty-no-cohorts"].includes(activeFixture) ? "empty" : activeFixture);
  const detailMatch = url.pathname.match(/^\/verified-sample-monitoring\/visits\/([^/]+)$/);
  if (detailMatch) {
    const visitId = decodeURIComponent(detailMatch[1]);
    if (options.method === "PUT") return saveResponse(visitId, options, activeFixture);
    if (activeFixture === "admin-records-paused" && visitId === pendingReviewDetail.id) return response(200, { success: true, data: { ...pendingReviewDetail, writesPaused: true } });
    if (activeFixture === "admin-records-detail-error" && visitId === pendingReviewDetail.id) return failure(500, "Detail unavailable.");
    if (activeFixture === "admin-records-review-timeout" && visitId === pendingReviewDetail.id) {
      const decision = (window.__PHASE3C_REVIEWS__ || []).filter((entry) => entry.visitId === visitId).at(-1);
      if (decision) return response(200, { success: true, data: { ...pendingReviewDetail, status: decision.payload.approve ? "APPROVED" : "RETURNED", reviewReasons: String(decision.payload.reasons || "") } });
    }
    return detailResponse(visitId, activeFixture);
  }
  throw new Error(`Unregistered test API: ${path}`);
}

export async function publicApiFetch(path) {
  throw new Error(`Unregistered test API: ${path}`);
}

export async function authenticatedJson(path, options = {}) {
  const response = await authenticatedFetch(path, options);
  return { response, body: await response.json().catch(() => null) };
}
