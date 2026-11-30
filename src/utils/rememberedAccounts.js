// Remembered accounts for the Switch Account dialog.
//
// SECURITY: this list is deliberately NOT an authentication store. It holds
// only non-secret identifiers so the dialog can show who previously signed in
// on this browser. It never contains passwords, Firebase ID tokens, refresh
// tokens, roles, or permissions. Switching to an account always requires a
// normal Firebase sign-in followed by backend verification (/auth/verify).

export const REMEMBERED_ACCOUNTS_KEY = "menro_remembered_accounts_v1";
export const REMEMBERED_ACCOUNTS_EVENT = "menro:remembered-accounts-changed";
export const MAX_REMEMBERED_ACCOUNTS = 8;
export const MAX_PHOTO_URL_LENGTH = 2048;
export const MAX_DATA_PHOTO_URL_LENGTH = 4096;

const STORAGE_VERSION = 1;
const MAX_UID_LENGTH = 128;
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 120;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATA_IMAGE_PATTERN = /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i;

export function normalizeRememberedEmail(value) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  return email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email) ? email : "";
}

function sanitizePhotoURL(value) {
  if (typeof value !== "string") return "";
  const photoURL = value.trim();
  if (/^https?:\/\//i.test(photoURL)) {
    return photoURL.length <= MAX_PHOTO_URL_LENGTH ? photoURL : "";
  }
  // Profile photos may be stored as data URLs; only small raster images are kept.
  if (photoURL.length <= MAX_DATA_PHOTO_URL_LENGTH && DATA_IMAGE_PATTERN.test(photoURL)) {
    return photoURL;
  }
  return "";
}

function sanitizeAccount(value) {
  if (!value || typeof value !== "object") return null;
  const uid = typeof value.uid === "string" ? value.uid.trim() : "";
  const email = normalizeRememberedEmail(value.email);
  if (!uid || uid.length > MAX_UID_LENGTH || !email) return null;
  const rawName = typeof value.displayName === "string" ? value.displayName : value.fullName;
  const displayName = typeof rawName === "string" ? rawName.trim().slice(0, MAX_NAME_LENGTH) : "";
  const lastUsedAt = Number.isFinite(value.lastUsedAt) ? value.lastUsedAt : 0;
  return { uid, displayName, email, photoURL: sanitizePhotoURL(value.photoURL), lastUsedAt };
}

const byMostRecent = (left, right) => right.lastUsedAt - left.lastUsedAt;

export function readRememberedAccounts(storage) {
  let raw;
  try {
    raw = storage?.getItem(REMEMBERED_ACCOUNTS_KEY) ?? null;
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.version !== STORAGE_VERSION || !Array.isArray(parsed.accounts)) return [];
    const seen = new Set();
    return parsed.accounts
      .map(sanitizeAccount)
      .filter((account) => {
        if (!account || seen.has(account.uid) || seen.has(account.email)) return false;
        seen.add(account.uid);
        seen.add(account.email);
        return true;
      })
      .sort(byMostRecent)
      .slice(0, MAX_REMEMBERED_ACCOUNTS);
  } catch {
    return [];
  }
}

function writeAccounts(storage, accounts) {
  try {
    if (accounts.length === 0) {
      storage?.removeItem(REMEMBERED_ACCOUNTS_KEY);
    } else {
      storage?.setItem(
        REMEMBERED_ACCOUNTS_KEY,
        JSON.stringify({ version: STORAGE_VERSION, accounts }),
      );
    }
  } catch {
    // Storage may be blocked or full; the list is a convenience only.
  }
  return accounts;
}

export function rememberAccount(storage, user, { now = Date.now() } = {}) {
  const account = sanitizeAccount({
    uid: user?.uid,
    email: user?.email,
    displayName: user?.fullName || user?.displayName || "",
    photoURL: user?.photoURL,
    lastUsedAt: now,
  });
  if (!account) return readRememberedAccounts(storage);
  const others = readRememberedAccounts(storage).filter(
    (existing) => existing.uid !== account.uid && existing.email !== account.email,
  );
  return writeAccounts(storage, [account, ...others].sort(byMostRecent).slice(0, MAX_REMEMBERED_ACCOUNTS));
}

export function forgetAccount(storage, uid) {
  const accounts = readRememberedAccounts(storage);
  const remaining = accounts.filter((account) => account.uid !== uid);
  if (remaining.length === accounts.length) return accounts;
  return writeAccounts(storage, remaining);
}

export function orderAccountsForDisplay(accounts, currentUid) {
  const list = (accounts || []).map((account) => ({
    ...account,
    isCurrent: Boolean(currentUid) && account.uid === currentUid,
  }));
  return list.sort((left, right) => {
    if (left.isCurrent !== right.isCurrent) return left.isCurrent ? -1 : 1;
    return (right.lastUsedAt || 0) - (left.lastUsedAt || 0);
  });
}
