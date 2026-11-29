import { expect, test } from "@playwright/test";

const site = { id: "site-1", siteId: "SITE-2024-001", siteName: "Mangrove Park", barangay: "Zone 1 (Poblacion)", latitude: 12.67, longitude: 123.87, status: "active" };
async function fixture(page) {
  const posts = [], unexpected = [];
  let records = [];
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== "http://127.0.0.1:5184") return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const key = `${req.method()} ${url.pathname}`;
    let data;
    if (key === "POST /api/historical-planting-records") {
      const body = req.postDataJSON(); posts.push(body);
      const record = { ...body, id: "HPR-2026-001", historicalRecordId: "HPR-2026-001", recordStatus: "Recorded", recordType: "HISTORICAL",
        plantingSite: { id: site.id, siteId: site.siteId, siteName: site.siteName }, barangay: site.barangay, supportingDocuments: [], documentCount: 0 };
      records = [record];
      return route.fulfill({ status: 201, json: { success: true, data: record } });
    }
    if (key === "GET /api/historical-planting-records") data = { records, nextCursor: null };
    else if (key === "GET /api/historical-planting-records/options") data = { purposes: ["Reforestation / Mangrove / Riverbank / Slope", "Other"], speciesCatalog: [{ treeName: "Narra" }] };
    else if (url.pathname === "/api/sites") data = [site];
    else if (url.pathname === "/api/notifications/unread-count") data = { unreadCount: 0 };
    else if (url.pathname === "/api/notifications") data = { notifications: [], unreadCount: 0, hasMore: false, nextCursor: null };
    else if (url.pathname === "/api/auth/profile") data = { uid: "test-user", fullName: "Fixture User" };
    else if (["/api/planting-reports", "/api/events", "/api/distributions", "/api/monitoring", "/api/users", "/api/seedling-requests", "/api/inventory"].includes(url.pathname)) data = [];
    else { unexpected.push(key); data = []; }
    return route.fulfill({ json: { success: true, data } });
  });
  return { posts, unexpected };
}

test("Admin sees the Historical tab, fills the form and saves a Recorded record", async ({ page }) => {
  const api = await fixture(page);
  await page.goto("/admin/planting-reports?role=admin");
  await page.getByRole("tab", { name: "Historical Planting Records" }).click();
  await page.getByRole("button", { name: "Add Historical Record" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Historical Planting Record" });
  await dialog.getByRole("button", { name: "Save Historical Record" }).click();
  await expect(dialog.getByText("Planting event name is required.")).toBeVisible();
  await expect(dialog.getByText("Select the planting site.")).toBeVisible();
  expect(api.posts).toHaveLength(0);

  await dialog.getByLabel("Planting Event Name *").fill("2019 Coastal Mangrove Planting");
  await dialog.getByLabel("Original Planting Date *").fill("2019-06-05");
  await dialog.getByLabel("Planting Purpose *").selectOption("Reforestation / Mangrove / Riverbank / Slope");
  await dialog.getByLabel("Planting Site *").selectOption("site-1");
  await expect(dialog.getByLabel("Barangay")).toHaveValue("Zone 1 (Poblacion)");
  await expect(dialog.getByLabel("Coordinates")).toHaveValue("12.670000, 123.870000");
  await dialog.getByLabel("Tree Name *").fill("Narra");
  await dialog.getByLabel("Quantity Planted *").fill("30");
  await dialog.getByRole("button", { name: "Add Tree" }).click();
  await dialog.locator("#hpr-tree-1").fill("Bakawan");
  await dialog.locator("#hpr-qty-1").fill("20");
  await expect(dialog.locator(".hpr-total")).toContainText("50");
  await dialog.getByLabel("Source of Information *").fill("MENRO 2019 accomplishment report");
  await page.screenshot({ path: test.info().outputPath("admin-form.png"), fullPage: true });
  await dialog.getByRole("button", { name: "Save Historical Record" }).click();
  await expect(dialog).toBeHidden();
  expect(api.posts).toHaveLength(1);
  expect(api.posts[0]).toMatchObject({ siteId: "site-1", totalTreesPlanted: 50, treesPlanted: [{ treeName: "Narra", quantity: 30 }, { treeName: "Bakawan", quantity: 20 }] });
  expect(api.posts[0]).not.toHaveProperty("barangay");
  await expect(page.getByText("HPR-2026-001").first()).toBeVisible();
});

test("Staff can view the Historical tab but has no Add Historical Record button", async ({ page }) => {
  await fixture(page);
  await page.goto("/staff/planting-reports?role=staff");
  await page.getByRole("tab", { name: "Historical Planting Records" }).click();
  await expect(page.getByText("No historical planting records yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Historical Record" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Planting Reports", exact: true }).click();
  await expect(page.getByRole("button", { name: "Submit Planting Report" })).toBeVisible();
});

test("the form is usable at phone width", async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/planting-reports?role=admin&view=historical");
  await page.getByRole("button", { name: "Add Historical Record" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Historical Planting Record" });
  await expect(dialog.getByLabel("Planting Event Name *")).toBeVisible();
  const overflow = await page.evaluate(() => [...document.querySelectorAll(".hpr-dialog *")].some(el => el.getBoundingClientRect().right > window.innerWidth + 1));
  expect(overflow).toBe(false);
  await page.screenshot({ path: test.info().outputPath("admin-form-phone.png") });
});
