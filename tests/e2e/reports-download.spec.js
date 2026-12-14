import { errors, expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";
import { fileURLToPath } from "node:url";

const categories = [
  ["seedling-distribution", "Seedling Distribution Report"],
  ["planting-activity", "Planting Activity Report"],
  ["tree-monitoring", "Tree Monitoring Report"],
  ["participant", "Participant Report"],
  ["monthly", "Monthly Report"],
  ["annual", "Annual Report"],
];
const pdfFixture = Buffer.from("%PDF-1.4\n% MENRO report download UI fixture\n%%EOF", "ascii");
const reportsOrigin = "http://127.0.0.1:5184";
const apiModuleUrl = "/@fs/" + fileURLToPath(new URL("../../src/services/authenticatedApi.js", import.meta.url)).replaceAll("\\", "/");
const docxFixture = Buffer.from("PK\u0003\u0004MENRO-report-download-ui-fixture", "binary");

async function installReportApi(page, reportDownloadPath = id => `/api/reports/${id}/download`) {
  const records = [], formatsRequested = [], externalRequests = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== reportsOrigin) externalRequests.push(url.href);
  });
  let sequence = 0;
  await page.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== reportsOrigin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (request.method() === "GET" && url.pathname === "/api/reports") {
      expect(request.headers().authorization).toBe("Bearer phase3c-test-token");
      return route.fulfill({ json: { success: true, data: records } });
    }
    if (request.method() === "POST" && url.pathname === "/api/reports") {
      expect(request.headers().authorization).toBe("Bearer phase3c-test-token");
      expect(request.headers()["content-type"]).toBe("application/json");
      const body = request.postDataJSON();
      const id = `generated-${++sequence}`;
      const report = { id, type: body.type, filters: body, reportNumber: `RPT-2026-${String(sequence).padStart(3, "0")}`,
        rowCount: 1, status: "Generated", generatedAt: "2026-09-17T10:00:00Z", generatedByName: "Authorized test user",
        downloadPath: reportDownloadPath(id) };
      records.unshift(report);
      return route.fulfill({ status: 201, json: { success: true, data: report } });
    }
    const match = url.pathname.match(/^\/api\/reports\/([^/]+)\/download$/);
    if (request.method() === "GET" && match) {
      const authorization = request.headers().authorization;
      if (authorization !== "Bearer switched-test-token") expect(authorization).toBe("Bearer phase3c-test-token");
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
  return { records, formatsRequested, externalRequests };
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
      expect(fixture.records[0].filters).toEqual({ type, dateFrom: "2026-09-01", dateTo: "2026-09-30" });
      expect(fixture.formatsRequested.filter(item => item.id === fixture.records[0].id).map(item => item.format))
        .toEqual(["pdf", "docx", "pdf", "docx"]);
      expect(fixture.externalRequests).toEqual([]);
    });
  }
}
test("same-origin absolute report download URL prepares both files", async ({ page }) => {
  const fixture = await installReportApi(page, id => `${reportsOrigin}/api/reports/${id}/download?source=history`);
  await page.goto("/admin/reports?role=admin");
  await page.getByRole("button", { name: /^Seedling Distribution Report/ }).click();
  await expectTwoFiles(page, () => page.getByRole("button", { name: "Generate Report" }).click());
  expect(fixture.formatsRequested.map(item => item.format)).toEqual(["pdf", "docx"]);
  expect(fixture.externalRequests).toEqual([]);
});

test("a report download path cannot dispatch a request to another origin", async ({ page }) => {
  const otherOrigin = "http://127.0.0.1:5187";
  const fixture = await installReportApi(page, () => `${otherOrigin}/api/reports/1/download`);
  await page.goto("/admin/reports?role=admin");
  await page.getByRole("button", { name: /^Seedling Distribution Report/ }).click();
  await page.getByRole("button", { name: "Generate Report" }).click();
  await expect(page.getByText("PDF and DOCX could not be prepared. Retry the missing file.")).toBeVisible();
  expect(fixture.externalRequests).toEqual([]);
});

test("redirected PDF stays missing until the PDF-only retry", async ({ page }) => {
  const fixture = await installReportApi(page);
  const redirectTarget = "/api/reports/redirect-target";
  const redirectRequests = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === redirectTarget) redirectRequests.push(request.url());
  });
  await page.route(url => url.pathname === "/api/reports/generated-1/download" &&
    url.searchParams.get("format") === "pdf", async route => {
    await route.fulfill({ status: 302, headers: { Location: redirectTarget } });
  }, { times: 1 });
  await page.goto("/admin/reports?role=admin");
  await page.getByRole("button", { name: /^Seedling Distribution Report/ }).click();

  const docx = page.waitForEvent("download");
  await page.getByRole("button", { name: "Generate Report" }).click();
  expect((await docx).suggestedFilename()).toBe("RPT-2026-001.docx");
  await expect(page.getByText("The available file was downloaded. PDF could not be prepared. Retry the missing file.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Retry DOCX" })).toHaveCount(0);

  const pdf = page.waitForEvent("download");
  await page.getByRole("link", { name: "Retry PDF" }).click();
  expect((await pdf).suggestedFilename()).toBe("RPT-2026-001.pdf");
  expect(fixture.formatsRequested.map(item => item.format)).toEqual(["docx", "pdf"]);
  expect(redirectRequests).toEqual([]);
  expect(fixture.externalRequests).toEqual([]);
});

async function openReportGenerator(page) {
  const fixture = await installReportApi(page);
  await page.goto("/admin/reports?role=admin");
  await page.getByRole("button", { name: /^Seedling Distribution Report/ }).click();
  return fixture;
}

function isReportDownload(url, format) {
  return url.pathname === "/api/reports/generated-1/download" && url.searchParams.get("format") === format;
}

async function holdReportRequest(page, match) {
  const requested = Promise.withResolvers();
  const release = Promise.withResolvers();
  await page.route(match, async route => {
    requested.resolve();
    await release.promise;
    await route.fallback();
  }, { times: 1 });
  return { requested: requested.promise, release: release.resolve };
}

async function switchReportAccount(page) {
  await page.evaluate(async moduleUrl => {
    const { abortAuthenticatedRequests } = await import(moduleUrl);
    abortAuthenticatedRequests();
    const url = new URL(location.href);
    url.searchParams.set("account", "switched");
    history.replaceState(history.state, "", url);
  }, apiModuleUrl);
}

test("history and generation share the normalized API base used for downloads", async ({ page }) => {
  const fixture = await installReportApi(page);
  const historyRequest = page.waitForRequest(request => {
    const pathname = new URL(request.url()).pathname;
    return request.method() === "GET" && pathname.startsWith("/api/") && pathname.endsWith("/reports");
  });
  await page.goto("/admin/reports?role=admin&unnormalizedApiBase=1");
  expect(new URL((await historyRequest).url()).pathname).toBe("/api/reports");
  await page.getByRole("button", { name: /^Seedling Distribution Report/ }).click();
  await expectTwoFiles(page, () => page.getByRole("button", { name: "Generate Report" }).click());
  await expect(page.locator(".reports-table tbody tr").getByRole("button", { name: "Download PDF/DOCX" })).toBeVisible();
  expect(fixture.formatsRequested.map(item => item.format)).toEqual(["pdf", "docx"]);
  expect(fixture.externalRequests).toEqual([]);
});

test("session verification rejects a redirect and retries only the original endpoint", async ({ page }) => {
  const fixture = await openReportGenerator(page);
  const redirectTarget = "/api/auth/verification-redirect";
  const redirectRequests = [];
  let attempts = 0;
  page.on("request", request => {
    if (new URL(request.url()).pathname === redirectTarget) redirectRequests.push(request.url());
  });
  await page.route("**/api/auth/verify", async route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers().authorization).toBe("Bearer phase3c-test-token");
    attempts += 1;
    await route.fulfill({ status: 307, headers: { Location: redirectTarget } });
  });
  const result = await page.evaluate(async moduleUrl => {
    const { verifyMenroSession } = await import(moduleUrl);
    try {
      await verifyMenroSession();
      return "resolved";
    } catch (error) {
      return error.code;
    }
  }, apiModuleUrl);
  expect(redirectRequests).toEqual([]);
  expect(result).toBe("BACKEND_UNAVAILABLE");
  expect(attempts).toBe(2);
  expect(fixture.externalRequests).toEqual([]);
});

test("DOCX is requested only after the first PDF response is released", async ({ page }) => {
  const fixture = await openReportGenerator(page);
  const heldPdf = await holdReportRequest(page, url => isReportDownload(url, "pdf"));

  await expectTwoFiles(page, async () => {
    try {
      await page.getByRole("button", { name: "Generate Report" }).click();
      await heldPdf.requested;
      const request = await page.waitForRequest(request => isReportDownload(new URL(request.url()), "docx"), { timeout: 400 })
        .catch(error => {
          if (error instanceof errors.TimeoutError) return null;
          throw error;
        });
      expect(request).toBeNull();
      expect(fixture.formatsRequested).toEqual([]);
    } finally {
      heldPdf.release();
    }
  });
  expect(fixture.formatsRequested.map(item => item.format)).toEqual(["pdf", "docx"]);
  expect(fixture.externalRequests).toEqual([]);
});

for (const format of ["pdf", "docx"]) {
  test(`switching accounts during the ${format.toUpperCase()} request discards pending report files`, async ({ page }) => {
    const fixture = await openReportGenerator(page);
    const heldDownload = await holdReportRequest(page, url => isReportDownload(url, format));
    const downloadRequests = [];
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname === "/api/reports/generated-1/download") downloadRequests.push(url.searchParams.get("format"));
    });
    await page.evaluate(() => {
      window.reportDownloadClicks = [];
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.reportDownloadClicks.push(this.download);
        return click.call(this);
      };
    });

    try {
      await page.getByRole("button", { name: "Generate Report" }).click();
      await heldDownload.requested;
      await switchReportAccount(page);
    } finally {
      heldDownload.release();
    }
    await expect(page.getByRole("button", { name: "Generate Report" })).toBeEnabled();
    expect(downloadRequests).toEqual(format === "pdf" ? ["pdf"] : ["pdf", "docx"]);
    expect(await page.evaluate(() => window.reportDownloadClicks)).toEqual([]);
    await expect(page.getByRole("link", { name: /^Retry (PDF|DOCX)$/ })).toHaveCount(0);
    expect(fixture.externalRequests).toEqual([]);
  });
}

test("switching accounts during report generation stops automatic downloads", async ({ page }) => {
  const historyResponse = page.waitForResponse(response => response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/reports");
  const fixture = await openReportGenerator(page);
  await historyResponse;
  const heldGeneration = await holdReportRequest(page, url => url.pathname === "/api/reports");

  try {
    await page.getByRole("button", { name: "Generate Report" }).click();
    await heldGeneration.requested;
    await switchReportAccount(page);
  } finally {
    heldGeneration.release();
  }

  await expect(page.getByRole("button", { name: "Generate Report" })).toBeEnabled();
  expect(fixture.formatsRequested).toEqual([]);
  await expect(page.getByRole("link", { name: /^Retry (PDF|DOCX)$/ })).toHaveCount(0);
  expect(fixture.externalRequests).toEqual([]);
});

for (const [method, operation, alert] of [
  ["GET", "history", "Unable to load report history"],
  ["POST", "generation", "Unable to continue"],
]) {
  test(`report ${operation} rejects an authenticated redirect`, async ({ page }) => {
    const fixture = await installReportApi(page);
    const redirectTarget = "/api/reports/request-redirect";
    const redirectRequests = [];
    const redirectSent = Promise.withResolvers();
    page.on("request", request => {
      if (new URL(request.url()).pathname === redirectTarget) redirectRequests.push(request.method());
    });
    await page.route("**/api/reports", async route => {
      if (route.request().method() !== method) return route.fallback();
      expect(route.request().headers().authorization).toBe("Bearer phase3c-test-token");
      await route.fulfill({ status: 307, headers: { Location: redirectTarget } });
      redirectSent.resolve();
    });

    await page.goto("/admin/reports?role=admin");
    if (method === "POST") {
      await page.getByRole("button", { name: /^Seedling Distribution Report/ }).click();
      await page.getByRole("button", { name: "Generate Report" }).click();
    }
    await redirectSent.promise;
    if (method === "GET") await expect(page.getByText("Loading generated reports...", { exact: true })).toBeHidden();
    else await expect(page.getByRole("button", { name: "Generate Report" })).toBeEnabled();
    expect(redirectRequests).toEqual([]);
    await expect(page.getByRole("alert").getByText(alert, { exact: true })).toBeVisible();
    expect(fixture.formatsRequested).toEqual([]);
    expect(fixture.externalRequests).toEqual([]);
  });
}
