import test from "node:test";
import assert from "node:assert/strict";
import {
  PASSWORD_RESET_SENT_MESSAGE,
  buildPasswordResetActionSettings,
  getPasswordResetLinkError,
  getPasswordResetRequestOutcome,
  readPasswordResetParams,
  validateNewPassword,
  validateResetEmail,
} from "../src/utils/passwordReset.js";
import { requestPasswordReset } from "../src/services/passwordReset.js";

const authError = (code) => Object.assign(new Error(code), { code });

test("reset email is required and must be a valid address", () => {
  assert.equal(validateResetEmail(""), "Please enter your email address.");
  assert.equal(validateResetEmail("   "), "Please enter your email address.");
  assert.equal(validateResetEmail("not-an-email"), "Please enter a valid email address.");
  assert.equal(validateResetEmail("user@domain"), "Please enter a valid email address.");
  assert.equal(validateResetEmail(" User@Example.com "), "");
});

test("registered and unregistered emails receive the same generic outcome", () => {
  const registered = getPasswordResetRequestOutcome(null);
  for (const code of ["auth/user-not-found", "auth/invalid-credential", "auth/user-disabled"]) {
    assert.deepEqual(getPasswordResetRequestOutcome(authError(code)), registered);
  }
  assert.equal(registered.status, "sent");
  assert.equal(registered.message, PASSWORD_RESET_SENT_MESSAGE);
  assert.doesNotMatch(PASSWORD_RESET_SENT_MESSAGE, /not found|no account|does not exist/i);
});

test("format, rate-limit, network and unexpected Firebase errors stay distinct and retryable", () => {
  const invalid = getPasswordResetRequestOutcome(authError("auth/invalid-email"));
  assert.deepEqual(invalid, { status: "error", message: "Please enter a valid email address." });

  const limited = getPasswordResetRequestOutcome(authError("auth/too-many-requests"));
  assert.equal(limited.status, "error");
  assert.match(limited.message, /too many/i);

  const offline = getPasswordResetRequestOutcome(authError("auth/network-request-failed"), { online: false });
  assert.equal(offline.message, "No internet connection. Please check your connection and try again.");
  const network = getPasswordResetRequestOutcome(authError("auth/network-request-failed"));
  assert.equal(network.message, "Unable to connect. Please check your connection and try again.");

  const unknown = getPasswordResetRequestOutcome(authError("auth/internal-error"));
  assert.equal(unknown.status, "error");
  assert.match(unknown.message, /try again/i);
});

test("reset email continue URL returns the user to the MENRO login page", () => {
  assert.deepEqual(buildPasswordResetActionSettings("https://menro.example.app"), {
    url: "https://menro.example.app/login",
    handleCodeInApp: false,
  });
  assert.equal(buildPasswordResetActionSettings(""), undefined);
  assert.equal(buildPasswordResetActionSettings("javascript:alert(1)"), undefined);
});

test("requestPasswordReset sends a normalized email with the continue URL", async () => {
  const calls = [];
  const outcome = await requestPasswordReset({ name: "auth" }, " User@Example.com ", {
    origin: "https://menro.example.app",
    sendResetEmail: async (...args) => { calls.push(args); },
  });
  assert.equal(outcome.status, "sent");
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], "user@example.com");
  assert.deepEqual(calls[0][2], { url: "https://menro.example.app/login", handleCodeInApp: false });
});

test("requestPasswordReset retries without a continue URL when the domain is not allow-listed", async () => {
  const calls = [];
  const outcome = await requestPasswordReset({}, "user@example.com", {
    origin: "https://preview.example.app",
    sendResetEmail: async (...args) => {
      calls.push(args);
      if (calls.length === 1) throw authError("auth/unauthorized-continue-uri");
    },
  });
  assert.equal(outcome.status, "sent");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].length, 2);
});

test("requestPasswordReset hides unregistered accounts and surfaces network failures", async () => {
  const hidden = await requestPasswordReset({}, "nobody@example.com", {
    sendResetEmail: async () => { throw authError("auth/user-not-found"); },
  });
  assert.equal(hidden.status, "sent");

  const failed = await requestPasswordReset({}, "user@example.com", {
    online: true,
    sendResetEmail: async () => { throw authError("auth/network-request-failed"); },
  });
  assert.equal(failed.status, "error");

  let sent = false;
  const invalid = await requestPasswordReset({}, "bad", { sendResetEmail: async () => { sent = true; } });
  assert.deepEqual(invalid, { status: "error", message: "Please enter a valid email address." });
  assert.equal(sent, false);
});

test("reset link parameters require resetPassword mode and an oobCode", () => {
  assert.deepEqual(readPasswordResetParams(new URLSearchParams("mode=resetPassword&oobCode=abc")), {
    mode: "resetPassword", oobCode: "abc", valid: true,
  });
  assert.equal(readPasswordResetParams(new URLSearchParams("mode=resetPassword")).valid, false);
  assert.equal(readPasswordResetParams(new URLSearchParams("mode=verifyEmail&oobCode=abc")).valid, false);
});

test("expired, invalid and used reset links get an actionable message", () => {
  for (const code of ["auth/expired-action-code", "auth/invalid-action-code"]) {
    assert.match(getPasswordResetLinkError(authError(code)), /expired|invalid|already been used/i);
    assert.match(getPasswordResetLinkError(authError(code)), /request a new/i);
  }
  assert.match(getPasswordResetLinkError(authError("auth/weak-password")), /at least 6/i);
  assert.match(getPasswordResetLinkError(authError("auth/network-request-failed")), /connection/i);
  assert.match(getPasswordResetLinkError(authError("auth/user-disabled")), /disabled/i);
});

test("new password follows the registration rules", () => {
  assert.equal(validateNewPassword("", ""), "Please enter a new password.");
  assert.equal(validateNewPassword("12345", "12345"), "Password must be at least 6 characters.");
  assert.equal(validateNewPassword("secret1", "secret2"), "Passwords do not match.");
  assert.equal(validateNewPassword("secret1", "secret1"), "");
});
