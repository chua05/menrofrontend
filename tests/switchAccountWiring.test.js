import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("profile dropdown offers Switch Account between Profile and Logout", async () => {
  const source = await read("src/layouts/Topbar.jsx");
  assert.match(source, /Profile[\s\S]*Switch Account[\s\S]*Logout/);
  assert.match(source, /<SwitchAccountDialog/);
  assert.match(source, /role="menuitem"[\s\S]*setShowSwitchAccount\(true\)/);
});

test("switch dialog renders no non-functional saved-login controls", async () => {
  const source = await read("src/components/SwitchAccountDialog.jsx");
  assert.doesNotMatch(source, /Save Login|Remove Saved Login|Remove Password/i);
  assert.match(source, /Add Account/);
  assert.match(source, /Remove Account/);
  assert.match(source, /role="dialog"/);
  assert.match(source, /aria-modal="true"/);
  assert.match(source, /Current/);
});

test("auth context remembers accounts only after backend verification and resets account state on sign-out", async () => {
  const source = await read("src/context/AuthContext.jsx");
  assert.match(source, /verifyMenroSession\(firebaseUser\)[\s\S]*rememberCurrentAccount\(/);
  assert.match(source, /const login = [\s\S]*rememberCurrentAccount\(/);
  assert.match(source, /resetAccountScopedState\(\{[^}]*abortRequests: abortAuthenticatedRequests[^}]*publishNotifications\(\[\]\)/);
  assert.match(source, /if \(!firebaseUser\) \{[^}]*clearAccountScopedState\(\);/);
  assert.match(source, /const logout = async \(\) => \{[^}]*clearAccountScopedState\(\);[^}]*signOut\(auth\)/);
  // A different account appearing (e.g. from another tab) drops the previous account's screen first.
  assert.match(source, /previousUid && previousUid !== firebaseUser\.uid[\s\S]{0,200}clearAccountScopedState\(\);/);
  // Roles are never taken from the remembered list.
  assert.doesNotMatch(source, /readRememberedAccounts/);
});

test("authenticated API requests are bound to the session that started them", async () => {
  const source = await read("src/services/authenticatedApi.js");
  assert.match(source, /createAuthRequestScope/);
  assert.match(source, /export function abortAuthenticatedRequests/);
  assert.match(source, /assertActive\(/);
  assert.match(source, /signal: requestScope\.link\(/);
  // Bounded JSON requests are refused once their account has ended.
  assert.match(source, /export async function authenticatedJson[\s\S]{0,400}requestScope\.assertActive\(sessionSignal\);[\s\S]{0,120}getAuthToken[\s\S]{0,80}requestScope\.assertActive\(sessionSignal\)/);
});

test("logout keeps main's per-user clean-up alongside the account-scoped reset", async () => {
  const source = await read("src/context/AuthContext.jsx");
  assert.match(source, /const logout = async \(\) => \{[^}]*clearPendingSubmission\("participant-draft"[^}]*clearSuccessfulLogin\(\);[^}]*clearAccountScopedState\(\);/);
});

test("login form prefills from router state and never logs the email", async () => {
  const source = await read("src/pages/LoginPage.jsx");
  assert.match(source, /readSwitchAccountPrefill\(location\.state\) \|\| peekPendingSwitchRequest\(\)/);
  assert.match(source, /clearPendingSwitchRequest\(\)/);
  assert.doesNotMatch(source, /searchParams|URLSearchParams/);
  // Log calls may mention "Email sign in" but must never include the address itself.
  assert.doesNotMatch(source, /console\.[a-z]+\([^)]*\b(email|normalizedEmail|switchRequest)\b\s*[,)]/);
});

const RAW_API_PAGES = [
  "src/pages/PlantingPage.jsx",
  "src/pages/SitesPage.jsx",
  "src/pages/SeedlingsPage.jsx",
  "src/pages/EventSchedulePage.jsx",
  "src/pages/MonitoringPage.jsx",
];

for (const page of RAW_API_PAGES) {
  test(`${page} binds its raw apiRequest (and its 401 retry) to the starting account`, async () => {
    const source = await read(page);
    const start = source.indexOf("function apiRequest(");
    assert.ok(start > 0, "apiRequest helper present");
    const body = source.slice(start, start + 4000);
    assert.match(body, /const accountRequest = beginAccountRequest\(\);[\s\S]*?getAuthToken\(false\)[\s\S]*?accountRequest\.assertActive\(\)/);
    // Retry only for the account that started the request.
    assert.match(body, /status === 401 &&\s*allowRetry[\s\S]{0,40}\)\s*\{\s*accountRequest\.assertActive\(\);[\s\S]*?getAuthToken\(\s*true\s*\)[\s\S]*?accountRequest\.assertActive\(\);/);
    // A response that arrives after the account changed is ignored.
    assert.match(body, /accountRequest\.assertActive\(\);\s*\n\s*let payload;/);
  });
}

test("planting pending submissions are keyed by the account that started them", async () => {
  const page = await read("src/pages/PlantingPage.jsx");
  assert.match(page, /function updatePendingOfficialSubmission\(value, ownerUid\)/);
  assert.match(page, /const submissionUid = auth\.currentUser\?\.uid \|\| currentUser\?\.uid \|\| "";/);
  assert.match(page, /contributorId: submissionUid/);
  assert.doesNotMatch(page, /contributorId: auth\.currentUser/);
  const form = await read("src/components/StaffPlantingReportForm.jsx");
  assert.match(form, /const ownerUid = currentUser\?\.uid \|\| "";/);
  assert.doesNotMatch(form, /onPendingChange\((null|\{)(?![^;]*ownerUid)/);
});

test("login strips the route message and the switch prefill in one history update", async () => {
  const source = await read("src/pages/LoginPage.jsx");
  assert.match(source, /delete preservedState\.message;\s*delete preservedState\.switchAccount;/);
  assert.equal((source.match(/const preservedState = /g) || []).length, 1);
});

test("staff and participant planting flows leave pending records alone when the account changed", async () => {
  const form = await read("src/components/StaffPlantingReportForm.jsx");
  const check = form.slice(form.indexOf("async function checkPending("), form.indexOf("async function checkPending(") + 1200);
  assert.match(check, /const outcome = pendingWriteOutcome\(failure\);\s*if \(outcome === "keep"\) return;/);
  assert.match(check, /else if \(outcome === "pending"\)[\s\S]*?else \{[\s\S]*?onPendingChange\(null, ownerUid\)/);
  // save(): only an ambiguous write is recorded; an account-ended abort is never ambiguous.
  assert.match(form, /if \(isAmbiguousWriteFailure\(failure\)\) onPendingChange\(\{ body/);
  const page = await read("src/pages/PlantingPage.jsx");
  assert.match(page, /setSubmissionProgress\(null\);\s*\n\s*\/\/[^\n]*\n\s*if \(pendingWriteOutcome\(error\) === "keep"\) return;/);
});
