import base from "./playwright.phase3c.config.js";

export default {
  ...base,
  testMatch: "reports-download.spec.js",
  timeout: 45_000,
  workers: 1,
  webServer: { ...base.webServer, command: "npx vite --config vite.reports-test.config.js --host 127.0.0.1 --port 5184" },
};
