import { getNotificationPath } from "./notificationRoutes.js";

// Presentation helpers for the individual notification dialog. Nothing here creates, filters or changes notifications.

export const NOTIFICATION_TYPE_LABELS = {
  request_submitted: "Request submitted",
  request_submitted_staff: "New request",
  request_awaiting_admin_approval: "Awaiting approval",
  request_reviewed: "Request reviewed",
  request_returned: "Request returned",
  request_resubmitted_staff: "Request resubmitted",
  request_approved: "Request approved",
  request_approved_staff: "Request approved",
  request_rejected: "Request rejected",
  request_rejected_staff: "Request rejected",
  request_released: "Seedlings released",
  request_early_release_advisory: "Early release advisory",
  request_schedule_confirmation_required: "Schedule confirmation",
  request_schedule_confirmed: "Schedule confirmed",
  late_release_conflict: "Late release conflict",
  late_release_proposal_submitted: "Late release proposal",
  late_release_schedule_returned: "Late release returned",
  late_release_schedule_approved: "Late release approved",
  planting_report_submitted: "Planting report submitted",
  planting_report_submitted_staff: "New planting report",
  planting_report_returned: "Planting report returned",
  planting_report_rejected: "Planting report rejected",
  planting_report_forwarded: "Planting report forwarded",
  planting_report_accepted: "Planting report accepted",
  planting_report_approved: "Planting report approved",
  planting_evidence_flagged: "Evidence flagged",
  monitoring_submitted: "Monitoring submitted",
  monitoring_submitted_staff: "New monitoring record",
  monitoring_reviewed_admin: "Monitoring reviewed",
  monitoring_returned: "Monitoring returned",
  monitoring_resubmitted_staff: "Monitoring resubmitted",
  early_monitoring_scheduled: "Monitoring scheduled",
  official_monitoring_available: "Monitoring available",
  sample_monitoring_information: "Monitoring information",
  sample_monitoring_information_answer: "Monitoring answer",
  sample_monitoring_visit_submitted: "Monitoring visit submitted",
  inventory_low_stock: "Low stock",
  inventory_out_of_stock: "Out of stock",
  inventory_replenished: "Stock replenished",
  distribution_completed: "Distribution completed",
};

const FALLBACK = { icon: "bell", tone: "info" };

function toneFor(type) {
  if (/rejected|out_of_stock|flagged|conflict/.test(type)) return "danger";
  if (/returned|low_stock|advisory|confirmation_required|awaiting/.test(type)) return "warning";
  if (/approved|accepted|released|replenished|completed|confirmed/.test(type)) return "success";
  return "info";
}

function iconFor(type) {
  if (type.startsWith("inventory_")) return "package";
  if (type === "distribution_completed") return "truck";
  if (type.startsWith("sample_monitoring")) return "clipboard";
  if (type.startsWith("planting_")) return "sprout";
  if (type.startsWith("monitoring_") || type.endsWith("_monitoring_scheduled") || type === "official_monitoring_available") return "activity";
  if (type.startsWith("request_") || type.startsWith("late_release_")) return "file";
  return null;
}

export function getNotificationVisual(type) {
  if (typeof type !== "string" || !NOTIFICATION_TYPE_LABELS[type]) {
    const icon = typeof type === "string" && type ? iconFor(type) : null;
    return icon ? { icon, tone: toneFor(type) } : { ...FALLBACK };
  }
  return { icon: iconFor(type) || FALLBACK.icon, tone: toneFor(type) };
}

export function formatNotificationDate(value) {
  const seconds = value?.seconds ?? value?._seconds;
  return seconds != null ? new Date(seconds * 1000).toLocaleString("en-PH") : "—";
}

const RECORD_LABELS = {
  seedlingRequest: "Seedling Request",
  plantingReport: "Planting Report",
  monitoring: "Monitoring Record",
  sampleMonitoringInformation: "Monitoring Information",
  sampleMonitoringVisit: "Monitoring Visit",
  distribution: "Distribution",
  inventory: "Inventory",
  event: "Event",
};

export function getNotificationRelated(notification) {
  const items = [];
  const record = notification?.requestNumber || notification?.reportNumber || notification?.relatedRecordId;
  if (record) {
    items.push({ key: "record", label: RECORD_LABELS[notification.relatedRecordType] || "Related Record", value: String(record) });
  }
  const event = notification?.event;
  if (event && (event.name || event.id)) {
    const when = [event.date, event.location].filter(Boolean).join(" · ");
    items.push({ key: "event", label: "Event", value: [event.name || event.id, when].filter(Boolean).join(" — ") });
  }
  return items;
}

export function getNotificationDetailRows(notification) {
  const details = notification?.details || {};
  const rows = [];
  const add = (label, value) => { if (value !== undefined && value !== null && value !== "") rows.push({ label, value }); };
  add("Reason", notification?.reason);
  if (notification?.returnedAt) add("Returned", formatNotificationDate(notification.returnedAt));
  add("Reviewed By", details.reviewedByName);
  add("Requester", details.requesterName);
  if (details.approvedAt) add("Approved", formatNotificationDate(details.approvedAt));
  if (details.rejectedAt) add("Decision Date", formatNotificationDate(details.rejectedAt));
  if (details.releasedAt) add("Released", formatNotificationDate(details.releasedAt));
  if (details.availableQuantity !== undefined) add("Available Stock", `${details.availableQuantity} seedlings`);
  if (details.lowStockThreshold !== undefined) add("Low-stock Threshold", `${details.lowStockThreshold} seedlings`);
  return rows;
}

// Reuses getNotificationPath, which already returns null for roles that have no page for the record.
export function getNotificationAction(notification, role) {
  if (!notification) return null;
  const path = getNotificationPath(notification, role);
  if (!path) return null;
  const answer = notification.relatedRecordType === "sampleMonitoringInformation" && role === "participant";
  return { path, label: answer ? "Answer This" : "Open Related Record" };
}
