import { expect, test } from "@playwright/test";
import process from "node:process";

// Emulator-only password reset acceptance. The app always talks to the Auth
// emulator at 127.0.0.1:9099; FIREBASE_AUTH_EMULATOR_HOST may point this spec
// at an emulator on another local port, in which case browser calls are forwarded.
const PROJECT = "demo-menro-phase2";
const APP_EMULATOR = "http://127.0.0.1:9099";
const EMULATOR = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099"}`;
const API_KEY = "demo-key";
const OLD_PASSWORD = "Reset-Old-Only!2026";
const NEW_PASSWORD = "Reset-New-Only!2026";
const GENERIC_NOTICE = /If an email\/password MENRO account uses this address, a password reset link has been sent/;

async function identityToolkit(request, method, body) {
  const response = await request.post(`${EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=${API_KEY}`, { data: body });
  return { ok: response.ok(), body: await response.json() };
}

async function resetCodes(request, email) {
  const response = await request.get(`${EMULATOR}/emulator/v1/projects/${PROJECT}/oobCodes`);
  const { oobCodes = [] } = await response.json();
  return oobCodes.filter((code) => code.email === email && code.requestType === "PASSWORD_RESET");
}

// The dev server can take several seconds to mount the app on a cold page load.
async function open(page, path) {
  await page.goto(path);
  await page.locator(".login-card").waitFor({ timeout: 30_000 });
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.beforeEach(async ({ page }) => {
  if (EMULATOR === APP_EMULATOR) return;
  await page.route(`${APP_EMULATOR}/**`, async (route) => {
    const url = route.request().url().replace(APP_EMULATOR, EMULATOR);
    await route.fulfill({ response: await route.fetch({ url }) });
  });
});

test("forgot password sends a genuine reset code and the reset link changes the password", async ({ page, request }) => {
  const email = `reset.${Date.now()}@example.test`;
  const missing = `missing.${Date.now()}@example.test`;
  expect((await identityToolkit(request, "signUp", { email, password: OLD_PASSWORD, returnSecureToken: true })).ok).toBe(true);

  await open(page, "/login");
  await page.getByLabel("Email Address").fill(email);
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByRole("heading", { name: /Forgot password\?/ })).toBeVisible();
  const emailInput = page.getByLabel("Email Address");
  await expect(emailInput).toHaveValue(email);

  const submit = page.locator("button.login-primary-btn");
  await emailInput.fill("");
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Please enter your email address.");
  await emailInput.fill("not-an-email");
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("Please enter a valid email address.");

  // A failed network request is reported and can be retried.
  await page.route("**/accounts:sendOobCode**", (route) => route.abort("internetdisconnected"));
  await emailInput.fill(email);
  await submit.click();
  await expect(page.getByRole("alert")).toContainText(/Unable to connect. Please check your connection|No internet connection/);
  await expect(submit).toHaveText("Try again");
  await page.unroute("**/accounts:sendOobCode**");
  expect(await resetCodes(request, email)).toHaveLength(0);

  // Two rapid submissions produce one reset email.
  await page.locator("form.login-form").evaluate((form) => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.getByRole("status")).toContainText(GENERIC_NOTICE);
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveText(/Resend available in \d+s/);
  await expect.poll(async () => (await resetCodes(request, email)).length).toBe(1);

  // An unregistered address receives the same response.
  await open(page, "/forgot-password");
  await page.getByLabel("Email Address").fill(missing);
  await page.locator("button.login-primary-btn").click();
  await expect(page.getByRole("status")).toContainText(GENERIC_NOTICE);
  expect(await resetCodes(request, missing)).toHaveLength(0);

  const [code] = await resetCodes(request, email);
  expect(new URL(code.oobLink).searchParams.get("continueUrl")).toMatch(/\/login$/);

  // Links that land on the email-verification route are forwarded to the reset page.
  await open(page, `/verify-email?mode=resetPassword&oobCode=${encodeURIComponent(code.oobCode)}`);
  await expect(page).toHaveURL(/\/reset-password\?mode=resetPassword&oobCode=/);
  await expect(page.getByText(`Create a new password for ${email}.`)).toBeVisible();

  await page.getByLabel("New Password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm New Password").fill("mismatch-123");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByRole("alert")).toHaveText("Passwords do not match.");
  await page.getByLabel("Confirm New Password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("status")).toHaveText("Password reset successful.");
  await expect(page.getByRole("link", { name: "Continue to Login" })).toHaveAttribute("href", "/login");

  expect((await identityToolkit(request, "signInWithPassword", { email, password: OLD_PASSWORD, returnSecureToken: true })).ok).toBe(false);
  expect((await identityToolkit(request, "signInWithPassword", { email, password: NEW_PASSWORD, returnSecureToken: true })).ok).toBe(true);

  // The used link is rejected with a path to request a new one.
  await open(page, `/reset-password?mode=resetPassword&oobCode=${encodeURIComponent(code.oobCode)}`);
  await expect(page.getByRole("alert")).toContainText("invalid, expired, or has already been used");
  await page.getByRole("link", { name: "Request a new reset link" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);

  await open(page, "/reset-password?mode=resetPassword");
  await expect(page.getByRole("alert")).toContainText("incomplete or invalid");
});
