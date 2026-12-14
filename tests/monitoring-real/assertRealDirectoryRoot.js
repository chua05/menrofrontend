import assert from "node:assert/strict";
import { lstatSync, realpathSync } from "node:fs";
import process from "node:process";

export function assertRealDirectoryRoot(root) {
  const previousCwd = process.cwd();
  try {
    process.chdir(root);
    const rootStat = lstatSync(".");
    assert.ok(rootStat.isDirectory() && !rootStat.isSymbolicLink(), "Acceptance root must be a real directory, not a symlink.");
    assert.equal(realpathSync("."), root, "Acceptance root must not resolve through a link.");
  } finally {
    process.chdir(previousCwd);
  }
}
