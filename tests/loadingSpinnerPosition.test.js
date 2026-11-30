import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("src/styles/loading-indicator.css");
const rule = (source, selector) => {
  const at = source.indexOf(selector);
  assert.ok(at >= 0, `${selector} rule exists`);
  return source.slice(source.indexOf("{", at) + 1, source.indexOf("}", at));
};

test("shared indicator centres every variant", () => {
  const base = rule(css, ".menro-loading.menro-loading {");
  assert.match(base, /display:\s*grid/);
  assert.match(base, /place-items:\s*center/);
  assert.match(rule(css, ".menro-loading.menro-loading.menro-loading-inline"), /display:\s*inline-grid/);
  assert.match(read("src/components/LoadingIndicator.jsx"), /menro-loading-\$\{variant\}/);
});

test("page variant fills the content area height without fixed positioning", () => {
  const page = rule(css, ":where(.menro-loading-page)");
  assert.match(page, /min-height:\s*max\(420px,\s*calc\(100dvh - var\(--topbar-height,\s*72px\)/);
});

test("full-page screen variant centres in the viewport and AuthLoading uses it", () => {
  const screen = rule(css, ".menro-loading-screen");
  assert.match(screen, /min-height:\s*100dvh/);
  assert.match(screen, /place-items:\s*center/);
  const auth = read("src/components/AuthLoading.jsx");
  assert.match(auth, /className="menro-loading-screen"/);
  assert.match(auth, /startup-panel startup-delayed/);
  assert.match(read("src/styles/startup.css"), /\.menro-loading-screen \.startup-panel\s*\{[^}]*margin:\s*0/);
});

test("no loading CSS uses fixed positioning that could cover the sidebar or topbar", () => {
  assert.doesNotMatch(css, /position:\s*fixed/);
  assert.doesNotMatch(css, /100vw/);
});

test("Users table loading uses the shared spinner in the table area", () => {
  const users = read("src/pages/UsersPage.jsx");
  assert.match(users, /<LoadingIndicator className="ru-empty-state" message="Loading users\.\.\."/);
  assert.match(users, /import LoadingIndicator from/);
});

test("Sites loading overlay is isolated beneath the topbar", () => {
  assert.match(read("src/pages/SitesPage.jsx"), /className="planting-sites-page" style=\{\{ position: "relative", isolation: "isolate" \}\}/);
});

test("no artificial loading delays added around loading flags", () => {
  for (const file of ["src/components/LoadingIndicator.jsx", "src/components/PageLoadingState.jsx", "src/components/AuthLoading.jsx", "src/pages/UsersPage.jsx"]) {
    assert.doesNotMatch(read(file), /setTimeout[^\n]*(?:setLoading|loading)/i, file);
  }
});
