import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertRealDirectoryRoot } from "./monitoring-real/assertRealDirectoryRoot.js";

test("Playwright config validates the current root with literal filesystem paths", () => {
  const config = readFileSync(new URL("../playwright.sample-monitoring-real.config.js", import.meta.url), "utf8");
  assert.match(config, /assertRealDirectoryRoot\(root\)/);
  assert.doesNotMatch(config, /\b(?:lstatSync|realpathSync)\(root\)/);
});

test("acceptance-root validation accepts a real directory and rejects a symlink alias", (t) => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "menro-acceptance-root-"));
  const realRoot = path.join(temporaryRoot, "real-root");
  const linkedRoot = path.join(temporaryRoot, "linked-root");
  mkdirSync(realRoot);
  try {
    symlinkSync(realRoot, linkedRoot, process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    rmSync(temporaryRoot, { recursive: true, force: true });
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`This platform does not allow creating the local symlink fixture (${error.code}).`);
      return;
    }
    throw error;
  }

  try {
    const previousCwd = process.cwd();
    assert.doesNotThrow(() => assertRealDirectoryRoot(realRoot));
    assert.equal(process.cwd(), previousCwd);
    assert.throws(() => assertRealDirectoryRoot(linkedRoot), /must be a real directory, not a symlink/);
    assert.equal(process.cwd(), previousCwd);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
