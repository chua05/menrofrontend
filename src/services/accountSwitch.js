// Account switching workflow (Phase A).
//
// Switching never authenticates on the user's behalf: it ends the current
// Firebase session cleanly and opens the existing login form. The chosen
// email travels only in router state (never in the URL, so it cannot reach
// server or proxy logs). Role and permissions are always re-fetched from the
// backend after the new sign-in.
import { normalizeRememberedEmail } from "../utils/rememberedAccounts.js";

export const ACCOUNT_SCOPED_STORAGE_PREFIXES = [
  "menro_cache_",
  "menro_temp_",
  "menro_ui_cache_",
];

const SWITCH_MODES = new Set(["switch", "add"]);

// In-memory hand-off to the login page. React Router applies navigations in a
// transition, so a route guard reacting to the sign-out can replace the
// /login entry (and its router state) before it renders. This value never
// leaves memory and is cleared by the login page or on failure.
let pendingSwitchRequest = null;

export function peekPendingSwitchRequest() {
  return pendingSwitchRequest;
}

export function clearPendingSwitchRequest() {
  pendingSwitchRequest = null;
}

async function signOutToLogin(request, { logout, navigate }) {
  pendingSwitchRequest = request;
  try {
    await logout();
  } catch (error) {
    pendingSwitchRequest = null;
    throw error;
  }
  navigate("/login", { replace: true, state: { switchAccount: request } });
}

export async function switchToAccount({ account, logout, navigate }) {
  const email = normalizeRememberedEmail(account?.email);
  await signOutToLogin({ mode: "switch", email }, { logout, navigate });
}

export async function addAnotherAccount({ logout, navigate }) {
  await signOutToLogin({ mode: "add", email: "" }, { logout, navigate });
}

export async function removeAccountFromDevice({ account, currentUid, logout, forget, navigate }) {
  if (account?.uid && account.uid === currentUid) {
    // Sign out first so the active session cannot re-add itself to the list.
    await logout();
    forget(account.uid);
    navigate("/login", { replace: true });
    return { signedOut: true };
  }
  forget(account?.uid);
  return { signedOut: false };
}

export function readSwitchAccountPrefill(state) {
  const request = state?.switchAccount;
  if (!request || typeof request !== "object" || !SWITCH_MODES.has(request.mode)) return null;
  if (request.mode === "add") return { mode: "add", email: "" };
  const email = normalizeRememberedEmail(request.email);
  return email ? { mode: "switch", email } : null;
}

export function resetAccountScopedState({ abortRequests, resetNotifications, storage } = {}) {
  abortRequests?.();
  resetNotifications?.();
  try {
    const keys = [];
    for (let index = 0; index < (storage?.length ?? 0); index += 1) {
      const key = storage.key(index);
      if (key && ACCOUNT_SCOPED_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keys.push(key);
      }
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // Blocked storage has nothing account-scoped to clear.
  }
}
