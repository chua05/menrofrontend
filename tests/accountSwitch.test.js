import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCOUNT_SCOPED_STORAGE_PREFIXES,
  addAnotherAccount,
  clearPendingSwitchRequest,
  peekPendingSwitchRequest,
  readSwitchAccountPrefill,
  removeAccountFromDevice,
  resetAccountScopedState,
  switchToAccount,
} from "../src/services/accountSwitch.js";
import { createAuthRequestScope } from "../src/services/authRequestScope.js";

function recorder() {
  const calls = [];
  return {
    calls,
    logout: async () => { calls.push(["logout"]); },
    navigate: (path, options) => { calls.push(["navigate", path, options]); },
    forget: (uid) => { calls.push(["forget", uid]); },
  };
}

test("switching signs out the current session before opening login with the email prefilled", async () => {
  const r = recorder();
  await switchToAccount({
    account: { uid: "b", email: "b@example.test", displayName: "B" },
    logout: r.logout,
    navigate: r.navigate,
  });
  assert.deepEqual(r.calls, [
    ["logout"],
    ["navigate", "/login", { replace: true, state: { switchAccount: { mode: "switch", email: "b@example.test" } } }],
  ]);
});

test("switch prefill travels only in router state, never in the URL", async () => {
  const r = recorder();
  await switchToAccount({ account: { uid: "b", email: "b@example.test" }, logout: r.logout, navigate: r.navigate });
  const [, path] = r.calls.find(([name]) => name === "navigate");
  assert.equal(path.includes("@"), false);
  assert.equal(path.includes("?"), false);
});

test("the switch request is handed to the login page in memory because route guards may drop router state", async () => {
  clearPendingSwitchRequest();
  let seenDuringLogout = null;
  await switchToAccount({
    account: { uid: "b", email: "B@example.test" },
    logout: async () => { seenDuringLogout = peekPendingSwitchRequest(); },
    navigate: () => {},
  });
  assert.deepEqual(seenDuringLogout, { mode: "switch", email: "b@example.test" });
  assert.deepEqual(peekPendingSwitchRequest(), { mode: "switch", email: "b@example.test" });
  clearPendingSwitchRequest();
  assert.equal(peekPendingSwitchRequest(), null);
});

test("a failed switch leaves no pending login prefill behind", async () => {
  clearPendingSwitchRequest();
  await assert.rejects(addAnotherAccount({
    logout: async () => { throw new Error("network"); },
    navigate: () => {},
  }));
  assert.equal(peekPendingSwitchRequest(), null);
});

test("add account signs out and opens an empty login form", async () => {
  const r = recorder();
  await addAnotherAccount({ logout: r.logout, navigate: r.navigate });
  assert.deepEqual(r.calls, [
    ["logout"],
    ["navigate", "/login", { replace: true, state: { switchAccount: { mode: "add", email: "" } } }],
  ]);
});

test("a failed sign-out never opens the login form for another account", async () => {
  const r = recorder();
  await assert.rejects(switchToAccount({
    account: { uid: "b", email: "b@example.test" },
    logout: async () => { throw new Error("network"); },
    navigate: r.navigate,
  }));
  assert.equal(r.calls.length, 0);
});

test("removing another account only forgets it on this device", async () => {
  const r = recorder();
  const result = await removeAccountFromDevice({
    account: { uid: "b", email: "b@example.test" },
    currentUid: "a",
    logout: r.logout,
    forget: r.forget,
    navigate: r.navigate,
  });
  assert.deepEqual(result, { signedOut: false });
  assert.deepEqual(r.calls, [["forget", "b"]]);
});

test("removing the current account signs out first, then forgets it and opens login", async () => {
  const r = recorder();
  const result = await removeAccountFromDevice({
    account: { uid: "a", email: "a@example.test" },
    currentUid: "a",
    logout: r.logout,
    forget: r.forget,
    navigate: r.navigate,
  });
  assert.deepEqual(result, { signedOut: true });
  assert.deepEqual(r.calls, [
    ["logout"],
    ["forget", "a"],
    ["navigate", "/login", { replace: true }],
  ]);
});

test("login prefill accepts only a well-formed switch state", () => {
  assert.deepEqual(readSwitchAccountPrefill({ switchAccount: { mode: "switch", email: " B@Example.test " } }), {
    mode: "switch", email: "b@example.test",
  });
  assert.deepEqual(readSwitchAccountPrefill({ switchAccount: { mode: "add", email: "" } }), { mode: "add", email: "" });
  for (const state of [null, undefined, {}, { switchAccount: "x" }, { switchAccount: { mode: "hack", email: "a@b.co" } },
    { switchAccount: { mode: "switch", email: "not-an-email" } }, { switchAccount: { mode: "switch", email: 5 } }]) {
    assert.equal(readSwitchAccountPrefill(state), null);
  }
  assert.deepEqual(readSwitchAccountPrefill({ switchAccount: { mode: "switch", email: "x".repeat(400) + "@a.co" } }), null);
});

test("account-scoped state reset aborts requests, clears published data and cache keys", () => {
  const values = new Map([
    ["menro_cache_reports", "1"],
    ["menro_temp_draft", "1"],
    ["menro_ui_cache_x", "1"],
    ["menro_remembered_accounts_v1", "keep"],
    ["menro_settings", "keep"],
  ]);
  const storage = {
    get length() { return values.size; },
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
  };
  const calls = [];
  resetAccountScopedState({
    abortRequests: () => calls.push("abort"),
    resetNotifications: () => calls.push("notifications"),
    storage,
  });
  assert.deepEqual(calls, ["abort", "notifications"]);
  assert.deepEqual([...values.keys()].sort(), ["menro_remembered_accounts_v1", "menro_settings"]);
  assert.ok(ACCOUNT_SCOPED_STORAGE_PREFIXES.includes("menro_cache_"));
  assert.doesNotThrow(() => resetAccountScopedState({ storage: { get length() { throw new Error("blocked"); } } }));
});

test("request scope aborts in-flight requests from the previous account", () => {
  const scope = createAuthRequestScope();
  const first = scope.current();
  const linked = scope.link(first, undefined);
  assert.equal(linked.aborted, false);
  scope.abortAll();
  assert.equal(first.aborted, true);
  assert.equal(linked.aborted, true);
  assert.equal(linked.reason?.name, "AbortError");
  const second = scope.current();
  assert.notEqual(second, first);
  assert.equal(second.aborted, false);
});

test("request scope respects the caller's own abort signal", () => {
  const scope = createAuthRequestScope();
  const caller = new AbortController();
  const linked = scope.link(scope.current(), caller.signal);
  caller.abort();
  assert.equal(linked.aborted, true);
  assert.equal(scope.current().aborted, false);
});

test("request scope refuses to send a request started for a previous account", () => {
  const scope = createAuthRequestScope();
  const started = scope.current();
  scope.abortAll();
  assert.throws(() => scope.assertActive(started), { name: "AbortError" });
  assert.doesNotThrow(() => scope.assertActive(scope.current()));
});

test("an account request stays valid while the same account is signed in", () => {
  const scope = createAuthRequestScope();
  let uid = "a";
  const request = scope.begin(() => uid);
  assert.equal(request.uid, "a");
  assert.equal(request.isActive(), true);
  assert.doesNotThrow(() => request.assertActive());
});

test("an account request is refused after the session ends or the account changes", () => {
  const scope = createAuthRequestScope();
  let uid = "a";
  const ended = scope.begin(() => uid);
  scope.abortAll();
  assert.equal(ended.isActive(), false);
  assert.throws(() => ended.assertActive(), { name: "AbortError" });

  const switched = scope.begin(() => uid);
  uid = "b";
  assert.equal(switched.isActive(), false);
  assert.throws(() => switched.assertActive(), { name: "AbortError" });
});

test("an account request started before the session restored binds to the first signed-in uid", () => {
  const scope = createAuthRequestScope();
  let uid = null;
  const request = scope.begin(() => uid);
  uid = "a";
  assert.doesNotThrow(() => request.assertActive());
  assert.equal(request.uid, "a");
  uid = "b";
  assert.throws(() => request.assertActive(), { name: "AbortError" });
});
