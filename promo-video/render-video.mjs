// Renders promo-video/menro-bulan-promo.mp4 from stage.html + scenes.js, and writes the matching
// voice-over script (voiceover-script.md) and subtitles (menro-bulan-promo.srt) from the same timeline.
//
//   node promo-video/render-video.mjs <path-to-ffmpeg>        full render (1920x1080, 30 fps, H.264)
//   node promo-video/render-video.mjs --stills                 key frames only, into promo-video/stills/
//
// Any ffmpeg with libx264 works, e.g. the one from `pip install imageio-ffmpeg`.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const dir = path.dirname(fileURLToPath(import.meta.url));
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(dir, "scenes.js"), "utf8"), sandbox);
const { scenes, duration, fps } = sandbox.window.PROMO;

const stamp = (s, srt = false) => {
  const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
  const pad = (v, n = 2) => String(v).padStart(n, "0");
  return srt ? `${pad(h)}:${pad(m)}:${pad(sec)},${pad(ms % 1000, 3)}` : `${pad(m)}:${pad(sec)}.${Math.floor((ms % 1000) / 100)}`;
};

function writeScript() {
  const onScreen = s => s.kind === "intro" ? "Title card: MENRO Bulan logo and tagline"
    : s.kind === "outro" ? "Closing card: \"Sign in and tap How to use on your dashboard\""
    : s.kind === "section" ? `Section card: ${s.section}`
    : `${s.section} step ${s.step}: ${s.title}. Screenshot: ${path.basename(s.image)}`;
  const words = scenes.reduce((n, s) => n + s.vo.split(/\s+/).length, 0);
  const rows = scenes.map(s => {
    const wps = (s.vo.split(/\s+/).length / (s.end - s.start)).toFixed(1);
    return `| ${stamp(s.start)} – ${stamp(s.end)} | ${onScreen(s)} | ${s.vo} | ${s.note ? `${s.note} ` : ""}(${wps} words/s) |`;
  });
  const plain = scenes.map(s => `[${stamp(s.start)}] ${s.vo}`).join("\n\n");
  fs.writeFileSync(path.join(dir, "voiceover-script.md"), `# MENRO Bulan: How to Use the App (${Math.round(duration)}-second promo)

Voice-over script for \`menro-bulan-promo.mp4\`. Every line starts at the timestamp shown and must finish
before the next one. The video is silent; record the voice-over to match, then add it in any editor
(or burn in \`menro-bulan-promo.srt\` as captions).

- **Length:** ${duration} seconds · ${words} words (about ${(words / duration * 60).toFixed(0)} words per minute: calm and clear)
- **Audience:** Participants (residents, schools, community groups) and MENRO Staff & Admin
- **Goal:** show each user what to do in the app and send them to the in-app "How to use" guide
- **Tone:** warm, local and encouraging; light background music at about 20% under the voice

## Timed script

| Time | On screen | Voice-over | Delivery notes |
|---|---|---|---|
${rows.join("\n")}

## Read-aloud version

${plain}

## Recording tips

1. Rehearse with the video playing; each line has a little room at the end, so keep a steady pace instead of rushing.
2. Record in a quiet room, about a hand's width from the microphone.
3. In your editor, place each line at its timestamp. Lines that run long can start up to 0.2 s early.
4. Keep music under the voice and let it rise for the last two seconds of the closing card.
`);
  const srt = scenes.map((s, i) => `${i + 1}\n${stamp(s.start + 0.1, true)} --> ${stamp(s.end - 0.1, true)}\n${s.vo}\n`).join("\n");
  fs.writeFileSync(path.join(dir, "menro-bulan-promo.srt"), srt);
}

async function openStage() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`${pathToFileURL(path.join(dir, "stage.html")).href}?render`);
  await page.evaluate(() => window.ready);
  return { browser, page };
}
const frame = (page, t) => page.evaluate(time => window.render(time), t);

writeScript();
const arg = process.argv[2];
if (arg === "--stills") {
  const { browser, page } = await openStage();
  fs.mkdirSync(path.join(dir, "stills"), { recursive: true });
  for (const t of (process.argv[3] ? process.argv[3].split(",").map(Number) : [1.5, 6, 9, 13, 18, 23, 27, 30.5, 34, 38, 43, 47, 52, 57])) {
    await frame(page, t);
    await page.screenshot({ path: path.join(dir, "stills", `t${String(t).replace(".", "_")}.jpg`), type: "jpeg", quality: 80 });
  }
  await browser.close();
  console.log("stills written");
} else {
  if (!arg || !fs.existsSync(arg)) throw new Error("Pass the path to an ffmpeg executable (or --stills).");
  const out = path.join(dir, "menro-bulan-promo.mp4");
  const ffmpeg = spawn(arg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((resolve, reject) => ffmpeg.on("close", code => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)))));
  const { browser, page } = await openStage();
  const total = duration * fps;
  for (let i = 0; i < total; i++) {
    await frame(page, i / fps);
    const jpg = await page.screenshot({ type: "jpeg", quality: 92 });
    if (!ffmpeg.stdin.write(jpg)) await new Promise(resolve => ffmpeg.stdin.once("drain", resolve));
    if (i % (fps * 10) === 0) console.log(`frame ${i}/${total}`);
  }
  ffmpeg.stdin.end();
  await done;
  await browser.close();
  console.log(`wrote ${out}`);
}
