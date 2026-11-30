const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_MIN_LENGTH = 6;

// Shown for every accepted request so the form never reveals whether an account exists.
export const PASSWORD_RESET_SENT_MESSAGE =
  "If an email/password MENRO account uses this address, a password reset link has been sent. Check your inbox and spam folder. The link expires in 1 hour.";

// Firebase errors that would reveal account existence are reported as a normal send.
const ENUMERATION_SAFE_CODES = new Set([
  "auth/user-not-found",
  "auth/invalid-credential",
  "auth/user-disabled",
]);

export const normalizeResetEmail = (value) => String(value || "").trim().toLowerCase();

export function validateResetEmail(value) {
  const email = normalizeResetEmail(value);
  if (!email) return "Please enter your email address.";
  if (!EMAIL_PATTERN.test(email)) return "Please enter a valid email address.";
  return "";
}

export function getPasswordResetRequestOutcome(error, { online = true } = {}) {
  if (!error || ENUMERATION_SAFE_CODES.has(error.code)) {
    return { status: "sent", message: PASSWORD_RESET_SENT_MESSAGE };
  }
  const fail = (message) => ({ status: "error", message });
  switch (error.code) {
    case "auth/invalid-email":
    case "auth/missing-email":
      return fail("Please enter a valid email address.");
    case "auth/too-many-requests":
      return fail("Too many password reset requests. Please wait a few minutes, then try again.");
    case "auth/network-request-failed":
      return fail(online
        ? "Unable to connect. Please check your connection and try again."
        : "No internet connection. Please check your connection and try again.");
    default:
      return fail("We could not send the password reset email right now. Please try again.");
  }
}

export function buildPasswordResetActionSettings(origin) {
  try {
    const url = new URL(String(origin || ""));
    if (!["http:", "https:"].includes(url.protocol)) return undefined;
    return { url: `${url.origin}/login`, handleCodeInApp: false };
  } catch {
    return undefined;
  }
}

export function readPasswordResetParams(searchParams) {
  const mode = searchParams.get("mode") || "";
  const oobCode = searchParams.get("oobCode") || "";
  return { mode, oobCode, valid: mode === "resetPassword" && Boolean(oobCode) };
}

export function getPasswordResetLinkError(error) {
  switch (error?.code) {
    case "auth/expired-action-code":
    case "auth/invalid-action-code":
      return "This password reset link is invalid, expired, or has already been used. Please request a new reset link.";
    case "auth/weak-password":
      return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
    case "auth/user-disabled":
      return "This account has been disabled. Please contact the administrator.";
    case "auth/user-not-found":
      return "This account is no longer available. Please contact the administrator.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes, then try again.";
    case "auth/network-request-failed":
      return "Unable to connect. Please check your connection and try again.";
    default:
      return "We could not reset your password right now. Please try again.";
  }
}

export function validateNewPassword(password, confirmPassword) {
  if (!password) return "Please enter a new password.";
  if (password.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (password !== confirmPassword) return "Passwords do not match.";
  return "";
}
