import { sendPasswordResetEmail } from "firebase/auth";
import {
  buildPasswordResetActionSettings,
  getPasswordResetRequestOutcome,
  normalizeResetEmail,
  validateResetEmail,
} from "../utils/passwordReset.js";

const CONTINUE_URL_ERRORS = new Set([
  "auth/unauthorized-continue-uri",
  "auth/invalid-continue-uri",
  "auth/missing-continue-uri",
]);

// Sends a Firebase Authentication password reset email and returns an
// enumeration-safe outcome: { status: "sent" | "error", message }.
export async function requestPasswordReset(auth, rawEmail, {
  origin = globalThis.location?.origin,
  online = globalThis.navigator?.onLine !== false,
  sendResetEmail = sendPasswordResetEmail,
} = {}) {
  const validationMessage = validateResetEmail(rawEmail);
  if (validationMessage) return { status: "error", message: validationMessage };

  const email = normalizeResetEmail(rawEmail);
  const actionSettings = buildPasswordResetActionSettings(origin);
  try {
    if (!actionSettings) {
      await sendResetEmail(auth, email);
    } else {
      try {
        await sendResetEmail(auth, email, actionSettings);
      } catch (error) {
        // The continue URL is only a convenience; a domain missing from Firebase's
        // authorized domains must not block the reset email itself.
        if (!CONTINUE_URL_ERRORS.has(error?.code)) throw error;
        await sendResetEmail(auth, email);
      }
    }
    return getPasswordResetRequestOutcome(null);
  } catch (error) {
    return getPasswordResetRequestOutcome(error, { online });
  }
}
