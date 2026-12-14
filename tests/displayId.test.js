import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { formatDisplayId } from "../src/utils/displayId.js";

test("recognizes established year-based and alphanumeric display IDs", () => {
  assert.equal(formatDisplayId("req", "REQ-2026-001"), "REQ-2026-001");
  assert.equal(formatDisplayId("site", "site-2026-12345"), "SITE-2026-12345");
  assert.equal(formatDisplayId("rpt", "rpt-ab12c"), "RPT-AB12C");
});

test("treats unusual display prefixes as literal text", () => {
  assert.equal(formatDisplayId("A+", "A+-2026-123"), "A+-2026-123");
  const unrelated = formatDisplayId("A+", "AA-2026-123");
  assert.notEqual(unrelated, "AA-2026-123");
  assert.match(unrelated, /^A\+-[A-Z0-9]{7}$/);

  assert.equal(formatDisplayId(".*", ".*-2026-123"), ".*-2026-123");
  assert.notEqual(formatDisplayId(".*", "other-2026-123"), "other-2026-123");
});

test("display ID prefix validation does not construct a regular expression dynamically", () => {
  const source = readFileSync(new URL("../src/utils/displayId.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /new\s+RegExp\s*\(/);
});
