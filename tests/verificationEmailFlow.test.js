import test from "node:test";
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import {
  REGISTRATION_EMAIL_FAILED_MESSAGE,
  REGISTRATION_EMAIL_SENT_MESSAGE,
  RESEND_FAILED_MESSAGE,
  RESEND_SENT_MESSAGE,
  idTokenForSession,
  registrationConfirmationMessage,
  requestVerificationEmail,
  sendFirebaseVerificationEmail,
} from "../src/services/verificationEmail.js";

const backend = (status, body = {}) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const never = async () => { throw new Error("must not be called"); };

test("a backend-delivered email is reported as sent without a second email", async () => {
  const outcome = await requestVerificationEmail({ requestBackend: backend(200, { data: { sent: true } }), sendWithFirebase: never });
  assert.deepEqual(outcome, { status: "sent", channel: "menro", message: RESEND_SENT_MESSAGE });
  assert.equal(RESEND_SENT_MESSAGE, "A new verification email has been requested. Please check your inbox and spam folder.");
});

test("missing provider configuration falls back to Firebase's own verification email", async () => {
  let calls = 0;
  const outcome = await requestVerificationEmail({
    requestBackend: backend(503, { errors: { code: "EMAIL_PROVIDER_NOT_CONFIGURED" } }),
    sendWithFirebase: async () => { calls += 1; },
  });
  assert.equal(calls, 1);
  assert.deepEqual(outcome, { status: "sent", channel: "firebase", message: RESEND_SENT_MESSAGE });
});

test("a provider rejection or unreachable server also falls back to Firebase", async () => {
  for (const requestBackend of [backend(502, { errors: { code: "EMAIL_DELIVERY_FAILED" } }), async () => { throw new TypeError("fetch failed"); }]) {
    const outcome = await requestVerificationEmail({ requestBackend, sendWithFirebase: async () => {} });
    assert.equal(outcome.status, "sent");
    assert.equal(outcome.channel, "firebase");
  }
});

test("delivery is never reported as successful when both senders fail", async () => {
  const outcome = await requestVerificationEmail({
    requestBackend: backend(503, { errors: { code: "EMAIL_PROVIDER_NOT_CONFIGURED" } }),
    sendWithFirebase: async () => { const e = new Error("x"); e.code = "auth/internal-error"; throw e; },
  });
  assert.deepEqual(outcome, { status: "error", message: RESEND_FAILED_MESSAGE });
  assert.equal(RESEND_FAILED_MESSAGE, "We couldn't send your verification email. Please try again later or contact MENRO support.");
});

test("rate limits are respected and never bypassed through the fallback", async () => {
  const limited = await requestVerificationEmail({ requestBackend: backend(429), sendWithFirebase: never });
  assert.equal(limited.status, "rate-limited");
  const firebaseLimited = await requestVerificationEmail({
    requestBackend: backend(503, { errors: { code: "EMAIL_PROVIDER_NOT_CONFIGURED" } }),
    sendWithFirebase: async () => { const e = new Error("x"); e.code = "auth/too-many-requests"; throw e; },
  });
  assert.equal(firebaseLimited.status, "rate-limited");
});

test("an already verified account is reported, and auth rejections do not fall back", async () => {
  const verified = await requestVerificationEmail({ requestBackend: backend(200, { data: { alreadyVerified: true } }), sendWithFirebase: never });
  assert.equal(verified.status, "already-verified");
  const rejected = await requestVerificationEmail({ requestBackend: backend(401), sendWithFirebase: never });
  assert.equal(rejected.status, "error");
});

test("Firebase verification email returns to the MENRO login page and retries without an unauthorized continue URL", async () => {
  const calls = [];
  const send = async (user, settings) => {
    calls.push(settings);
    if (settings) { const e = new Error("x"); e.code = "auth/unauthorized-continue-uri"; throw e; }
  };
  await sendFirebaseVerificationEmail({ uid: "u" }, { origin: "https://menro.example", send });
  assert.deepEqual(calls, [{ url: "https://menro.example/login", handleCodeInApp: false }, undefined]);
});

test("registration confirmation never claims delivery that did not happen", () => {
  assert.equal(registrationConfirmationMessage(true), REGISTRATION_EMAIL_SENT_MESSAGE);
  assert.equal(REGISTRATION_EMAIL_SENT_MESSAGE, "Your account has been created successfully. Please check your email and verify your account before signing in.");
  assert.equal(registrationConfirmationMessage(false), REGISTRATION_EMAIL_FAILED_MESSAGE);
  assert.equal(REGISTRATION_EMAIL_FAILED_MESSAGE, "Your account has been created successfully, but we couldn't send the verification email. Proceed to Login and select Resend verification email to try again.");
});

const tokenWith = (emailVerified) => `h.${Buffer.from(JSON.stringify({ email_verified: emailVerified })).toString("base64url")}.s`;
const fakeUser = ({ userVerified, tokenVerified, reloadTo, reloadFails = false }) => {
  const calls = { forced: [], reloads: 0 };
  const user = {
    emailVerified: userVerified,
    providerData: [{ providerId: "password" }],
    async reload() { calls.reloads += 1; if (reloadFails) throw new Error("offline"); if (reloadTo !== undefined) this.emailVerified = reloadTo; },
    async getIdToken(force) { calls.forced.push(force === true); return force ? tokenWith(true) : tokenWith(tokenVerified); },
    async getIdTokenResult() { return { token: tokenWith(tokenVerified), claims: { email_verified: tokenVerified } }; },
  };
  return { user, calls };
};

test("a restored session refreshes a stale unverified token once the email is verified", async () => {
  const { user, calls } = fakeUser({ userVerified: false, tokenVerified: false, reloadTo: true });
  assert.equal(await idTokenForSession(user), tokenWith(true));
  assert.deepEqual(calls.forced, [true]);
});

test("a stale token is refreshed even when Firebase already reloaded the user at startup", async () => {
  const { user, calls } = fakeUser({ userVerified: true, tokenVerified: false, reloadTo: true });
  assert.equal(await idTokenForSession(user), tokenWith(true));
  assert.deepEqual(calls.forced, [true]);
});

test("an unverified account keeps its cached token and is not force-refreshed", async () => {
  const { user, calls } = fakeUser({ userVerified: false, tokenVerified: false, reloadTo: false });
  assert.equal(await idTokenForSession(user), tokenWith(false));
  assert.deepEqual(calls.forced, []);
});

test("verified and Google sessions keep the cached token without reloading", async () => {
  const verified = fakeUser({ userVerified: true, tokenVerified: true });
  assert.equal(await idTokenForSession(verified.user), tokenWith(true));
  assert.equal(verified.calls.reloads, 0);
  assert.deepEqual(verified.calls.forced, []);
  const google = fakeUser({ userVerified: false, tokenVerified: false });
  google.user.providerData = [{ providerId: "google.com" }];
  await idTokenForSession(google.user);
  assert.equal(google.calls.reloads, 0);
  assert.deepEqual(google.calls.forced, [false]);
});

test("a reload failure still returns the cached token", async () => {
  const { user } = fakeUser({ userVerified: false, tokenVerified: false, reloadFails: true });
  assert.equal(await idTokenForSession(user), tokenWith(false));
});

test("a gateway error without an email failure code does not send a second email", async () => {
  for (const status of [502, 504, 500]) {
    let calls = 0;
    const outcome = await requestVerificationEmail({ requestBackend: backend(status, {}), sendWithFirebase: async () => { calls += 1; } });
    assert.equal(outcome.status, "error");
    assert.equal(calls, 0);
  }
});
