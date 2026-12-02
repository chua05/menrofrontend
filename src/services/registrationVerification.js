import { deleteApp, initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  inMemoryPersistence,
  initializeAuth,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import app from "../firebase/config";
import { validateFrontendIntegrationEnvironment } from "../config/integrationEnvironment";
import { sendFirebaseVerificationEmail } from "./verificationEmail";

// Used only when the MENRO email service could not send the verification email
// at registration. A separate, in-memory Firebase app signs in just long enough
// to ask Firebase to send its own verification email, then signs out. The
// visible session, saved accounts and AuthContext are never touched, and the
// unverified participant still cannot use any protected MENRO page.
export async function sendRegistrationVerificationEmail({ email, password }) {
  let helperApp = null;
  try {
    helperApp = initializeApp(app.options, `menro-registration-verification-${Date.now()}`);
    const helperAuth = initializeAuth(helperApp, { persistence: inMemoryPersistence });
    const integration = validateFrontendIntegrationEnvironment(import.meta.env);
    if (integration.integration) {
      connectAuthEmulator(helperAuth, integration.authEmulatorUrl, { disableWarnings: true });
    }
    const credential = await signInWithEmailAndPassword(helperAuth, email, password);
    try {
      if (credential.user.emailVerified) return true;
      await sendFirebaseVerificationEmail(credential.user);
      return true;
    } finally {
      await signOut(helperAuth).catch(() => {});
    }
  } catch (error) {
    console.error("Registration verification email fallback failed:", error?.code || error?.message);
    return false;
  } finally {
    if (helperApp) await deleteApp(helperApp).catch(() => {});
  }
}
