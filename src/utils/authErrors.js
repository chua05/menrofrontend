import { GOOGLE_IN_APP_BROWSER_MESSAGE } from "./inAppBrowser.js";
import { GOOGLE_POPUP_COMPLETION_TIMEOUT_CODE } from "./googlePopupRecovery.js";

const FIREBASE_MESSAGES = {
  "auth/invalid-credential": "Invalid email or password.",
  "auth/user-not-found": "Account not found.",
  "auth/wrong-password": "Incorrect password.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/user-disabled": "This account has been disabled. Please contact the administrator.",
  "auth/too-many-requests": "Too many failed attempts. Please wait a while, then try again.",
  "auth/popup-blocked": "The Google sign-in window was blocked. Allow pop-ups, then try again.",
  "auth/unauthorized-domain": "Google sign-in is not enabled for this website. Please contact the administrator.",
  "auth/missing-initial-state": GOOGLE_IN_APP_BROWSER_MESSAGE,
  "auth/web-storage-unsupported": GOOGLE_IN_APP_BROWSER_MESSAGE,
  "auth/operation-not-supported-in-this-environment": GOOGLE_IN_APP_BROWSER_MESSAGE,
  [GOOGLE_POPUP_COMPLETION_TIMEOUT_CODE]: "Google sign-in did not return to MENRO. Your Google sign-in may still be completing in another browser. Return to MENRO and try again, or use your device's default browser.",
};

const GOOGLE_CANCELLATION_CODES = new Set([
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
]);

const GOOGLE_UNSUPPORTED_BROWSER_CODES = new Set([
  "auth/missing-initial-state",
  "auth/web-storage-unsupported",
  "auth/operation-not-supported-in-this-environment",
  GOOGLE_POPUP_COMPLETION_TIMEOUT_CODE,
]);

export const isGoogleCancellation = (error) =>
  GOOGLE_CANCELLATION_CODES.has(error?.code);

export const isGoogleUnsupportedBrowserError = (error) =>
  GOOGLE_UNSUPPORTED_BROWSER_CODES.has(error?.code) ||
  /disallowed_useragent/i.test(String(error?.message || ""));

export const hasNewGoogleSession = (userBeforePopup, authenticatedUser) => {
  if (!authenticatedUser?.uid || authenticatedUser.uid === userBeforePopup?.uid) {
    return false;
  }
  return authenticatedUser.providerData?.some(
    (provider) => provider.providerId === "google.com",
  ) === true;
};

export const VERIFY_EMAIL_BEFORE_SIGN_IN_MESSAGE =
  "Please verify your email address before signing in. Check your inbox or request a new verification email.";

export function getVerificationErrorMessage(error) {
  if (error?.code === "auth/expired-action-code") {
    return "This verification link has expired. Please return to Login and request a new verification email.";
  }
  if (error?.code === "auth/invalid-action-code") {
    return "This verification link is invalid or has already been used. Please return to Login and sign in, or request a new verification email.";
  }
  return "We could not verify your email right now. Check your connection and try the link again.";
}

export function getAuthErrorMessage(error, { provider = "email", online = true } = {}) {
  if (FIREBASE_MESSAGES[error?.code]) return FIREBASE_MESSAGES[error.code];

  if (["auth/network-request-failed", "BACKEND_UNAVAILABLE", "ERR_NETWORK", "BACKEND_SERVER_ERROR"].includes(error?.code) || error?.status >= 500 || error instanceof TypeError || error?.name === "AbortError") {
    return online
      ? "Unable to connect. Please check your connection and try again."
      : "No internet connection. Please check your connection and try again.";
  }

  if (error?.code === "BACKEND_UNAUTHORIZED" || error?.status === 401) {
    return "MENRO could not verify this sign-in. Please sign in again.";
  }

  if (error?.code === "BACKEND_FORBIDDEN" || error?.status === 403) {
    const message = String(error?.message || "").toLowerCase();
    if (message.includes("inactive")) {
      return "This MENRO account is inactive. Please contact the administrator.";
    }
    if (message.includes("verify your email")) {
      return VERIFY_EMAIL_BEFORE_SIGN_IN_MESSAGE;
    }
    return "This account is not authorized to access the MENRO system.";
  }

  if (error?.code === "BACKEND_RATE_LIMITED" || error?.status === 429) {
    return "Sign in is temporarily limited. Please wait and try again.";
  }

  if (error?.message && error?.code === "BACKEND_REJECTED") {
    return error.message;
  }

  return provider === "google"
    ? "Google sign-in failed. Please try again."
    : "Login failed. Please try again.";
}
