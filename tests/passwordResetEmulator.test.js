// Emulator-only end-to-end check of the password reset workflow.
// Runs only when MENRO_INTEGRATION_TEST=true, GCLOUD_PROJECT=demo-menro-phase2 and
// FIREBASE_AUTH_EMULATOR_HOST point at a local Firebase Auth emulator.
import test from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { initializeApp, deleteApp } from "firebase/app";
import {
  connectAuthEmulator,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  verifyPasswordResetCode,
} from "firebase/auth";
import { requestPasswordReset } from "../src/services/passwordReset.js";
import { DEMO_PROJECT_ID } from "../src/config/integrationEnvironment.js";

const emulatorHost = String(process.env.FIREBASE_AUTH_EMULATOR_HOST || "");
const enabled = process.env.MENRO_INTEGRATION_TEST === "true" &&
  process.env.GCLOUD_PROJECT === DEMO_PROJECT_ID &&
  /^(127\.0\.0\.1|localhost):\d+$/.test(emulatorHost);

const emulatorUrl = `http://${emulatorHost}`;

async function resetCodesFor(email) {
  const response = await fetch(`${emulatorUrl}/emulator/v1/projects/${DEMO_PROJECT_ID}/oobCodes`);
  assert.equal(response.ok, true);
  const { oobCodes = [] } = await response.json();
  return oobCodes.filter((code) => code.email === email && code.requestType === "PASSWORD_RESET");
}

test("password reset works end to end in the Auth emulator", { skip: !enabled && "Auth emulator environment not configured" }, async () => {
  const app = initializeApp({
    apiKey: "demo-menro-key",
    authDomain: `${DEMO_PROJECT_ID}.firebaseapp.com`,
    projectId: DEMO_PROJECT_ID,
    appId: "demo-menro-app",
  }, `password-reset-${Date.now()}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });

  try {
    const email = `reset-${Date.now()}@example.com`;
    const unregistered = `missing-${Date.now()}@example.com`;
    await createUserWithEmailAndPassword(auth, email, "OldPassw0rd!");
    await signOut(auth);

    const registeredOutcome = await requestPasswordReset(auth, email.toUpperCase(), { origin: "http://localhost:5173" });
    const unregisteredOutcome = await requestPasswordReset(auth, unregistered, { origin: "http://localhost:5173" });
    assert.equal(registeredOutcome.status, "sent");
    assert.deepEqual(unregisteredOutcome, registeredOutcome, "responses must not reveal whether an account exists");
    assert.equal((await resetCodesFor(unregistered)).length, 0);

    const [resetCode] = await resetCodesFor(email);
    assert.ok(resetCode?.oobCode, "Firebase issued a password reset code");
    const link = new URL(resetCode.oobLink);
    assert.equal(link.searchParams.get("mode"), "resetPassword");
    assert.equal(link.searchParams.get("continueUrl"), "http://localhost:5173/login");

    assert.equal(await verifyPasswordResetCode(auth, resetCode.oobCode), email);
    await confirmPasswordReset(auth, resetCode.oobCode, "NewPassw0rd!");

    await assert.rejects(signInWithEmailAndPassword(auth, email, "OldPassw0rd!"), { code: /^auth\/(invalid-credential|wrong-password)$/ });
    const credential = await signInWithEmailAndPassword(auth, email, "NewPassw0rd!");
    assert.equal(credential.user.email, email);
    await signOut(auth);

    await assert.rejects(verifyPasswordResetCode(auth, resetCode.oobCode), { code: "auth/invalid-action-code" });
    await assert.rejects(confirmPasswordReset(auth, resetCode.oobCode, "Another1!"), { code: "auth/invalid-action-code" });
    await assert.rejects(verifyPasswordResetCode(auth, "not-a-real-code"), { code: "auth/invalid-action-code" });
  } finally {
    await signOut(auth).catch(() => {});
    await deleteApp(app);
  }
});
