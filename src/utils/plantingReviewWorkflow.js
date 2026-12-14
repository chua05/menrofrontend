// Planting report review workflow shared by the report list, View Report and
// decision modals. Mirrors backend src/utils/plantingReviewWorkflow.util.js.
//
//   Participant: Pending Review -> Reviewed (Staff forwards) -> Completed | Rejected (Admin)
//                Pending Review -> Returned for Correction (Staff) -> corrected resubmission
//   Staff:       Pending Admin Approval -> Completed | Rejected | Returned for Correction (Admin)

export const WORKFLOW_STATUS = Object.freeze({
  PENDING_REVIEW: "Pending Review",
  REVIEWED: "Reviewed",
  PENDING_ADMIN_APPROVAL: "Pending Admin Approval",
  RETURNED: "Returned for Correction",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
});

const KNOWN = new Set(Object.values(WORKFLOW_STATUS));
export const MAX_DECISION_REASON_LENGTH = 1000;

// Records saved before the workflow field existed derive their stage from the
// quantity ledger, exactly as the backend does; nothing is rewritten.
export function submissionWorkflowStatus(submission = {}) {
  if (KNOWN.has(submission.workflowStatus)) return submission.workflowStatus;
  const official = submission.officialStaffReport === true;
  const review = String(submission.staffReviewStatus || "").trim();
  if (["Accepted", "Approved", "Not Required"].includes(review)) return WORKFLOW_STATUS.COMPLETED;
  if (review === "Rejected") return official ? WORKFLOW_STATUS.RETURNED : WORKFLOW_STATUS.REJECTED;
  return official ? WORKFLOW_STATUS.PENDING_ADMIN_APPROVAL : WORKFLOW_STATUS.PENDING_REVIEW;
}

// Status colors: Pending Review and Returned (amber), Reviewed and Pending
// Admin Approval (blue), Completed (green), Rejected (red).
export const WORKFLOW_STATUS_CLASS = Object.freeze({
  [WORKFLOW_STATUS.PENDING_REVIEW]: "pr-status-pending",
  [WORKFLOW_STATUS.REVIEWED]: "pr-status-reviewed",
  [WORKFLOW_STATUS.PENDING_ADMIN_APPROVAL]: "pr-status-reviewed",
  [WORKFLOW_STATUS.RETURNED]: "pr-status-returned",
  [WORKFLOW_STATUS.COMPLETED]: "pr-status-approved",
  [WORKFLOW_STATUS.REJECTED]: "pr-status-rejected",
});

// Role-specific presentation of a stored review stage. Stored statuses are never rewritten:
//   Participant: every in-progress or verified stage reads "Submitted" (Returned/Rejected stay visible
//                because the submitter must act on them).
//   Staff:       Pending Review -> Awaiting Review (a Participant report waiting for the Staff review),
//                Reviewed -> Reviewed, own Pending Admin Approval -> Submitted, Completed -> Verified.
//   Admin:       Pending Review -> Submitted, Reviewed -> Reviewed, Pending Admin Approval -> Staff Submitted,
//                Completed -> Verified.
// "Completed" is the stored Admin-approved stage; "Verified" is only its Staff/Admin label.
export function roleWorkflowLabel(stage, role) {
  const S = WORKFLOW_STATUS;
  if (role === "participant") return [S.PENDING_REVIEW, S.REVIEWED, S.PENDING_ADMIN_APPROVAL, S.COMPLETED].includes(stage) ? "Submitted" : stage;
  if (role !== "staff" && role !== "admin") return stage;
  if (stage === S.PENDING_REVIEW) return role === "staff" ? "Awaiting Review" : "Submitted";
  if (stage === S.PENDING_ADMIN_APPROVAL) return role === "admin" ? "Staff Submitted" : "Submitted";
  if (stage === S.COMPLETED) return "Verified";
  return stage;
}

export const DECISIONS = Object.freeze({
  forward: {
    endpoint: "forward",
    title: "Review Planting Report?",
    subtitle: "Confirm that you reviewed the submitted details, photos and GPS verification. The report is then marked Reviewed and sent to the MENRO Admin, who makes the final verification.",
    confirm: "Confirm Review",
    busy: "Reviewing...",
    reasonLabel: "Review Comments",
    reasonRequired: false,
    placeholder: "Optional comments for the MENRO Admin",
    tone: "primary",
    success: "Planting report reviewed. It is now waiting for MENRO Admin verification.",
  },
  return: {
    endpoint: "return",
    title: "Return for Correction",
    subtitle: "The submitter will be notified and can correct and resubmit this report.",
    confirm: "Return for Correction",
    busy: "Returning...",
    reasonLabel: "Reason for Return",
    reasonRequired: true,
    placeholder: "Explain what the submitter must correct",
    missing: "Enter the reason for returning this planting report.",
    tone: "warning",
    success: "Planting report returned for correction.",
  },
  approve: {
    endpoint: "approve",
    title: "Verify Planting Report?",
    subtitle: "Verification confirms the planted quantity and makes this report eligible for survival monitoring preparation. Sampling plans, baselines and monitoring visits still require their own approval.",
    confirm: "Verify Report",
    busy: "Verifying...",
    reasonLabel: "Verification Remarks",
    reasonRequired: false,
    placeholder: "Optional remarks",
    tone: "primary",
    success: "Planting report verified. Planted quantities are confirmed.",
  },
  reject: {
    endpoint: "reject",
    title: "Reject Planting Report",
    subtitle: "Rejection is final. The submitter will be notified and this submission cannot be corrected.",
    confirm: "Reject Report",
    busy: "Rejecting...",
    reasonLabel: "Reason for Rejection",
    reasonRequired: true,
    placeholder: "Explain why this planting report is rejected",
    missing: "Enter the reason for rejecting this planting report.",
    tone: "danger",
    success: "Planting report rejected.",
  },
});

// Which decisions the signed-in role may take on one submission. The backend
// enforces the same rules; this only decides which buttons are shown.
export function availableDecisions(submission, role) {
  if (!submission) return [];
  const status = submissionWorkflowStatus(submission);
  const official = submission.officialStaffReport === true;
  if (role === "staff" && !official && status === WORKFLOW_STATUS.PENDING_REVIEW) return ["forward", "return"];
  if (role === "admin" && !official && status === WORKFLOW_STATUS.REVIEWED) return ["approve", "reject"];
  if (role === "admin" && official && status === WORKFLOW_STATUS.PENDING_ADMIN_APPROVAL) return ["approve", "reject", "return"];
  return [];
}

// The decision rows shown in the View Planting Report footer: one per actionable
// submission (a final report's types are decided on their first row) plus a legacy
// standalone report. Rows without an allowed decision are omitted.
export function viewFooterDecisions({ submissions = [], standaloneReview = null, role, isGroupLead = () => true }) {
  const rows = submissions.filter((submission) => isGroupLead(submission))
    .map((submission) => ({ target: submission, actions: availableDecisions(submission, role),
      label: `Decision for submission ${submission.id}`, name: submission.id }))
    .filter((row) => row.actions.length > 0);
  const standaloneActions = standaloneReview ? availableDecisions(standaloneReview, role) : [];
  if (standaloneActions.length) rows.push({ target: standaloneReview, actions: standaloneActions, label: "Decision for this planting report", name: "" });
  return rows;
}

// The automated GPS/evidence check stores verificationStatus "Verified". That is not an
// Admin verification, so it is never shown as "Verified" (stored values are unchanged).
export function automatedCheckLabel(status) {
  const value = String(status || "").trim();
  if (!value) return "Needs Review";
  return value.toLowerCase() === "verified" ? "GPS Check Passed" : value;
}

export function decisionReasonError(decision, value) {
  const config = DECISIONS[decision];
  const reason = String(value || "").trim();
  if (config?.reasonRequired && !reason) return config.missing;
  if (reason.length > MAX_DECISION_REASON_LENGTH) return `Use at most ${MAX_DECISION_REASON_LENGTH} characters.`;
  return "";
}

export function waitingMessage(submission, role) {
  if (role === "participant") return ""; // Participants see "Submitted" only; internal review stages stay internal.
  const status = submissionWorkflowStatus(submission);
  if (status === WORKFLOW_STATUS.PENDING_REVIEW) return role === "admin" ? "Awaiting MENRO Staff review before Admin verification." : "Awaiting MENRO Staff review.";
  if (status === WORKFLOW_STATUS.REVIEWED || status === WORKFLOW_STATUS.PENDING_ADMIN_APPROVAL) return "Awaiting MENRO Admin verification.";
  return "";
}

// Evidence state shown on the map and photo cards: evidence from a rejected
// or returned submission is "rejected"; otherwise it is verified only when
// every saved GPS, site and timestamp check passed.
export function evidenceState(photo = {}, submission = {}) {
  const status = submissionWorkflowStatus(submission);
  // Verified evidence carried forward to a corrected revision is still current evidence.
  const carried = status === WORKFLOW_STATUS.RETURNED && Boolean(submission.evidenceCarriedForwardTo);
  if (!carried && (status === WORKFLOW_STATUS.REJECTED || status === WORKFLOW_STATUS.RETURNED) || submission.verificationStatus === "Invalid") return "rejected";
  const checks = [photo.gpsValid, photo.siteGpsValid, photo.timestampValid];
  if (checks.every((value) => value === true)) return "verified";
  if (photo.automatedStatus === "Passed Automated Check" && !checks.includes(false)) return "verified";
  return "unverified";
}

export const EVIDENCE_STATE_LABEL = Object.freeze({
  verified: "Verified Evidence",
  unverified: "Unverified Evidence",
  rejected: "Rejected / Returned Evidence",
});

const finite = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export function photoCoordinates(photo = {}) {
  const latitude = finite(photo.latitude ?? photo.metadata?.latitude);
  const longitude = finite(photo.longitude ?? photo.metadata?.longitude);
  if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude, accuracy: finite(photo.locationAccuracyMeters ?? photo.gpsAccuracyMeters ?? photo.accuracy) };
}

// One marker per saved photo GPS point; photos without coordinates are listed
// separately by the caller instead of being placed at a guessed location.
export function buildEvidenceMarkers(submissions = []) {
  const markers = [];
  submissions.forEach((submission) => {
    (submission.indexedPhotos || submission.photos || []).forEach((photo, index) => {
      const coordinates = photoCoordinates(photo);
      if (!coordinates) return;
      markers.push({
        ...coordinates,
        id: `${submission.id}-${photo.reportPhotoIndex ?? index}`,
        label: `Photo ${(photo.reportPhotoIndex ?? index) + 1}`,
        submissionId: submission.id,
        state: evidenceState(photo, submission),
        capturedAt: photo.photoCapturedAt || photo.metadata?.capturedAt || null,
      });
    });
  });
  return markers;
}

// Verification log entries arrive oldest first; keep that order and only the
// fields the history timeline shows.
export function historyEntries(logs = []) {
  return (Array.isArray(logs) ? logs : []).map((log, index) => ({
    id: log.id || `log-${index}`,
    action: log.action || "Status Updated",
    from: log.previousStatus || "",
    to: log.newStatus || "",
    by: log.performedByName || log.performedBy || "",
    role: log.performedByRole || "",
    remarks: log.remarks || "",
    submissionId: log.submissionId || "",
    createdAt: log.createdAt || null,
    tone: String(log.action || "").toLowerCase().includes("reject") ? "rejected" : String(log.action || "").toLowerCase().includes("return") ? "returned" : "default",
  }));
}

// One final Planting Report (v4) is stored as one row per seedling type that
// share `finalReportGroupId` and are decided together. Decisions and the
// correction action are offered once, on the group's first row.
export function finalReportGroupRows(submission, submissions = []) {
  if (!submission?.finalReportGroupId) return [submission].filter(Boolean);
  return submissions
    .filter((row) => row.finalReportGroupId === submission.finalReportGroupId)
    .sort((a, b) => Number(a.finalReportGroupIndex || 0) - Number(b.finalReportGroupIndex || 0) || String(a.id).localeCompare(String(b.id)));
}

export function isFinalReportGroupLead(submission, submissions = []) {
  if (!submission?.finalReportGroupId) return true;
  return finalReportGroupRows(submission, submissions)[0]?.id === submission.id;
}

// --------------------------------------------------------------------------
// Field-specific Admin Return for Correction (Staff-submitted final reports).
// Mirrors the backend rules; the backend remains the authority.
// --------------------------------------------------------------------------
export const MAX_CORRECTION_COMMENT_LENGTH = 1000;
export const EVIDENCE_FIELD_PATHS = Object.freeze(["confirmationBasis", "evidence.photos", "evidence.attendance"]);
const BASIS_LABEL = { "menro-field-report": "MENRO Field Report", "release-based": "Individual Release-Based Confirmation" };

// The submitted fields Admin may return, built from the report's own rows.
export function staffCorrectableFields(groupRows = []) {
  const fields = [];
  for (const row of groupRows) {
    const species = row.species || "Seedling";
    fields.push({ path: `items.${row.inventoryId}.leftoverQuantity`, label: `${species} — Final Leftovers`, value: String(Number(row.leftoverQuantity || 0)) });
    if (Number(row.leftoverQuantity || 0) > 0) fields.push({ path: `items.${row.inventoryId}.leftoverReason`, label: `${species} — Leftover Reason`, value: row.leftoverReason || "" });
  }
  const lead = groupRows[0] || {};
  fields.push({ path: "confirmationBasis", label: "Confirmation Basis", value: BASIS_LABEL[lead.confirmationBasis] || lead.confirmationBasis || "—", evidence: true });
  fields.push({ path: "remarks", label: "Remarks", value: lead.remarks || "—" });
  if (lead.confirmationBasis === "menro-field-report" && lead.hasVerifiedPlantingEvidence) fields.push({ path: "evidence.photos", label: "Planting Evidence Photos", value: "Verified evidence on file", evidence: true });
  if (lead.attendanceAvailable || lead.attendanceCarriedFromSubmissionId) fields.push({ path: "evidence.attendance", label: "Attendance Documentation", value: "Attendance on file", evidence: true });
  return fields;
}

// selections: { [path]: comment }. At least one field, each with a comment.
export function correctionSelectionErrors(selections = {}) {
  const errors = {};
  const entries = Object.entries(selections);
  if (!entries.length) errors.fields = "Select at least one field that needs correction.";
  for (const [path, comment] of entries) {
    const text = String(comment || "").trim();
    if (!text) errors[`fieldComment-${path}`] = "Enter what needs to be corrected.";
    else if (text.length > MAX_CORRECTION_COMMENT_LENGTH) errors[`fieldComment-${path}`] = `Use at most ${MAX_CORRECTION_COMMENT_LENGTH} characters.`;
  }
  return errors;
}

// Fields the Staff submitter may edit: the returned ones, plus the reason of a returned leftover.
export function editableCorrectionPaths(correctionRequest) {
  const selected = (correctionRequest?.fields || []).map((field) => field.path);
  const editable = new Set(selected);
  for (const path of selected) {
    const match = /^items\.([A-Za-z0-9_-]{1,128})\.leftoverQuantity$/.exec(path);
    if (match) editable.add(`items.${match[1]}.leftoverReason`);
  }
  return editable;
}

export function evidenceCarriedForward(correctionRequest, lead = {}) {
  const selected = (correctionRequest?.fields || []).map((field) => field.path);
  return Boolean(correctionRequest) && !selected.some((path) => EVIDENCE_FIELD_PATHS.includes(path)) && lead.hasVerifiedPlantingEvidence === true;
}
