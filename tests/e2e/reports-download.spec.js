import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";

const categories = [
  ["seedling-distribution", "Seedling Distribution Report"],
  ["planting-activity", "Planting Activity Report"],
  ["tree-monitoring", "Tree Monitoring Report"],
  ["participant", "Participant Report"],
  ["monthly", "Monthly Report"],
  ["annual", "Annual Report"],
];
const pdfFixture = Buffer.from("%PDF-1.4\n% MENRO report download UI fixture\n%%EOF", "ascii");
const docxFixture = Buffer.from("PK\u0003\u0004MENRO-report-download-ui-fixture", "binary");

async function installReportApi(page) {
  const records = [], formatsRequested = [];
  let sequence = 0;
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== "http://127.0.0.1:5184") return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (request.method() === "GET" && url.pathname === "/api/reports") {
      return route.fulfill({ json: { success: true, data: records } });
    }
    if (request.method() === "POST" && url.pathname === "/api/reports") {
      const body = request.postDataJSON();
      const id = `generated-${++sequence}`;
      const report = { id, type: body.type, filters: body, reportNumber: `RPT-2026-${String(sequence).padStart(3, "0")}`,
        rowCount: 1, status: "Generated", generatedAt: "2026-09-17T10:00:00Z", generatedByName: "Authorized test user",
        downloadPath: `/api/reports/${id}/download` };
      records.unshift(report);
      return route.fulfill({ status: 201, json: { success: true, data: report } });
    }
    const match = url.pathname.match(/^\/api\/reports\/([^/]+)\/download$/);
    if (request.method() === "GET" && match) {
      const format = url.searchParams.get("format");
      formatsRequested.push({ id: match[1], format });
      if (!["pdf", "docx"].includes(format)) return route.fulfill({ status: 400, json: { message: "Invalid format" } });
      return route.fulfill({ status: 200,
        headers: { "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="RPT-2026-${String(sequence).padStart(3, "0")}.${format}"` },
        body: format === "pdf" ? pdfFixture : docxFixture });
    }
    return route.fulfill({ status: 500, json: { success: false, message: "Unexpected Reports API request" } });
  });
  return { records, formatsRequested };
}

async function expectTwoFiles(page, action) {
  const downloads = [];
  const onDownload = download => downloads.push(download);
  page.on("download", onDownload);
  await action();
  await expect.poll(() => downloads.length).toBe(2);
  page.off("download", onDownload);
  const [pdf, docx] = downloads;
  expect(pdf.suggestedFilename()).toMatch(/^RPT-2026-\d+\.pdf$/);
  expect(docx.suggestedFilename()).toMatch(/^RPT-2026-\d+\.docx$/);
  expect(pdf.suggestedFilename().replace(/\.pdf$/, "")).toBe(docx.suggestedFilename().replace(/\.docx$/, ""));
}

for (const role of ["admin", "staff"]) {
  for (const [type, title] of categories) {
    test(`${role} generates and downloads both formats for ${title}`, async ({ page }) => {
      const fixture = await installReportApi(page);
      await page.goto(`/${role}/reports?role=${role}`);
      await expect(page.getByRole("heading", { name: "Reports", exact: true })).toBeVisible();
      await page.getByRole("button", { name: new RegExp(`^${title}`) }).click();
      await page.getByLabel("Date From").fill("2026-09-01");
      await page.getByLabel("Date To").fill("2026-09-30");
      await expectTwoFiles(page, () => page.getByRole("button", { name: "Generate Report" }).click());
      await expect(page.locator(".reports-table tbody tr")).toHaveCount(1);
      const reportRow = page.locator(".reports-table tbody tr");
      await expect(reportRow.getByRole("button", { name: "Download PDF/DOCX" })).toHaveCount(1);
      await expectTwoFiles(page, () => reportRow.getByRole("button", { name: "Download PDF/DOCX" }).click());
      expect(fixture.records).toHaveLength(1);
      expect(fixture.records[0].type).toBe(type);
      expect(fixture.formatsRequested.filter(item => item.id === fixture.records[0].id).map(item => item.format))
        .toEqual(["pdf", "docx", "pdf", "docx"]);
    });
  }
}
