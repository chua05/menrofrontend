import test from "node:test";
import assert from "node:assert/strict";
import {
  getAuthErrorMessage,
  getVerificationErrorMessage,
  hasNewGoogleSession,
  isGoogleCancellation,
  isGoogleUnsupportedBrowserError,
} from "../src/utils/authErrors.js";
import { GOOGLE_POPUP_COMPLETION_TIMEOUT_CODE } from "../src/utils/googlePopupRecovery.js";

test("Google popup cancellation is treated as a user action", () => {
  assert.equal(isGoogleCancellation({ code: "auth/popup-closed-by-user" }), true);
  assert.equal(isGoogleCancellation({ code: "auth/cancelled-popup-request" }), true);
  assert.equal(isGoogleCancellation({ code: "auth/popup-blocked" }), false);
});

test("embedded-browser recovery is shown only after a supported failure signal", () => {
  assert.equal(isGoogleUnsupportedBrowserError({ code: "auth/web-storage-unsupported" }), true);
  assert.equal(isGoogleUnsupportedBrowserError({ message: "Error 403: disallowed_useragent" }), true);
  assert.equal(isGoogleUnsupportedBrowserError({ code: "auth/popup-closed-by-user" }), false);
  assert.equal(isGoogleUnsupportedBrowserError({ code: "auth/network-request-failed" }), false);
  assert.equal(isGoogleUnsupportedBrowserError({ code: GOOGLE_POPUP_COMPLETION_TIMEOUT_CODE }), true);
});

test("popup errors are reconciled only when a new Google session was established", () => {
  const googleUser = {
    uid: "google-user",
    providerData: [{ providerId: "google.com" }],
  };
  assert.equal(hasNewGoogleSession(null, googleUser), true);
  assert.equal(hasNewGoogleSession({ uid: "old-user" }, googleUser), true);
  assert.equal(hasNewGoogleSession({ uid: "google-user" }, googleUser), false);
  assert.equal(hasNewGoogleSession(null, {
    uid: "password-user",
    providerData: [{ providerId: "password" }],
  }), false);
  assert.equal(hasNewGoogleSession(null, null), false);
});

test("authentication errors distinguish Firebase, network, and backend rejection", () => {
  assert.equal(
    getAuthErrorMessage({ code: "auth/popup-blocked" }, { provider: "google" }),
    "The Google sign-in window was blocked. Allow pop-ups, then try again."
  );
  assert.match(
    getAuthErrorMessage({ code: "auth/missing-initial-state" }, { provider: "google" }),
    /open MENRO in Chrome first.*Open in browser/i,
  );
  assert.match(
    getAuthErrorMessage({ code: "auth/web-storage-unsupported" }, { provider: "google" }),
    /open MENRO in Chrome first/i,
  );
  assert.match(
    getAuthErrorMessage({ code: GOOGLE_POPUP_COMPLETION_TIMEOUT_CODE }, { provider: "google" }),
    /did not return to MENRO/i,
  );
  assert.equal(
    getAuthErrorMessage({ code: "auth/invalid-credential" }),
    "Invalid email or password."
  );
  assert.equal(
    getAuthErrorMessage({ code: "BACKEND_UNAVAILABLE" }),
    "Unable to connect. Please check your connection and try again."
  );
  assert.match(
    getAuthErrorMessage({ code: "BACKEND_UNAUTHORIZED", status: 401 }),
    /could not verify/i
  );
  assert.match(
    getAuthErrorMessage({ code: "BACKEND_FORBIDDEN", status: 403, message: "User account is inactive." }),
    /inactive/i
  );
  assert.equal(
    getAuthErrorMessage({ code: "BACKEND_SERVER_ERROR", status: 500 }),
    "Unable to connect. Please check your connection and try again."
  );
});

test("only confirmed offline failures claim no internet connection", () => {
  for (const online of [true, undefined]) assert.equal(getAuthErrorMessage({ code: "auth/network-request-failed" }, { online }), "Unable to connect. Please check your connection and try again.");
  assert.equal(getAuthErrorMessage({ code: "auth/network-request-failed" }, { online: false }), "No internet connection. Please check your connection and try again.");
  assert.equal(getAuthErrorMessage({ code: "auth/invalid-credential" }, { online: false }), "Invalid email or password.");
});

test("verification action errors are safe and actionable", () => {
  assert.match(
    getVerificationErrorMessage({ code: "auth/expired-action-code" }),
    /expired.*request a new verification email/i,
  );
  assert.doesNotMatch(
    getVerificationErrorMessage({ code: "auth/internal-error", message: "secret details" }),
    /secret details|FirebaseError/i,
  );
});

test("unverified participants see the sign-in verification reminder", () => {
  assert.equal(
    getAuthErrorMessage({ code: "BACKEND_FORBIDDEN", status: 403, message: "Please verify your email address before continuing." }),
    "Please verify your email address before signing in. Check your inbox or request a new verification email.",
  );
});

test("expired and invalid verification links get distinct guidance", () => {
  assert.equal(getVerificationErrorMessage({ code: "auth/expired-action-code" }),
    "This verification link has expired. Please return to Login and request a new verification email.");
  assert.match(getVerificationErrorMessage({ code: "auth/invalid-action-code" }), /invalid or has already been used/);
});
