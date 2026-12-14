import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const configPath = fileURLToPath(new URL("../playwright.phase3c-real.config.js", import.meta.url));
const importAndInspect = `
  import config from ${JSON.stringify(new URL("../playwright.phase3c-real.config.js", import.meta.url).href)};
  import { existsSync } from "node:fs";
  const videoPath = config.use.launchOptions.args.at(-1).split("=").at(-1);
  console.log(JSON.stringify({ videoPath, exists: existsSync(videoPath) }));
`;

test("Phase3C camera fixture is exclusive, temp-rooted, and cleaned on process exit", () => {
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", importAndInspect], {
    cwd: path.dirname(configPath),
    encoding: "utf8",
    env: { ...process.env, TEMP: os.tmpdir(), TMP: os.tmpdir() },
  });
  assert.equal(child.status, 0, child.stderr || "Config import failed.");
  const { videoPath, exists } = JSON.parse(child.stdout.trim());
  assert.equal(exists, true, "Config must create the camera video before Playwright starts.");
  const relative = path.relative(os.tmpdir(), videoPath);
  assert.ok(relative && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative), "Fixture must be anchored under the OS temp directory.");
  assert.equal(path.basename(videoPath), "fake-camera.y4m");
  assert.equal(existsSync(videoPath), false, "The config process must clean the randomized fixture directory on exit.");
});
