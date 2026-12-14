import test from "node:test";
import assert from "node:assert/strict";
import { withoutObjectKey } from "../src/utils/withoutObjectKey.js";

test("withoutObjectKey removes one own enumerable key without mutating the input", () => {
  const source = { keep: "value", remove: "old" };
  const result = withoutObjectKey(source, "remove");
  assert.deepEqual(result, { keep: "value" });
  assert.deepEqual(source, { keep: "value", remove: "old" });
});

test("withoutObjectKey preserves unrelated keys when the requested key is absent", () => {
  const source = { keep: 1 };
  assert.deepEqual(withoutObjectKey(source, "missing"), source);
});

test("withoutObjectKey treats __proto__ as an ordinary own key", () => {
  const source = Object.fromEntries([["__proto__", "own data"], ["keep", 1]]);
  const result = withoutObjectKey(source, "keep");
  assert.equal(Object.hasOwn(result, "__proto__"), true);
  assert.equal(result.__proto__, "own data");
});
