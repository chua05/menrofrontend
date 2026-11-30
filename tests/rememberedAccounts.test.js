import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_DATA_PHOTO_URL_LENGTH,
  MAX_REMEMBERED_ACCOUNTS,
  REMEMBERED_ACCOUNTS_KEY,
  forgetAccount,
  orderAccountsForDisplay,
  readRememberedAccounts,
  rememberAccount,
} from "../src/utils/rememberedAccounts.js";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

const userA = {
  uid: "uid-a",
  fullName: "Ana Admin",
  email: "Ana@Example.test",
  photoURL: "https://example.test/a.png",
  role: "admin",
  status: "active",
  contactNumber: "09170000000",
  token: "id-token-a",
  refreshToken: "refresh-a",
  accessToken: "access-a",
  password: "secret",
  stsTokenManager: { refreshToken: "refresh-a" },
};

test("remembers only non-secret identifiers of an authenticated account", () => {
  const storage = memoryStorage();
  const list = rememberAccount(storage, userA, { now: 1000 });
  assert.equal(list.length, 1);
  const stored = JSON.parse(storage.getItem(REMEMBERED_ACCOUNTS_KEY));
  assert.deepEqual(Object.keys(stored.accounts[0]).sort(), [
    "displayName", "email", "lastUsedAt", "photoURL", "uid",
  ]);
  assert.deepEqual(stored.accounts[0], {
    uid: "uid-a",
    displayName: "Ana Admin",
    email: "ana@example.test",
    photoURL: "https://example.test/a.png",
    lastUsedAt: 1000,
  });
  const raw = storage.getItem(REMEMBERED_ACCOUNTS_KEY);
  for (const secret of ["id-token-a", "refresh-a", "access-a", "secret", "admin", "0917"]) {
    assert.equal(raw.includes(secret), false, `${secret} must never be persisted`);
  }
});

test("updates an existing account by uid instead of duplicating it", () => {
  const storage = memoryStorage();
  rememberAccount(storage, userA, { now: 1000 });
  const list = rememberAccount(storage, { ...userA, fullName: "Ana Renamed" }, { now: 2000 });
  assert.equal(list.length, 1);
  assert.equal(list[0].displayName, "Ana Renamed");
  assert.equal(list[0].lastUsedAt, 2000);
});

test("dedupes by email when a uid changes for the same address", () => {
  const storage = memoryStorage();
  rememberAccount(storage, userA, { now: 1000 });
  const list = rememberAccount(storage, { ...userA, uid: "uid-a2", email: "ana@example.test" }, { now: 2000 });
  assert.deepEqual(list.map((account) => account.uid), ["uid-a2"]);
});

test("keeps accounts newest-first and caps the list size", () => {
  const storage = memoryStorage();
  for (let index = 0; index < MAX_REMEMBERED_ACCOUNTS + 3; index += 1) {
    rememberAccount(storage, { uid: `u${index}`, email: `u${index}@example.test` }, { now: index });
  }
  const list = readRememberedAccounts(storage);
  assert.equal(list.length, MAX_REMEMBERED_ACCOUNTS);
  assert.equal(list[0].uid, `u${MAX_REMEMBERED_ACCOUNTS + 2}`);
  assert.equal(list.some((account) => account.uid === "u0"), false);
});

test("removes an account without touching the others", () => {
  const storage = memoryStorage();
  rememberAccount(storage, userA, { now: 1 });
  rememberAccount(storage, { uid: "uid-b", email: "b@example.test" }, { now: 2 });
  const list = forgetAccount(storage, "uid-a");
  assert.deepEqual(list.map((account) => account.uid), ["uid-b"]);
  assert.deepEqual(readRememberedAccounts(storage).map((account) => account.uid), ["uid-b"]);
  assert.deepEqual(forgetAccount(storage, "missing").map((account) => account.uid), ["uid-b"]);
});

test("removing the last account clears the storage key", () => {
  const storage = memoryStorage();
  rememberAccount(storage, userA, { now: 1 });
  forgetAccount(storage, "uid-a");
  assert.equal(storage.getItem(REMEMBERED_ACCOUNTS_KEY), null);
});

test("corrupted or tampered storage is discarded safely", () => {
  for (const value of ["not json", "null", "[]", '{"accounts":"x"}', '{"version":99,"accounts":[]}']) {
    const storage = memoryStorage({ [REMEMBERED_ACCOUNTS_KEY]: value });
    assert.deepEqual(readRememberedAccounts(storage), []);
  }
  const tampered = memoryStorage({
    [REMEMBERED_ACCOUNTS_KEY]: JSON.stringify({
      version: 1,
      accounts: [
        { uid: "ok", email: "ok@example.test", displayName: "Ok", lastUsedAt: 5, refreshToken: "leak" },
        { uid: "", email: "blank@example.test" },
        { uid: "bad-email", email: "not-an-email" },
        { uid: { nested: true }, email: "obj@example.test" },
        "string-entry",
        { uid: "x".repeat(500), email: "long@example.test" },
      ],
    }),
  });
  const list = readRememberedAccounts(tampered);
  assert.deepEqual(list, [{ uid: "ok", displayName: "Ok", email: "ok@example.test", photoURL: "", lastUsedAt: 5 }]);
});

test("rejects unsafe or oversized profile photo URLs", () => {
  const storage = memoryStorage();
  const tinyDataUrl = `data:image/png;base64,${"A".repeat(100)}`;
  const hugeDataUrl = `data:image/jpeg;base64,${"A".repeat(MAX_DATA_PHOTO_URL_LENGTH + 1)}`;
  const cases = [
    ["javascript:alert(1)", ""],
    ["data:text/html;base64,PHNjcmlwdD4=", ""],
    [hugeDataUrl, ""],
    [tinyDataUrl, tinyDataUrl],
    ["http://example.test/a.png", "http://example.test/a.png"],
    [`https://example.test/${"a".repeat(5000)}`, ""],
  ];
  for (const [photoURL, expected] of cases) {
    const [account] = rememberAccount(storage, { uid: "p", email: "p@example.test", photoURL }, { now: 1 });
    assert.equal(account.photoURL, expected, photoURL.slice(0, 40));
  }
});

test("does not remember users without a uid or valid email", () => {
  const storage = memoryStorage();
  assert.deepEqual(rememberAccount(storage, null), []);
  assert.deepEqual(rememberAccount(storage, { uid: "x" }), []);
  assert.deepEqual(rememberAccount(storage, { email: "x@example.test" }), []);
  assert.equal(storage.getItem(REMEMBERED_ACCOUNTS_KEY), null);
});

test("storage failures never break authentication flows", () => {
  const throwing = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("quota"); },
    removeItem: () => { throw new Error("blocked"); },
  };
  assert.deepEqual(readRememberedAccounts(throwing), []);
  assert.doesNotThrow(() => rememberAccount(throwing, userA, { now: 1 }));
  assert.doesNotThrow(() => forgetAccount(throwing, "uid-a"));
  assert.deepEqual(readRememberedAccounts(undefined), []);
});

test("display order puts the current account first, then most recently used", () => {
  const accounts = [
    { uid: "b", lastUsedAt: 3 },
    { uid: "c", lastUsedAt: 2 },
    { uid: "a", lastUsedAt: 1 },
  ];
  const ordered = orderAccountsForDisplay(accounts, "a");
  assert.deepEqual(ordered.map((account) => [account.uid, account.isCurrent]), [
    ["a", true], ["b", false], ["c", false],
  ]);
  assert.deepEqual(orderAccountsForDisplay(accounts, null).map((account) => account.uid), ["b", "c", "a"]);
});
