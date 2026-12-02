import { auth } from "../firebase/config";
import { createAuthSessionRequest, requestWithTimeout } from "./authSessionRequest";
import { createAuthRequestScope } from "./authRequestScope";
import {
  assertFrontendIntegrationTokenAudience,
  validateFrontendIntegrationEnvironment,
} from "../config/integrationEnvironment";
import { idTokenForSession } from "./verificationEmail";
import {
  AUTH_TIMEOUT_MESSAGE,
  AUTH_TIMEOUT_MS,
  RequestTimeoutError,
  fetchJsonWithDeadline,
  withDeadline,
} from "../utils/requestTimeout";

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/$/, "");
const integration = validateFrontendIntegrationEnvironment(import.meta.env);
const localApiUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(?::|\/|$)/i.test(
  configuredApiUrl || "",
);

export const API_BASE_URL =
  integration.integration
    ? integration.apiUrl
    : import.meta.env.PROD && (!configuredApiUrl || localApiUrl)
    ? "https://menrobk-1.onrender.com/api"
    : configuredApiUrl || "http://localhost:5000/api";

export class MenroApiError extends Error {
  constructor(message, { code = "BACKEND_ERROR", status = 0, cause } = {}) {
    super(message, { cause });
    this.name = "MenroApiError";
    this.code = code;
    this.status = status;
  }
}

const wait = (milliseconds) =>
  new Promise((resolve) => window.setTimeout(resolve, milliseconds));

const backendErrorCode = (status) => {
  if (status === 401) return "BACKEND_UNAUTHORIZED";
  if (status === 403) return "BACKEND_FORBIDDEN";
  if (status === 429) return "BACKEND_RATE_LIMITED";
  if (status >= 500) return "BACKEND_SERVER_ERROR";
  return "BACKEND_REJECTED";
};

// Long enough for a sleeping server to wake up, short enough that sign-in
// reports an unresponsive server instead of staying on "Continuing...".
const SESSION_VERIFY_TIMEOUT_MS = 60000;

async function verifyBackendSession(firebaseUser, signal) {
  const token = await idTokenForSession(firebaseUser);
  assertFrontendIntegrationTokenAudience(token, integration);
  let response;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(`${API_BASE_URL}/auth/verify`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: "{}",
        signal,
      });
      break;
    } catch (error) {
      if (signal.aborted) throw error;
      if (attempt === 0 && navigator.onLine !== false) {
        await wait(750);
        continue;
      }
      throw new MenroApiError(
        "The MENRO server could not be reached.",
        { code: "BACKEND_UNAVAILABLE", cause: error }
      );
    }
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new MenroApiError(
      payload?.message || "MENRO authentication was rejected.",
      { code: backendErrorCode(response.status), status: response.status }
    );
  }
  if (!payload?.data) {
    throw new MenroApiError("The MENRO server returned an invalid authentication response.");
  }
  return payload.data;
}

const requestBackendSession = firebaseUser => requestWithTimeout(
  signal => verifyBackendSession(firebaseUser, signal),
  {
    timeoutMs: SESSION_VERIFY_TIMEOUT_MS,
    timeoutError: () => new MenroApiError(
      "The MENRO server could not be reached.",
      { code: "BACKEND_UNAVAILABLE" }
    ),
  }
);

const authSessionRequest = createAuthSessionRequest(requestBackendSession);

export async function verifyMenroSession(firebaseUser = auth.currentUser) {
  if (!firebaseUser) {
    throw new MenroApiError(
      "Firebase authentication is required.", {
        code: "FIREBASE_SESSION_MISSING",
        status: 401,
      }
    );
  }

  return authSessionRequest.verify(firebaseUser);
}

export function resetMenroSessionRequest() {
  authSessionRequest.reset();
}

const requestScope = createAuthRequestScope();

// Aborts every in-flight authenticated request and refuses ones not yet sent.
// Called whenever the signed-in account ends (logout / switch / add account).
export function abortAuthenticatedRequests() {
  requestScope.abortAll();
}

// Raw fetch helpers that read their own tokens call this when a request
// starts and `assertActive()` before a retry and before using the response.
export function beginAccountRequest() {
  return requestScope.begin(() => auth.currentUser?.uid);
}

// Bounded: restoring the session or refreshing the ID token can stall offline.
export async function getAuthToken(forceRefresh = false) {
  return withDeadline((async () => {
    if (typeof auth.authStateReady === "function") await auth.authStateReady();
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) {
      throw new Error("Your session has expired. Please sign in again.");
    }
    const token = await firebaseUser.getIdToken(forceRefresh);
    assertFrontendIntegrationTokenAudience(token, integration);
    return token;
  })(), AUTH_TIMEOUT_MS, () => new RequestTimeoutError(AUTH_TIMEOUT_MESSAGE));
}

// Authenticated request whose sign-in, response and body share one bounded
// wait. Returns { response, body }; a stalled write rejects with an
// ambiguous RequestTimeoutError so callers reconcile before retrying.
export async function authenticatedJson(path, options = {}, { timeoutMs, forceRefresh = false, sessionSignal = requestScope.current() } = {}) {
  // Never send a request for an account that has already ended. An in-flight
  // request is not aborted here: a cut-off write would become ambiguous, and
  // its callers already reconcile by the signed-in uid.
  requestScope.assertActive(sessionSignal);
  const token = await getAuthToken(forceRefresh);
  requestScope.assertActive(sessionSignal);
  const result = await fetchJsonWithDeadline(path.startsWith("http") ? path : `${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  }, { timeoutMs });
  if (result.response.status === 401 && !forceRefresh) return authenticatedJson(path, options, { timeoutMs, forceRefresh: true, sessionSignal });
  return result;
}

export async function authenticatedFetch(path, options = {}, forceRefresh = false, sessionSignal = requestScope.current()) {
  requestScope.assertActive(sessionSignal);
  const token = await getAuthToken(forceRefresh);
  // The account may have changed while the token was being read.
  requestScope.assertActive(sessionSignal);
  const response = await fetch(path.startsWith("http") ? path : `${API_BASE_URL}${path}`, {
    ...options,
    signal: requestScope.link(sessionSignal, options.signal),
    headers: {
      ...(options.body instanceof FormData ? {} : options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status === 401 && !forceRefresh) {
    return authenticatedFetch(path, options, true, sessionSignal);
  }
  return response;
}

export async function publicApiFetch(path, options = {}) {
  return fetch(path.startsWith("http") ? path : `${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
}
