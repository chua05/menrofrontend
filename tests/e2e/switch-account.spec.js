import { expect, test } from "@playwright/test";
import process from "node:process";

// Emulator-only acceptance for Switch Account (Phase A). Fixtures are created
// through the Auth/Firestore emulator REST APIs with a unique prefix and are
// removed afterwards, so the shared demo emulator data is left untouched.
// Defaults match the standard demo topology; an isolated demo topology can be
// selected with MENRO_SWITCH_PROJECT / _AUTH_EMULATOR / _FIRESTORE_EMULATOR.
const PROJECT = process.env.MENRO_SWITCH_PROJECT || "demo-menro-phase2";
const AUTH_EMULATOR = process.env.MENRO_SWITCH_AUTH_EMULATOR || "http://127.0.0.1:9099";
const FIRESTORE_EMULATOR = process.env.MENRO_SWITCH_FIRESTORE_EMULATOR || "http://127.0.0.1:8080";
if (!PROJECT.startsWith("demo-") || ![AUTH_EMULATOR, FIRESTORE_EMULATOR].every((url) => url.startsWith("http://127.0.0.1:"))) {
  throw new Error("Switch Account acceptance only runs against loopback demo-* emulators.");
}
const BASE_URL = process.env.MENRO_SWITCH_BASE_URL || "http://localhost:5173";
const PASSWORD = "Switch-Test-Only!2026";
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const ACCOUNTS = {
  staff: { uid: "t4switch-staff", email: "t4switch.staff@example.test", role: "staff", fullName: "Switch Test Staff" },
  participant: { uid: "t4switch-participant", email: "t4switch.participant@example.test", role: "participant", fullName: "Switch Test Participant" },
};
const NOTICES = {
  staff: "Switch staff private notice",
  participant: "Switch participant private notice",
};
const documents = `${FIRESTORE_EMULATOR}/v1/projects/${PROJECT}/databases/(default)/documents`;

const toFields = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key,
  value instanceof Date ? { timestampValue: value.toISOString() }
    : typeof value === "boolean" ? { booleanValue: value }
      : value === null ? { nullValue: null } : { stringValue: String(value) }]));

async function emulatorRequest(url, options) {
  const response = await fetch(url, { ...options, headers: OWNER });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${options.method} ${url} failed: ${response.status} ${await response.text()}`);
  }
}

async function cleanup() {
  for (const account of Object.values(ACCOUNTS)) {
    await emulatorRequest(`${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:delete`, {
      method: "POST", body: JSON.stringify({ localId: account.uid }),
    }).catch(() => {});
    await emulatorRequest(`${documents}/users/${account.uid}`, { method: "DELETE" });
    await emulatorRequest(`${documents}/notifications/t4switch-${account.role}`, { method: "DELETE" });
  }
}

async function seed() {
  await cleanup();
  for (const account of Object.values(ACCOUNTS)) {
    await emulatorRequest(`${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, {
      method: "POST",
      body: JSON.stringify({
        localId: account.uid, email: account.email, password: PASSWORD,
        emailVerified: true, displayName: account.fullName,
      }),
    });
    await emulatorRequest(`${documents}/users/${account.uid}`, {
      method: "PATCH",
      body: JSON.stringify({ fields: toFields({
        uid: account.uid, email: account.email, role: account.role, fullName: account.fullName,
        username: account.uid, contactNumber: "09123456789", userType: "Volunteer", barangay: "Bical",
        profileComplete: true, status: "active", createdAt: new Date("2026-01-01T00:00:00Z"), testFixture: true,
      }) }),
    });
    await emulatorRequest(`${documents}/notifications/t4switch-${account.role}`, {
      method: "PATCH",
      body: JSON.stringify({ fields: toFields({
        recipientUserId: account.uid, title: NOTICES[account.role], message: "Switch Account isolation check",
        type: "notification_acceptance", isRead: false, readAt: null,
        createdAt: new Date(Date.now() + 120_000), testFixture: true,
      }) }),
    });
  }
}

const bell = (page) => page.getByRole("button", { name: "Notifications", exact: true });
const dialog = (page) => page.getByRole("dialog", { name: "Switch Account" });

async function signIn(page, account, { expectPrefilled = false } = {}) {
  const emailField = page.locator("#login-email");
  if (expectPrefilled) await expect(emailField).toHaveValue(account.email);
  else await emailField.fill(account.email);
  await page.locator("#login-password").fill(PASSWORD);
  await page.locator("button.login-primary-btn").click();
  await expect(page).toHaveURL(new RegExp(`/${account.role}/dashboard`), { timeout: 30_000 });
}

async function openSwitchAccount(page) {
  await page.locator("button.topbar-user").click();
  await page.getByRole("menuitem", { name: "Switch Account" }).click();
  await expect(dialog(page)).toBeVisible();
}

async function expectOnlyOwnNotice(page, own, other) {
  await bell(page).click();
  await expect(page.locator(".notification-panel").getByText(NOTICES[own], { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".notification-panel").getByText(NOTICES[other], { exact: true })).toHaveCount(0);
  await bell(page).click();
}

async function signOutVia(page) {
  await page.locator("button.topbar-user").click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /log ?out/i }).last().click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
  // Normal logout keeps the non-secret account entry for later switching.
  expect(await rememberedList(page)).toContain("t4switch.");
}

async function rememberedList(page) {
  return page.evaluate(() => window.localStorage.getItem("menro_remembered_accounts_v1"));
}

test.describe.serial("Switch Account acceptance (Phase A)", () => {
  test.skip(process.env.MENRO_INTEGRATION_TEST !== "true", "Requires the demo Firebase emulators.");
  test.beforeAll(seed);
  test.beforeEach(async ({ page }) => {
    // The first-visit dashboard guide is a modal; mark it seen for the fixture accounts.
    await page.addInitScript((accounts) => {
      for (const { role, uid } of accounts) window.localStorage.setItem(`menro-tutorial-seen:${role}:${uid}`, "1");
    }, Object.values(ACCOUNTS).map(({ role, uid }) => ({ role, uid })));
  });
  test.afterAll(cleanup);

  test("add, switch, isolate and remove accounts without storing credentials", async ({ page }) => {
    const leakedUrls = [];
    page.on("request", (request) => {
      const url = decodeURIComponent(request.url());
      if (url.includes("t4switch.")) leakedUrls.push(url);
    });

    await page.goto(`${BASE_URL}/login`);
    await signIn(page, ACCOUNTS.staff);
    await expectOnlyOwnNotice(page, "staff", "participant");

    await openSwitchAccount(page);
    await expect(dialog(page).getByRole("button", { name: "Switch Test Staff (current account)" })).toBeVisible();
    await expect(dialog(page).getByText(/Save Login|Remove Saved Login/)).toHaveCount(0);

    // Add Account: clean sign-out, empty login form.
    await dialog(page).getByRole("button", { name: "Add Account" }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
    await expect(page.getByText("Sign in with another account to add it to this device.")).toBeVisible();
    await expect(page.locator("#login-email")).toHaveValue("");
    await page.goto(`${BASE_URL}/staff/dashboard`);
    await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });

    // Account B has a different role; its dashboard and permissions come from the backend.
    await signIn(page, ACCOUNTS.participant);
    await expectOnlyOwnNotice(page, "participant", "staff");
    await page.goto(`${BASE_URL}/staff/dashboard`);
    await expect(page).not.toHaveURL(/\/staff\//, { timeout: 20_000 });
    await expect(page).toHaveURL(/\/participant\/dashboard/, { timeout: 20_000 });

    const stored = await rememberedList(page);
    expect(stored).toContain(ACCOUNTS.staff.email);
    expect(stored).toContain(ACCOUNTS.participant.email);
    for (const forbidden of ["token", "Token", "password", PASSWORD, "eyJ"]) {
      expect(stored).not.toContain(forbidden);
    }
    for (const account of JSON.parse(stored).accounts) {
      expect(Object.keys(account).sort()).toEqual(["displayName", "email", "lastUsedAt", "photoURL", "uid"]);
    }

    // Switch back to A: email prefilled, password still required.
    await openSwitchAccount(page);
    await expect(dialog(page).getByRole("button", { name: "Switch Test Participant (current account)" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Switch to Switch Test Staff" }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
    await expect(page.getByText("Enter your password to continue with this account.")).toBeVisible();
    await expect(page.locator("#login-password")).toBeFocused();
    await signIn(page, ACCOUNTS.staff, { expectPrefilled: true });
    await expectOnlyOwnNotice(page, "staff", "participant");

    // Remove another account: stays signed in.
    await openSwitchAccount(page);
    await dialog(page).getByRole("button", { name: "Account options for Switch Test Participant" }).click();
    await dialog(page).getByRole("menuitem", { name: "Remove Account" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Remove Account?" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Remove Account" }).click();
    await expect(dialog(page).getByRole("button", { name: /Switch to Switch Test Participant/ })).toHaveCount(0);
    await expect(page).toHaveURL(/\/staff\/dashboard/, { timeout: 20_000 });

    // Remove the current account: signs out safely and forgets it.
    await dialog(page).getByRole("button", { name: "Account options for Switch Test Staff" }).click();
    await dialog(page).getByRole("menuitem", { name: "Remove Account" }).click();
    await dialog(page).getByRole("button", { name: "Sign Out and Remove" }).click();
    await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
    expect(await rememberedList(page)).toBeNull();
    await page.goto(`${BASE_URL}/staff/dashboard`);
    await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });

    expect(leakedUrls).toEqual([]);
  });

  test("mobile Switch Account dialog fits the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto(`${BASE_URL}/login`);
    await signIn(page, ACCOUNTS.participant);
    await openSwitchAccount(page);
    const box = await dialog(page).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    await expect(dialog(page).getByRole("button", { name: "Add Account" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
  });

  test("refresh keeps the verified account; disabled and inactive accounts cannot be switched to", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await signIn(page, ACCOUNTS.staff);
    await page.reload();
    await expect(page).toHaveURL(/\/staff\/dashboard/, { timeout: 20_000 });
    await signOutVia(page);
    await signIn(page, ACCOUNTS.participant);

    // Deactivated in MENRO (Firestore status) while remembered on this device.
    await emulatorRequest(`${documents}/users/${ACCOUNTS.staff.uid}?updateMask.fieldPaths=status`, {
      method: "PATCH", body: JSON.stringify({ fields: toFields({ status: "inactive" }) }),
    });
    await openSwitchAccount(page);
    await dialog(page).getByRole("button", { name: "Switch to Switch Test Staff" }).click();
    await page.locator("#login-password").fill(PASSWORD);
    await page.locator("button.login-primary-btn").click();
    await expect(page.locator(".login-error")).toContainText("inactive", { timeout: 20_000 });
    await page.goto(`${BASE_URL}/staff/dashboard`);
    await expect(page).not.toHaveURL(/\/staff\//, { timeout: 20_000 });

    // Disabled in Firebase Authentication.
    await emulatorRequest(`${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
      method: "POST", body: JSON.stringify({ localId: ACCOUNTS.staff.uid, disableUser: true }),
    });
    await page.goto(`${BASE_URL}/login`);
    await signIn(page, ACCOUNTS.participant);
    await expect(page).toHaveURL(/\/participant\/dashboard/, { timeout: 20_000 });
    await openSwitchAccount(page);
    await dialog(page).getByRole("button", { name: "Switch to Switch Test Staff" }).click();
    await expect(page.locator("#login-email")).toHaveValue(ACCOUNTS.staff.email);
    await page.locator("#login-password").fill(PASSWORD);
    await page.locator("button.login-primary-btn").click();
    await expect(page.locator(".login-error")).toContainText("disabled", { timeout: 20_000 });
    await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
  });
});
