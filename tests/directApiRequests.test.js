import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const requestFiles = [
  "../src/pages/DashboardPage.jsx",
  "../src/pages/UsersPage.jsx",
  "../src/pages/SitesPage.jsx",
  "../src/pages/SeedlingsPage.jsx",
  "../src/pages/EventSchedulePage.jsx",
  "../src/pages/MonitoringPage.jsx",
  "../src/components/ProtectedEvidenceImage.jsx",
];

for (const relativePath of requestFiles) {
  const source = readFileSync(new URL(relativePath, import.meta.url), "utf8");

  test(`${relativePath} constructs authenticated API destinations through the validated request builder`, () => {
    assert.ok(/createApiRequest\(/.test(source), `${relativePath} must call createApiRequest`);
    assert.ok(!/fetch\s*\(\s*`\$\{API_BASE_URL\}/.test(source), `${relativePath} must not fetch a directly interpolated API URL`);
  });
}

test("user record identifiers are encoded before they are placed in API routes", () => {
  const source = readFileSync(new URL("../src/pages/UsersPage.jsx", import.meta.url), "utf8");
  assert.ok(/encodeURIComponent\(selectedUser\.uid\)/.test(source), "role route must encode the selected user id");
  assert.ok(/encodeURIComponent\(user\.uid\)/.test(source), "status route must encode the user id");
});
