import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";

const site = { id: "site-1", siteId: "SITE-2024-001", siteName: "Mangrove Park", barangay: "Zone 1 (Poblacion)", latitude: 12.67, longitude: 123.87, status: "active" };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const existing = () => ({
  id: "HPR-2026-001", historicalRecordId: "HPR-2026-001", recordType: "HISTORICAL", recordStatus: "Recorded", version: 1,
  plantingEventName: "2018 Riverbank Planting", originalPlantingDate: "2018-03-01", plantingPurpose: "Reforestation / Mangrove / Riverbank / Slope",
  plantingSite: { id: site.id, siteId: site.siteId, siteName: site.siteName }, barangay: site.barangay, coordinates: { latitude: 12.67, longitude: 123.87 },
  treesPlanted: [{ treeName: "Narra", quantity: 40 }], totalTreesPlanted: 40, sourceOfInformation: "MENRO logbook", existingReferences: [], remarks: "",
  recordedBy: { name: "MENRO Admin" }, recordedAt: "2026-11-20T02:00:00.000Z", changeHistory: [],
  supportingDocuments: [{ documentId: "6c1a7a2e-3f0b-4b7e-9d3f-2b4a5c6d7e8f", originalName: "planting-1999.png", contentType: "image/png", sizeBytes: PNG.length, uploadedAt: "2026-11-20T02:01:00.000Z" }],
});

async function fixture(page, { records = [existing()], optionsFail = 0, sitesFail = 0 } = {}) {
  const calls = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== "http://127.0.0.1:5184") return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const key = `${req.method()} ${url.pathname}`;
    calls.push({ key, body: req.method() === "GET" || req.method() === "PUT" ? null : req.postDataJSON() });
    const ok = (data, status = 200) => route.fulfill({ status, json: { success: true, data } });
    if (key === "POST /api/historical-planting-records") {
      const body = req.postDataJSON();
      const sameDay = records.filter(row => row.recordStatus === "Recorded" && row.plantingSite.id === body.siteId && row.originalPlantingDate === body.originalPlantingDate);
      if (sameDay.length && !body.confirmPossibleDuplicate) {
        return route.fulfill({ status: 409, json: { success: false, code: "HISTORICAL_RECORD_POSSIBLE_DUPLICATE", message: "Another historical record exists for this planting site and date. Confirm that this is a separate planting before saving.",
          duplicates: sameDay.map(row => ({ id: row.id, historicalRecordId: row.historicalRecordId, plantingEventName: row.plantingEventName, originalPlantingDate: row.originalPlantingDate, totalTreesPlanted: row.totalTreesPlanted })) } });
      }
      const id = `HPR-2026-00${records.length + 1}`;
      const record = { ...existing(), ...body, id, historicalRecordId: id, supportingDocuments: [], recordedAt: "2026-11-29T01:00:00.000Z" };
      records.push(record);
      return ok(record, 201);
    }
    const match = /^\/api\/historical-planting-records\/([^/]+)(?:\/(archive|restore|documents))?(?:\/([^/]+))?$/.exec(url.pathname);
    if (match && match[1] !== "options") {
      const record = records.find(row => row.id === match[1]);
      if (req.method() === "GET" && match[2] === "documents") return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
      if (req.method() === "PATCH" && !match[2]) {
        const body = req.postDataJSON();
        Object.assign(record, body, { version: record.version + 1, changeHistory: [...record.changeHistory, { action: "Edited", reason: body.editReason, changedFields: ["treesPlanted", "totalTreesPlanted"], by: { name: "MENRO Admin" }, at: "2026-11-29T02:00:00.000Z" }] });
        return ok(record);
      }
      if (req.method() === "PATCH") {
        Object.assign(record, { recordStatus: match[2] === "archive" ? "Archived" : "Recorded", version: record.version + 1, archiveReason: req.postDataJSON().reason });
        return ok(record);
      }
    }
    if (key === "GET /api/historical-planting-records/options" && optionsFail > 0) {
      optionsFail -= 1;
      return route.fulfill({ status: 500, json: { success: false, message: "Options unavailable" } });
    }
    if (url.pathname === "/api/sites" && sitesFail > 0) {
      sitesFail -= 1;
      return route.fulfill({ status: 500, json: { success: false, message: "Planting sites could not be loaded. Please retry." } });
    }
    let data;
    if (key === "GET /api/historical-planting-records") data = { records, nextCursor: null };
    else if (key === "GET /api/historical-planting-records/options") data = { purposes: ["Reforestation / Mangrove / Riverbank / Slope", "Other"], speciesCatalog: [{ treeName: "Bakawan" }, { treeName: "Narra" }] };
    else if (url.pathname === "/api/sites") data = [site];
    else if (url.pathname === "/api/notifications/unread-count") data = { unreadCount: 0 };
    else if (url.pathname === "/api/notifications") data = { notifications: [], unreadCount: 0, hasMore: false, nextCursor: null };
    else if (url.pathname === "/api/auth/profile") data = { uid: "test-user", fullName: "Fixture User" };
    else data = [];
    return ok(data);
  });
  return { calls, records };
}

async function fillRequired(dialog, { name = "2019 Coastal Mangrove Planting", date = "2019-06-05" } = {}) {
  await dialog.getByLabel("Planting Event Name *").fill(name);
  await dialog.getByLabel("Original Planting Date *").fill(date);
  await dialog.getByLabel("Planting Purpose *").selectOption("Reforestation / Mangrove / Riverbank / Slope");
  await dialog.getByLabel("Planting Site *").selectOption("site-1");
  await dialog.getByLabel("Tree Name *").selectOption("Narra");
  await dialog.getByLabel("Quantity Planted *").fill("30");
  await dialog.getByLabel("Source of Information *").fill("MENRO 2019 accomplishment report");
  // Task 7: an Add states explicitly whether the planting was monitored before.
  await dialog.getByRole("radio", { name: "No recorded monitoring data" }).check();
}

test("Admin form validates, derives site location, totals trees and saves a Recorded record", async ({ page }) => {
  const api = await fixture(page, { records: [] });
  await page.goto("/admin/planting-reports?role=admin");
  await page.getByRole("tab", { name: "Historical Planting Records" }).click();
  await page.getByRole("button", { name: "Add Historical Record" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Historical Planting Record" });
  await dialog.getByRole("button", { name: "Save Historical Record" }).click();
  await expect(dialog.getByText("Planting event name is required.")).toBeVisible();
  await expect(dialog.getByText("Select the planting site.")).toBeVisible();
  await fillRequired(dialog);
  await expect(dialog.getByLabel("Barangay")).toHaveValue("Zone 1 (Poblacion)");
  await expect(dialog.getByLabel("Coordinates")).toHaveValue("12.670000, 123.870000");
  await dialog.getByRole("button", { name: "Add Tree" }).click();
  await dialog.locator("#hpr-tree-1").selectOption("Bakawan");
  await dialog.locator("#hpr-qty-1").fill("20");
  await expect(dialog.locator(".hpr-total")).toContainText("50");
  await page.screenshot({ path: test.info().outputPath("admin-form.png"), fullPage: true });
  await dialog.getByRole("button", { name: "Save Historical Record" }).click();
  await expect(dialog).toBeHidden();
  const posted = api.calls.filter(call => call.key === "POST /api/historical-planting-records");
  expect(posted).toHaveLength(1);
  expect(posted[0].body).toMatchObject({ siteId: "site-1", totalTreesPlanted: 50, treesPlanted: [{ treeName: "Narra", quantity: 30 }, { treeName: "Bakawan", quantity: 20 }] });
  expect(posted[0].body).not.toHaveProperty("barangay");
  const row = page.getByRole("row", { name: /HPR-2026-001/ });
  await expect(row).toContainText("Recorded");
  await expect(row).toContainText("Jun 5, 2019");
  await expect(row).toContainText("50");
});

test("table shows every required column; search and filters narrow it", async ({ page }) => {
  await fixture(page, { records: [existing(), { ...existing(), id: "HPR-2026-002", historicalRecordId: "HPR-2026-002", plantingEventName: "Old School Greening", originalPlantingDate: "2015-07-01",
    barangay: "Zone 2", treesPlanted: [{ treeName: "Mahogany", quantity: 12 }], totalTreesPlanted: 12, supportingDocuments: [] }] });
  await page.goto("/staff/planting-reports?role=staff&view=historical");
  for (const column of ["Historical Record ID", "Planting Event Name", "Original Planting Date", "Planting Site", "Trees Planted", "Total Trees Planted", "Recorded By", "Recorded At", "Status", "Available Evidence", "Actions"]) {
    await expect(page.getByRole("columnheader", { name: column, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("row", { name: /HPR-2026-001/ })).toContainText("1 photo");
  await page.getByLabel("Search historical records").fill("mahogany");
  await expect(page.getByRole("row", { name: /HPR-2026-002/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /HPR-2026-001/ })).toHaveCount(0);
  await page.getByLabel("Search historical records").fill("");
  await page.getByLabel("Filter by planting year").selectOption("2018");
  await expect(page.getByRole("row", { name: /HPR-2026-001/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /HPR-2026-002/ })).toHaveCount(0);
  await page.getByLabel("Filter by planting year").selectOption("All");
  await page.getByLabel("Filter by barangay").selectOption("Zone 2");
  await expect(page.getByRole("row", { name: /HPR-2026-002/ })).toBeVisible();
});

test("Staff view records and evidence but cannot create, edit or archive", async ({ page }) => {
  await fixture(page);
  await page.goto("/staff/planting-reports?role=staff");
  await page.getByRole("tab", { name: "Historical Planting Records" }).click();
  await expect(page.getByRole("button", { name: "Add Historical Record" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit HPR-2026-001" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Archive HPR-2026-001" })).toHaveCount(0);
  await page.getByRole("button", { name: "View HPR-2026-001" }).click();
  const dialog = page.getByRole("dialog", { name: "Historical Record HPR-2026-001" });
  await expect(dialog.getByText("MENRO logbook")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Choose Files" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "View planting-1999.png" }).click();
  await expect(dialog.getByRole("img", { name: "Historical evidence: planting-1999.png" })).toBeVisible();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download planting-1999.png" }).click();
  expect((await download).suggestedFilename()).toBe("planting-1999.png");
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("tab", { name: "Planting Reports", exact: true }).click();
  await expect(page.getByRole("button", { name: "Submit Planting Report" })).toBeVisible();
});

test("a possible duplicate is shown and saved only after the Admin confirms", async ({ page }) => {
  const api = await fixture(page);
  await page.goto("/admin/planting-reports?role=admin&view=historical");
  await page.getByRole("button", { name: "Add Historical Record" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Historical Planting Record" });
  await fillRequired(dialog, { name: "Second Riverbank Batch", date: "2018-03-01" });
  await dialog.getByRole("button", { name: "Save Historical Record" }).click();
  const note = dialog.getByRole("note", { name: "Matching historical records" });
  await expect(note).toContainText("HPR-2026-001");
  await expect(note).toContainText("2018 Riverbank Planting");
  await dialog.getByRole("button", { name: "Save as Separate Planting" }).click();
  await expect(dialog).toBeHidden();
  const posted = api.calls.filter(call => call.key === "POST /api/historical-planting-records");
  expect(posted.map(call => call.body.confirmPossibleDuplicate)).toEqual([undefined, true]);
  expect(posted[0].body.clientSubmissionId).toBe(posted[1].body.clientSubmissionId);
  await expect(page.getByRole("row", { name: /HPR-2026-002/ })).toBeVisible();
});

test("Admin edits with a reason, then archives and restores a record", async ({ page }) => {
  const api = await fixture(page);
  await page.goto("/admin/planting-reports?role=admin&view=historical");
  await page.getByRole("button", { name: "Edit HPR-2026-001" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Historical Record HPR-2026-001" });
  await expect(dialog.getByLabel("Planting Event Name *")).toHaveValue("2018 Riverbank Planting");
  await dialog.getByLabel("Quantity Planted *").fill("45");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(dialog.getByText("Enter the reason for this change.")).toBeVisible();
  await dialog.getByLabel("Reason for Change *").fill("Count corrected from logbook");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(dialog).toBeHidden();
  const patched = api.calls.find(call => call.key === "PATCH /api/historical-planting-records/HPR-2026-001");
  expect(patched.body).toMatchObject({ editReason: "Count corrected from logbook", expectedVersion: 1, totalTreesPlanted: 45 });
  expect(patched.body).not.toHaveProperty("clientSubmissionId");

  await page.getByRole("button", { name: "Archive HPR-2026-001" }).click();
  const archive = page.getByRole("dialog", { name: "Archive Historical Record" });
  await archive.getByRole("button", { name: "Archive Record" }).click();
  await expect(archive.getByText("Enter the reason for this change.")).toBeVisible();
  await archive.getByLabel("Reason *").fill("Encoded in error");
  await archive.getByRole("button", { name: "Archive Record" }).click();
  await expect(archive).toBeHidden();
  await expect(page.getByRole("row", { name: /HPR-2026-001/ })).toHaveCount(0);
  await page.getByLabel("Filter by status").selectOption("Archived");
  await page.getByRole("button", { name: "Restore HPR-2026-001" }).click();
  const restore = page.getByRole("dialog", { name: "Restore Historical Record" });
  await restore.getByLabel("Reason *").fill("Archived by mistake");
  await restore.getByRole("button", { name: "Restore Record" }).click();
  await expect(page.getByRole("row", { name: /HPR-2026-001/ })).toHaveCount(0);
  await page.getByLabel("Filter by status").selectOption("Recorded");
  await expect(page.getByRole("row", { name: /HPR-2026-001/ })).toContainText("Recorded");
});

test("the table and form are usable at phone width", async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/planting-reports?role=admin&view=historical");
  await expect(page.getByRole("row", { name: /HPR-2026-001/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("table-phone.png") });
  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(pageOverflow).toBe(false);
  await page.getByRole("button", { name: "Add Historical Record" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Historical Planting Record" });
  await expect(dialog.getByLabel("Planting Event Name *")).toBeVisible();
  const overflow = await page.evaluate(() => [...document.querySelectorAll(".hpr-dialog *")].some(el => el.getBoundingClientRect().right > window.innerWidth + 1));
  expect(overflow).toBe(false);
});

test("editing a record whose stored tree name differs only by case shows the inventory option selected", async ({ page }) => {
  const record = existing();
  record.treesPlanted = [{ treeName: "narra", quantity: 40 }];
  await fixture(page, { records: [record] });
  await page.goto("/admin/planting-reports?role=admin&view=historical");
  await page.getByRole("button", { name: "Edit HPR-2026-001" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Historical Record HPR-2026-001" });
  await expect(dialog.getByLabel("Tree Name *")).toHaveValue("Narra");
});

test("an options failure shows the species load error with Retry, and sites still load", async ({ page }) => {
  const api = await fixture(page, { records: [], optionsFail: 1 });
  await page.goto("/admin/planting-reports?role=admin&view=historical");
  await page.getByRole("button", { name: "Add Historical Record" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Historical Planting Record" });
  await expect(dialog.getByText("Seedling inventory species could not be loaded.")).toBeVisible();
  await expect(dialog.getByText("Planting sites could not be loaded")).toHaveCount(0);
  await expect(dialog.getByLabel("Planting Site *").locator("option[value=site-1]")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(dialog.getByText("Seedling inventory species could not be loaded.")).toHaveCount(0);
  await dialog.getByLabel("Tree Name *").selectOption("Narra");
  expect(api.calls.filter(call => call.key === "GET /api/historical-planting-records/options")).toHaveLength(2);
});

test("a sites failure still loads species and keeps the sites error", async ({ page }) => {
  await fixture(page, { records: [], sitesFail: 99 });
  await page.goto("/admin/planting-reports?role=admin&view=historical");
  await page.getByRole("button", { name: "Add Historical Record" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Historical Planting Record" });
  await expect(dialog.getByText("Historical planting records are temporarily unavailable.")).toBeVisible();
  await expect(dialog.getByText("Seedling inventory species could not be loaded.")).toHaveCount(0);
  await dialog.getByLabel("Tree Name *").selectOption("Narra");
});
