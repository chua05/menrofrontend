import { sendEmailVerification } from "firebase/auth";

export const REGISTRATION_EMAIL_SENT_MESSAGE =
  "Your account has been created successfully. Please check your email and verify your account before signing in.";
export const REGISTRATION_EMAIL_FAILED_MESSAGE =
  "Your account has been created successfully, but we couldn't send the verification email. Proceed to Login and select Resend verification email to try again.";
export const RESEND_SENT_MESSAGE =
  "A new verification email has been requested. Please check your inbox and spam folder.";
export const RESEND_FAILED_MESSAGE =
  "We couldn't send your verification email. Please try again later or contact MENRO support.";
export const RESEND_RATE_LIMITED_MESSAGE =
  "Too many verification emails were requested. Please wait a few minutes, then try again.";
export const ALREADY_VERIFIED_MESSAGE =
  "Your email address is already verified. You may now sign in to your account.";

const EMAIL_FAILURE_CODES = new Set(["EMAIL_PROVIDER_NOT_CONFIGURED", "EMAIL_DELIVERY_FAILED"]);

const CONTINUE_URL_ERRORS = new Set([
  "auth/unauthorized-continue-uri",
  "auth/invalid-continue-uri",
  "auth/missing-continue-uri",
]);

export const registrationConfirmationMessage = (verificationSent) =>
  verificationSent ? REGISTRATION_EMAIL_SENT_MESSAGE : REGISTRATION_EMAIL_FAILED_MESSAGE;

// Sends Firebase Authentication's own verification email (no extra provider or
// configuration). The link returns the participant to the MENRO login page.
export async function sendFirebaseVerificationEmail(user, {
  origin = globalThis.location?.origin,
  send = sendEmailVerification,
} = {}) {
  if (!origin) return send(user);
  try {
    return await send(user, { url: `${origin}/login`, handleCodeInApp: false });
  } catch (error) {
    // The continue URL is only a convenience; it must not block the email itself.
    if (!CONTINUE_URL_ERRORS.has(error?.code)) throw error;
    return send(user, undefined);
  }
}

// The MENRO email service is tried first. When it is not configured, rejects the
// message, or cannot be reached, Firebase's own sender is used instead, so any
// registered participant can still receive a verification link. Success is only
// reported when one of the two senders accepted the request.
export async function requestVerificationEmail({ requestBackend, sendWithFirebase }) {
  let response = null;
  try {
    response = await requestBackend();
  } catch {
    // MENRO server unreachable: fall through to Firebase's sender below.
  }

  if (response) {
    const payload = await response.json().catch(() => null);
    if (response.ok) {
      return payload?.data?.alreadyVerified
        ? { status: "already-verified", message: ALREADY_VERIFIED_MESSAGE }
        : { status: "sent", channel: "menro", message: RESEND_SENT_MESSAGE };
    }
    if (response.status === 429) return { status: "rate-limited", message: RESEND_RATE_LIMITED_MESSAGE };
    // Only an explicit email failure falls back; a gateway error may arrive after
    // the MENRO email was already sent, and a second email would confuse users.
    if (!EMAIL_FAILURE_CODES.has(payload?.errors?.code)) return { status: "error", message: RESEND_FAILED_MESSAGE };
  }

  try {
    await sendWithFirebase();
    return { status: "sent", channel: "firebase", message: RESEND_SENT_MESSAGE };
  } catch (error) {
    if (error?.code === "auth/too-many-requests") {
      return { status: "rate-limited", message: RESEND_RATE_LIMITED_MESSAGE };
    }
    console.error("Verification email fallback failed:", error?.code || error?.message);
    return { status: "error", message: RESEND_FAILED_MESSAGE };
  }
}

// An ID token issued before the participant opened the verification link still
// says the email is unverified, even after Firebase has reloaded the user object
// at startup. Decide from the token's own claim: when it is stale, reload the
// account and force a fresh token once Firebase reports the address as verified.
export async function idTokenForSession(firebaseUser) {
  const usesPassword = firebaseUser.providerData?.some((provider) => provider.providerId === "password");
  if (!usesPassword) return firebaseUser.getIdToken(false);
  const cached = await firebaseUser.getIdTokenResult(false);
  if (cached.claims?.email_verified === true) return cached.token;
  try {
    await firebaseUser.reload();
    if (firebaseUser.emailVerified === true) return firebaseUser.getIdToken(true);
  } catch {
    // Offline or transient failure: the cached token is still the best answer.
  }
  return cached.token;
}
