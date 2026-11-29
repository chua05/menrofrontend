import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "historical-monitoring");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const lifecycle = (overrides = {}) => ({
  id: "MON-abc123", monitoringNumber: "MON-2026-014", recordType: "monitoringLifecycle", sourceRecordType: "HISTORICAL",
  historicalRecordId: "HPR-2026-001", plantingReportId: "", siteId: "site-1", siteName: "Mangrove Park", barangay: "Zone 1",
  quantityPlanted: 50, authoritativePlantingDate: "2019-06-05", startMonitoringDate: today, nextMonitoringDate: null, monitoringEndDate: "2028-11-28",
  monitoringMethod: "HISTORICAL_FIELD_ASSESSMENT", status: "Available for Monitoring", monitoringStatus: "Not Yet Monitored",
  condition: "Not Yet Monitored", history: [], archived: false, ...overrides,
});

async function fixture(page, records = [lifecycle()]) {
  const posts = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== "http://127.0.0.1:5184") return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (req.method() === "POST" && url.pathname === "/api/monitoring") {
      const body = req.postDataBuffer().toString("latin1");
      posts.push({ body, key: req.headers()["idempotency-key"] });
      const saved = lifecycle({ history: [{ id: "OBS-1", workflowVersion: 2, observationType: "official", reviewStatus: "Pending Review", monitoredDate: today,
        totalMonitored: 50, healthyCount: 40, damagedCount: 6, deadCount: 4, condition: "Healthy" }], latestObservationStatus: "Pending Review" });
      return route.fulfill({ status: 201, json: { success: true, data: saved } });
    }
    let data = [];
    if (url.pathname === "/api/monitoring") data = records;
    else if (url.pathname.startsWith("/api/monitoring/")) data = records[0];
    else if (url.pathname === "/api/sites") data = [{ id: "site-1", siteName: "Mangrove Park", barangay: "Zone 1", latitude: 12.67, longitude: 123.87, status: "active" }];
    else if (url.pathname === "/api/notifications/unread-count") data = { unreadCount: 0 };
    else if (url.pathname === "/api/notifications") data = { notifications: [], unreadCount: 0, hasMore: false, nextCursor: null };
    else if (url.pathname === "/api/auth/profile") data = { uid: "test-user", fullName: "Fixture User" };
    return route.fulfill({ json: { success: true, data } });
  });
  return posts;
}
const row = page => page.locator('[data-lifecycle-row="MON-2026-014"]');

test("a registered historical lifecycle shows its record and Not Yet Monitored; Staff submit a field assessment", async ({ page }) => {
  const posts = await fixture(page);
  await page.goto("/staff/survival-monitoring?role=staff");
  await expect(row(page)).toContainText("HPR-2026-001");
  await expect(row(page)).toContainText("Historical planting record");
  await expect(row(page).locator("[data-historical-monitoring-status]")).toHaveText("Not Yet Monitored");
  await row(page).getByRole("button", { name: "Submit Field Assessment for MON-2026-014" }).click();
  const dialog = page.getByRole("dialog", { name: "Submit Field Assessment" });
  await expect(dialog).toContainText("HPR-2026-001");

  await dialog.getByRole("button", { name: "Submit for Staff Review" }).click();
  await expect(dialog.getByText("Enter 1 to 50 trees checked.")).toBeVisible();
  await expect(dialog.getByText("Add an original geotagged photo of the field assessment.")).toBeVisible();
  expect(posts).toHaveLength(0);

  await dialog.getByLabel("Total Trees Checked *").fill("50");
  await expect(dialog.getByText("Full count of the planting")).toBeVisible();
  await dialog.getByLabel("Healthy *").fill("40");
  await dialog.getByLabel("Damaged (Living) *").fill("6");
  await dialog.getByLabel("Dead *").fill("3");
  await dialog.getByLabel("Maturity Status *").selectOption("Mature");
  await dialog.locator("#hfa-photo").setInputFiles(path.join(FIXTURES, "no-gps.jpg"));
  await expect(dialog.getByText(/does not contain GPS coordinates/).first()).toBeVisible();
  await dialog.locator("#hfa-photo").setInputFiles(path.join(FIXTURES, "geotagged.jpg"));
  await expect(dialog.getByText("GPS location found")).toBeVisible();
  await dialog.getByRole("button", { name: "Submit for Staff Review" }).click();
  await expect(dialog.getByText("Healthy, Damaged (Living) and Dead must add up to Total Trees Checked.")).toBeVisible();
  await dialog.getByLabel("Dead *").fill("4");
  await dialog.getByRole("button", { name: "Submit for Staff Review" }).click();
  await expect(dialog).toBeHidden();
  expect(posts).toHaveLength(1);
  for (const field of ['name="historicalRecordId"\r\n\r\nHPR-2026-001', 'name="totalMonitored"\r\n\r\n50', 'name="deadCount"\r\n\r\n4', 'name="maturityStatus"\r\n\r\nMature', 'name="photo"; filename="geotagged.jpg"']) {
    expect(posts[0].body).toContain(field);
  }
  expect(posts[0].body).not.toContain('name="plantingReportId"');
  expect(posts[0].key).toMatch(/^[0-9a-f-]{36}$/);
  // Pending review: still Not Yet Monitored, and no second assessment can be started.
  await expect(row(page).locator("[data-historical-monitoring-status]")).toHaveText("Not Yet Monitored");
  await expect(row(page).getByRole("button", { name: /Submit Field Assessment/ })).toHaveCount(0);
});

test("Admin sees historical monitoring but cannot submit; regular aggregate and archive actions are not offered", async ({ page }) => {
  await fixture(page, [lifecycle({ monitoringStatus: "Monitored", condition: "Healthy" })]);
  await page.goto("/admin/survival-monitoring?role=admin");
  await expect(row(page).locator("[data-historical-monitoring-status]")).toHaveText("Monitored");
  await expect(row(page).getByRole("button", { name: /Submit Field Assessment/ })).toHaveCount(0);
  await row(page).getByTitle("More actions").click();
  await expect(row(page).getByRole("button", { name: "Archive Record" })).toHaveCount(0);
  await expect(row(page).getByRole("button", { name: "Record Aggregate Observation" })).toHaveCount(0);
});
