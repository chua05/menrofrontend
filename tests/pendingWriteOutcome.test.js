import assert from "node:assert/strict";
import test from "node:test";
import { createAuthRequestScope, isAccountSessionEnded } from "../src/services/authRequestScope.js";
import { pendingWriteOutcome } from "../src/utils/pendingWriteOutcome.js";
import { RequestTimeoutError } from "../src/utils/requestTimeout.js";

function accountEndedError() {
  const scope = createAuthRequestScope();
  let uid = "a";
  const request = scope.begin(() => uid);
  uid = "b";
  try { request.assertActive(); } catch (error) { return error; }
  throw new Error("expected the account check to fail");
}

test("the account-ended error is recognisable but still an AbortError", () => {
  const error = accountEndedError();
  assert.equal(error.name, "AbortError");
  assert.equal(isAccountSessionEnded(error), true);
  const scope = createAuthRequestScope();
  const signal = scope.current();
  scope.abortAll();
  assert.equal(isAccountSessionEnded(signal.reason), true);
  assert.equal(isAccountSessionEnded(new DOMException("x", "AbortError")), false);
  assert.equal(isAccountSessionEnded(null), false);
});

test("an account switch leaves the pending record untouched", () => {
  assert.equal(pendingWriteOutcome(accountEndedError()), "keep");
});

test("an ambiguous write is recorded as pending", () => {
  assert.equal(pendingWriteOutcome(new RequestTimeoutError("t", { ambiguous: true })), "pending");
});

test("a definitive server answer is a rejection", () => {
  assert.equal(pendingWriteOutcome(Object.assign(new Error("bad"), { status: 409 })), "rejected");
  assert.equal(pendingWriteOutcome(new RequestTimeoutError("read", { ambiguous: false })), "rejected");
});

test("an account-ended abort is never treated as an ambiguous write", async () => {
  const { isAmbiguousWriteFailure } = await import("../src/utils/requestTimeout.js");
  assert.equal(isAmbiguousWriteFailure(accountEndedError()), false);
});
