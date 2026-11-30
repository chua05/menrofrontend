import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  getNotificationVisual,
  formatNotificationDate,
  getNotificationRelated,
  getNotificationDetailRows,
  getNotificationAction,
  NOTIFICATION_TYPE_LABELS,
} from "../src/utils/notificationView.js";

const KNOWN_TYPES = [
  "request_submitted", "request_submitted_staff", "request_awaiting_admin_approval", "request_reviewed",
  "request_returned", "request_resubmitted_staff", "request_approved", "request_approved_staff",
  "request_rejected", "request_rejected_staff", "request_released", "request_early_release_advisory",
  "request_schedule_confirmation_required", "request_schedule_confirmed", "late_release_conflict",
  "late_release_proposal_submitted", "late_release_schedule_returned", "late_release_schedule_approved",
  "planting_report_submitted", "planting_report_submitted_staff", "planting_report_returned",
  "planting_report_rejected", "planting_report_forwarded", "planting_report_accepted",
  "planting_report_approved", "planting_evidence_flagged", "monitoring_submitted",
  "monitoring_submitted_staff", "monitoring_reviewed_admin", "monitoring_returned",
  "monitoring_resubmitted_staff", "early_monitoring_scheduled", "official_monitoring_available",
  "sample_monitoring_information", "sample_monitoring_information_answer",
  "sample_monitoring_visit_submitted", "inventory_low_stock", "inventory_out_of_stock",
  "inventory_replenished", "distribution_completed",
];

test("every notification type maps to an icon, tone and label", () => {
  for (const type of KNOWN_TYPES) {
    const visual = getNotificationVisual(type);
    assert.ok(visual.icon && visual.icon !== "bell", `${type} should have a specific icon`);
    assert.ok(["success", "warning", "danger", "info"].includes(visual.tone), type);
    assert.ok(NOTIFICATION_TYPE_LABELS[type], `${type} label`);
  }
});

test("unknown, missing and non-string types fall back to the bell", () => {
  for (const type of ["something_new", "", undefined, null, 7]) {
    assert.deepEqual(getNotificationVisual(type), { icon: "bell", tone: "info" });
  }
});

test("tones distinguish rejection, returns and approvals", () => {
  assert.equal(getNotificationVisual("request_rejected").tone, "danger");
  assert.equal(getNotificationVisual("request_returned").tone, "warning");
  assert.equal(getNotificationVisual("inventory_low_stock").tone, "warning");
  assert.equal(getNotificationVisual("request_approved").tone, "success");
});

test("date uses the existing en-PH convention and tolerates bad values", () => {
  const value = { seconds: 1767225600 };
  assert.equal(formatNotificationDate(value), new Date(1767225600 * 1000).toLocaleString("en-PH"));
  assert.equal(formatNotificationDate({ _seconds: 1767225600 }), formatNotificationDate(value));
  assert.equal(formatNotificationDate(undefined), "—");
  assert.equal(formatNotificationDate(null), "—");
});

test("related info appears only when present in the payload", () => {
  assert.deepEqual(getNotificationRelated({}), []);
  const related = getNotificationRelated({
    relatedRecordType: "seedlingRequest", requestNumber: "REQ-1", event: { name: "Planting Day", date: "2026-01-01", location: "Bulan" },
  });
  assert.deepEqual(related.map((item) => item.label), ["Seedling Request", "Event"]);
  assert.equal(related[0].value, "REQ-1");
  assert.match(related[1].value, /Planting Day/);
  const report = getNotificationRelated({ relatedRecordType: "plantingReport", relatedRecordId: "abc" });
  assert.deepEqual(report, [{ key: "record", label: "Planting Report", value: "abc" }]);
  assert.equal(getNotificationRelated({ relatedRecordType: "weird", relatedRecordId: "x" })[0].label, "Related Record");
});

test("detail rows keep the existing fields and skip absent ones", () => {
  assert.deepEqual(getNotificationDetailRows({}), []);
  const rows = getNotificationDetailRows({
    reason: "Blurry photo", returnedAt: { seconds: 1767225600 },
    details: { reviewedByName: "A", availableQuantity: 0, lowStockThreshold: 5 },
  });
  assert.deepEqual(rows.map((row) => row.label), ["Reason", "Returned", "Reviewed By", "Available Stock", "Low-stock Threshold"]);
  assert.equal(rows.find((row) => row.label === "Available Stock").value, "0 seedlings");
});

test("action is role-gated and keeps existing labels and destinations", () => {
  const request = { relatedRecordType: "seedlingRequest", relatedRecordId: "r1", type: "request_submitted_staff" };
  assert.deepEqual(getNotificationAction(request, "admin"), { path: "/admin/requests?request=r1", label: "Open Related Record" });
  assert.equal(getNotificationAction(request, "participant").path, "/participant/my-requests?request=r1");
  assert.equal(getNotificationAction({ relatedRecordType: "inventory" }, "participant"), null);
  assert.equal(getNotificationAction({ relatedRecordType: "distribution" }, "participant"), null);
  assert.equal(getNotificationAction(request, "visitor"), null);
  assert.equal(getNotificationAction(request, undefined), null);
  assert.equal(getNotificationAction({}, "admin"), null);
  assert.equal(getNotificationAction(null, "admin"), null);
  const info = { relatedRecordType: "sampleMonitoringInformation", relatedRecordId: "m1" };
  assert.equal(getNotificationAction(info, "participant").label, "Answer This");
  assert.equal(getNotificationAction(info, "staff").label, "Open Related Record");
});

test("every action destination exists as a route for the role that receives it", async () => {
  const app = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
  const sections = { admin: app.split('path="/admin"')[1].split('path="/staff"')[0],
    staff: app.split('path="/staff"')[1].split('path="/participant"')[0],
    participant: app.split('path="/participant"')[1] };
  const records = ["sampleMonitoringInformation", "seedlingRequest", "plantingReport", "monitoring", "distribution", "inventory", "event"];
  for (const role of Object.keys(sections)) for (const relatedRecordType of records) {
    const action = getNotificationAction({ relatedRecordType, relatedRecordId: "1" }, role);
    if (!action) continue;
    const page = action.path.split("?")[0].split("/")[2];
    assert.ok(sections[role].includes(`path="${page}"`), `${role} has no ${page} route for ${relatedRecordType}`);
  }
});

test("topbar renders the detail through the shared dialog component", async () => {
  const topbar = await readFile(new URL("../src/layouts/Topbar.jsx", import.meta.url), "utf8");
  assert.match(topbar, /NotificationDetailDialog/);
  assert.doesNotMatch(topbar, /notification-detail-drawer/);
  const dialog = await readFile(new URL("../src/components/NotificationDetailDialog.jsx", import.meta.url), "utf8");
  assert.match(dialog, /ModalDialog/);
  assert.match(dialog, /LoadingIndicator/);
  assert.match(dialog, /notification-detail-body/);
  assert.match(dialog, /notification-detail-actions/);
});

test("opening a notification still marks unread ones read before showing details", async () => {
  const topbar = await readFile(new URL("../src/layouts/Topbar.jsx", import.meta.url), "utf8");
  assert.match(topbar, /if \(!item\.isRead\)[\s\S]*\/read`[\s\S]*setSelectedNotification\(\{ \.\.\.item, isRead: true \}\)/);
});

test("dialog styles keep header/footer fixed and body scrolling, and adapt on mobile", async () => {
  const css = await readFile(new URL("../src/styles/dashboard-shell.css", import.meta.url), "utf8");
  assert.match(css, /\.notification-detail-body \{[^}]*overflow-y: auto/);
  assert.match(css, /\.notification-detail-body \{[^}]*min-height: 0/);
  assert.match(css, /@media \(max-width: 520px\)[\s\S]*notification-detail-drawer/);
});

test("dialog drops the always-Read chip because opening marks the item read", async () => {
  const dialog = await readFile(new URL("../src/components/NotificationDetailDialog.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(dialog, /notification-chip \$\{notification\.isRead/);
  assert.doesNotMatch(dialog, /"Unread"|> Read</);
});

test("every chip tone class the dialog can render is styled", async () => {
  const css = await readFile(new URL("../src/styles/dashboard-shell.css", import.meta.url), "utf8");
  const tones = new Set(KNOWN_TYPES.map((type) => getNotificationVisual(type).tone));
  tones.add(getNotificationVisual("unknown").tone);
  for (const tone of tones) {
    assert.match(css, new RegExp(String.raw`\.notification-chip\.tone-${tone} \{[^}]*background:[^}]*color:`), tone);
  }
});
