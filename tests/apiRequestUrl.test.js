import assert from "node:assert/strict";
import test from "node:test";
import { createApiRequest, resolveApiRequestUrl } from "../src/utils/apiRequestUrl.js";

const apiBaseUrl = "https://menro.example/api";

test("resolves API-relative paths under the configured API base", () => {
  assert.equal(resolveApiRequestUrl("/reports?limit=10", apiBaseUrl), "https://menro.example/api/reports?limit=10");
  assert.equal(resolveApiRequestUrl("reports?cursor=a%2Fb", apiBaseUrl), "https://menro.example/api/reports?cursor=a%2Fb");
  assert.equal(resolveApiRequestUrl("/reports", "http://localhost:5000/api/"), "http://localhost:5000/api/reports");
});

test("keeps the configured pathname and applies an API prefix only once", () => {
  assert.equal(resolveApiRequestUrl("/api/reports", apiBaseUrl), "https://menro.example/api/reports");
  assert.equal(resolveApiRequestUrl("api/reports", apiBaseUrl), "https://menro.example/api/reports");
  assert.equal(resolveApiRequestUrl("/api/reports", "https://menro.example/gateway/api"), "https://menro.example/gateway/api/reports");
  assert.equal(resolveApiRequestUrl("/gateway/api/reports", "https://menro.example/gateway/api/"), "https://menro.example/gateway/api/reports");
  assert.equal(resolveApiRequestUrl("/reports", "https://menro.example/gateway"), "https://menro.example/gateway/reports");
  assert.equal(resolveApiRequestUrl("/reports", "https://menro.example/"), "https://menro.example/reports");
});

test("canonicalizes same-origin absolute report download URLs", () => {
  assert.equal(
    resolveApiRequestUrl("https://MENRO.EXAMPLE:443/api/reports/42/download?format=docx", apiBaseUrl),
    "https://menro.example/api/reports/42/download?format=docx",
  );
});

for (const path of [
  "https://other.example/api/reports",
  "http://menro.example/api/reports",
  "https://menro.example:444/api/reports",
  "//menro.example/api/reports",
  "https://account:password@menro.example/api/reports",
  "https://@menro.example/api/reports",
  "file:///api/reports",
  "javascript:alert(1)",
  "https://[invalid]/api/reports",
  "https:/menro.example/api/reports",
  "https:menro.example/api/reports",
  "https:///menro.example/api/reports",
  "https://menro.example/apitwo/reports",
  "https://menro.example/reports",
  "/../reports",
  "/api/../reports",
  "/api/reports/./weekly",
  "/api/%2e%2E/reports",
  "/api/..%2freports",
  "/api/..%5creports",
  String.raw`/\other.example/api/reports`,
  "/api/reports%QZ",
  "/api/reports#section",
  "/api/re\nports",
  " /api/reports",
  "",
  null,
]) {
  test(`rejects an invalid API destination ${JSON.stringify(path)}`, () => {
    assert.throws(() => resolveApiRequestUrl(path, apiBaseUrl), TypeError);
  });
}

for (const apiBase of [
  "/api",
  "ftp://menro.example/api",
  "https://user@menro.example/api",
  "https://menro.example/api?key=x",
  "https://menro.example/api#section",
  "https://menro.example/admin/../api",
]) {
  test(`rejects an invalid configured API base ${apiBase}`, () => {
    assert.throws(() => resolveApiRequestUrl("/reports", apiBase), TypeError);
  });
}

test("validates the destination before reading request options", () => {
  const options = {
    get headers() {
      throw new Error("Invalid URLs must be rejected before reading headers.");
    },
  };
  assert.throws(() => createApiRequest("https://other.example/api/reports", apiBaseUrl, options, "test-token"), TypeError);
});

test("sets the Firebase bearer token and blocks redirects on authenticated requests", () => {
  const originalHeaders = new Headers({ authorization: "Bearer stale", "X-Request-ID": "42" });
  const options = { method: "POST", body: "{}", headers: originalHeaders, redirect: "follow" };
  const { url, init } = createApiRequest("/reports", apiBaseUrl, options, "test-token");
  const headers = new Headers(init.headers);
  assert.equal(url, "https://menro.example/api/reports");
  assert.equal(init.redirect, "error");
  assert.equal(init.method, "POST");
  assert.equal(init.body, "{}");
  assert.equal(headers.get("Authorization"), "Bearer test-token");
  assert.equal(headers.get("X-Request-ID"), "42");
  assert.equal(headers.get("Content-Type"), "application/json");
  assert.equal(originalHeaders.get("Authorization"), "Bearer stale");
});

test("builds protected evidence requests only under the configured API origin", () => {
  const signal = new AbortController().signal;
  const { url, init } = createApiRequest(
    "/evidence/planting-reports/report-42/photos/0",
    apiBaseUrl,
    { method: "GET", signal },
    "protected-test-token",
  );
  assert.equal(url, "https://menro.example/api/evidence/planting-reports/report-42/photos/0");
  assert.equal(init.signal, signal);
  assert.equal(init.redirect, "error");
  assert.equal(new Headers(init.headers).get("Authorization"), "Bearer protected-test-token");

  for (const endpoint of [
    "https://attacker.example/evidence/photo",
    "/evidence/planting-reports/../private/photo",
    "/evidence/planting-reports/%2e%2e/private/photo",
    "//attacker.example/evidence/photo",
  ]) {
    assert.throws(() => createApiRequest(endpoint, apiBaseUrl, {}, "protected-test-token"), TypeError);
  }
});

test("leaves browser-generated FormData content types and abort signals intact", () => {
  const body = new FormData();
  body.set("name", "report");
  const signal = new AbortController().signal;
  const { init } = createApiRequest("/reports", apiBaseUrl, { method: "POST", body, signal }, "test-token");
  assert.equal(init.body, body);
  assert.equal(init.signal, signal);
  assert.equal(new Headers(init.headers).has("Content-Type"), false);
});

test("preserves public request headers and redirect options without adding a token", () => {
  const options = { body: "report", headers: [["content-type", "text/plain"]], redirect: "manual" };
  const { init } = createApiRequest("/reports", apiBaseUrl, options);
  const headers = new Headers(init.headers);
  assert.equal(headers.get("Content-Type"), "text/plain");
  assert.equal(headers.has("Authorization"), false);
  assert.equal(init.redirect, "manual");
});
