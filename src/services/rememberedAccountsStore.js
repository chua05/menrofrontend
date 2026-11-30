// Browser binding for the non-secret remembered-accounts list.
import {
  REMEMBERED_ACCOUNTS_EVENT,
  REMEMBERED_ACCOUNTS_KEY,
  forgetAccount,
  readRememberedAccounts,
  rememberAccount,
} from "../utils/rememberedAccounts";

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function announceChange() {
  window.dispatchEvent(new CustomEvent(REMEMBERED_ACCOUNTS_EVENT));
}

export function loadRememberedAccounts() {
  return readRememberedAccounts(browserStorage());
}

// Called only with a profile that the backend has just verified.
export function rememberCurrentAccount(verifiedProfile) {
  const accounts = rememberAccount(browserStorage(), verifiedProfile);
  announceChange();
  return accounts;
}

export function forgetRememberedAccount(uid) {
  const accounts = forgetAccount(browserStorage(), uid);
  announceChange();
  return accounts;
}

export function subscribeRememberedAccounts(listener) {
  const handleStorage = (event) => {
    if (event.key === null || event.key === REMEMBERED_ACCOUNTS_KEY) listener();
  };
  window.addEventListener(REMEMBERED_ACCOUNTS_EVENT, listener);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(REMEMBERED_ACCOUNTS_EVENT, listener);
    window.removeEventListener("storage", handleStorage);
  };
}
