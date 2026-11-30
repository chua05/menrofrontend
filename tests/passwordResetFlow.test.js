import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("Forgot password on the login page opens the dedicated reset request form", () => {
  const login = read("pages/LoginPage.jsx");
  assert.match(login, /<Link[\s\S]*?to="\/forgot-password"[\s\S]*?Forgot password\?/);
  assert.doesNotMatch(login, /sendPasswordResetEmail/);
  const app = read("App.jsx");
  assert.match(app, /path="\/forgot-password"[\s\S]*?<GuestOnlyRoute>\s*<ForgotPasswordPage \/>/);
  assert.match(app, /path="\/reset-password" element={<ResetPasswordPage \/>}/);
});

test("forgot password form validates, shows loading and blocks duplicate submissions", () => {
  assert.ok(existsSync(new URL("../src/pages/ForgotPasswordPage.jsx", import.meta.url)));
  const page = read("pages/ForgotPasswordPage.jsx");
  assert.match(page, /requestPasswordReset\(/);
  assert.match(page, /validateResetEmail\(/);
  assert.match(page, /inFlight\.current\) return/);
  assert.match(page, /disabled={sending \|\| cooldown > 0}/);
  assert.match(page, /Sending reset link\.\.\./);
  assert.match(page, /role="alert"/);
  assert.match(page, /noValidate/);
});

test("reset password page verifies the code before confirming the new password", () => {
  assert.ok(existsSync(new URL("../src/pages/ResetPasswordPage.jsx", import.meta.url)));
  const page = read("pages/ResetPasswordPage.jsx");
  assert.match(page, /verifyPasswordResetCode\(auth, oobCode\)/);
  assert.match(page, /confirmPasswordReset\(auth, oobCode, password\)/);
  assert.match(page, /validateNewPassword\(/);
  assert.match(page, /getPasswordResetLinkError\(/);
  assert.match(page, /inFlight\.current\) return/);
  assert.match(page, /to="\/forgot-password"/);
});

test("Firebase action links for password reset are routed to the reset page from /verify-email", () => {
  const verify = read("pages/VerifyEmailPage.jsx");
  assert.match(verify, /mode"\) === "resetPassword"/);
  assert.match(verify, /<Navigate to={`\/reset-password\?\$\{searchParams\.toString\(\)\}`} replace \/>/);
});

test("Forgot password link is disabled while sign-in is in progress and keeps the email state", () => {
  const login = read("pages/LoginPage.jsx");
  const link = login.match(/<Link\s+className="login-forgot-button"[\s\S]*?>\s*Forgot password\?/)?.[0] || "";
  assert.ok(link, "Forgot password link not found");
  assert.match(link, /aria-disabled=\{loading\}/);
  assert.match(link, /tabIndex=\{loading \? -1 : undefined\}/);
  assert.match(link, /onClick=\{\(event\) => \{\s*if \(loading\) event\.preventDefault\(\);\s*\}\}/);
  assert.match(link, /state=\{\{ email: email\.trim\(\) \}\}/);
  const css = readFileSync(new URL("../src/styles/login.css", import.meta.url), "utf8");
  assert.match(css, /\.login-forgot-button\[aria-disabled="true"\]\s*\{[^}]*pointer-events:\s*none;[^}]*opacity:/);
});
