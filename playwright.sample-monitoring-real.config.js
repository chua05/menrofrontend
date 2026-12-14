import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const initialCwd = process.cwd();
const frontend = path.dirname(fileURLToPath(import.meta.url));
const configuredRoot = process.env.MENRO_MONITORING_ACCEPTANCE_ROOT;
assert.ok(configuredRoot && process.env.MENRO_SAMPLE_MONITORING_FORM_ACCEPTANCE === "true", "Run through the credential-free monitoring acceptance launcher.");
assert.ok(path.isAbsolute(configuredRoot), "Acceptance root must be absolute.");
const root = path.resolve(configuredRoot);
assert.equal(root, configuredRoot, "Acceptance root must be normalized.");
const rootStat = lstatSync(root);
assert.ok(rootStat.isDirectory() && !rootStat.isSymbolicLink(), "Acceptance root must be a real directory.");
assert.equal(realpathSync(root), root, "Acceptance root must not resolve through a link.");
process.chdir(root);
const manifestStat = lstatSync("before.json");
assert.ok(manifestStat.isFile() && !manifestStat.isSymbolicLink(), "Acceptance manifest must be a regular file.");
const snapshot = JSON.parse(readFileSync("before.json", "utf8"));
assert.equal(path.resolve(snapshot.frontend.root), frontend);
const backend = path.resolve(process.env.MENRO_MONITORING_BACKEND_WORKTREE || path.join(frontend, "..", "menro-kyla-backend"));
assert.equal(backend, path.resolve(snapshot.backend.root));
for (const key of ["GOOGLE_APPLICATION_CREDENTIALS", "FIREBASE_PRIVATE_KEY", "FIREBASE_CLIENT_EMAIL", "FIREBASE_CONFIG"]) assert.equal(process.env[key], undefined);
assert.equal(existsSync(".env"), false, "Acceptance root must not contain a local environment file.");
process.chdir(initialCwd);

const originalCwd = process.cwd();
const fixtureDirectory = mkdtempSync(path.join(os.tmpdir(), "menro-monitoring-camera-"));
const fixtureRoot = path.resolve(fixtureDirectory);
try {
  process.chdir(fixtureRoot);
  const width = 320, height = 240, chroma = Buffer.alloc(width * height / 4, 128);
  writeFileSync("owned-camera.y4m", Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F30:1 Ip A0:0 C420jpeg\n`), ...Array.from({ length: 600 }, () => Buffer.concat([Buffer.from("FRAME\n"), randomBytes(width * height), chroma, chroma]))]), { flag: "wx" });
} catch (error) {
  rmSync(fixtureRoot, { recursive: true, force: true });

  throw error;
} finally {
  process.chdir(originalCwd);
}
const video = path.join(fixtureRoot, "owned-camera.y4m");
process.once("exit", () => rmSync(fixtureRoot, { recursive: true, force: true }));
const quote = value => { assert.match(value, /^[a-zA-Z0-9:/\\._ -]+$/); return `"${value}"`; };

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: process.env.MENRO_MONITORING_ORIGINAL_PHOTO_PROPOSAL === "true" ? "sample-monitoring-original-real.spec.js" : process.env.MENRO_BROWSER_LIFECYCLES === "true" ? "sample-monitoring-lifecycles-real.spec.js" : ["first-visit", "verified-report"].includes(process.env.MENRO_BROWSER_FIXTURE_MODE) ? "sample-monitoring-first-visit-real.spec.js" : "sample-monitoring-real.spec.js",
  workers: 1,
  timeout: 90000,
  outputDir: path.join(root, "browser-results"),
  globalTeardown: "./tests/monitoring-real/teardown.js",
  use: {
    baseURL: "http://127.0.0.1:5186",
    geolocation: { latitude: 12.662301, longitude: 123.932983, accuracy: 5 },
    trace: "off",
    launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`] },
  },
  webServer: [
    { command: `node ${quote(path.join(backend, "tests/integration/phase3cBrowserServer.js"))}`, cwd: root, url: "http://127.0.0.1:5185/", reuseExistingServer: false, timeout: 60000 },
    { command: "node node_modules/vite/bin/vite.js --config vite.sample-monitoring-real.config.js --host 127.0.0.1 --port 5186", cwd: frontend, url: "http://127.0.0.1:5186", reuseExistingServer: false, timeout: 60000 },
  ],
});
