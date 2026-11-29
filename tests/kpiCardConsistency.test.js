import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const PAGES = ["DashboardPage", "EventSchedulePage", "MapVisualizationPage", "MonitoringPage", "MyRequestsPage", "PlantingPage",
  "ReforestationAnalyticsPage", "SeedlingRequestsPage", "SeedlingsPage"];
// Pages whose counts already appear in their own tabs and filters show no summary cards (UI audit S1).
const WITHOUT_KPIS = ["UsersPage"];

for (const page of PAGES) test(`${page} uses the shared KPI card`, () => {
  const source = read(`pages/${page}.jsx`);
  assert.match(source, /import KpiCard, \{ KpiGrid \} from "\.\.\/components\/KpiCard";/);
  assert.match(source, /<KpiGrid /);
  assert.doesNotMatch(source, /function KpiCard\(|-kpi-card|-kpi-icon|myr-summary-card/);
});

for (const page of WITHOUT_KPIS) test(`${page} repeats no counts in summary cards`, () => {
  assert.doesNotMatch(read(`pages/${page}.jsx`), /<KpiGrid |<KpiCard |function KpiCard\(|-kpi-card/);
});

test("KPI cards are styled in one place only", () => {
  for (const file of readdirSync(new URL("../src/styles/", import.meta.url)).filter(name => name !== "kpi-cards.css"))
    assert.doesNotMatch(read(`styles/${file}`), /\.(?:[a-z]+-)?kpi-(?:card|grid|icon|title|label|value|note|description)|\.myr-summary-/, file);
  const css = read("styles/kpi-cards.css");
  assert.match(css, /\.kpi-card \{[^}]*align-items: center;[^}]*text-align: center;/s);
});

// Color means something needs attention (UI audit S2): waiting tones are amber, problems red, everything else neutral.
const ATTENTION_TONES = ["review", "amber", "returned", "orange", "red"];
test("only attention tones color a value; every other tone is neutral", () => {
  const css = read("styles/kpi-cards.css");
  const inJsx = PAGES.flatMap(page => [...read(`pages/${page}.jsx`).matchAll(/<Kpi\w*[^>]*?\stone="(\w+)"/gs)]);
  const inData = ["pages/DashboardPage.jsx", "utils/plantingReportView.js"].flatMap(path => [...read(path).matchAll(/\btone: "(\w+)"/g)]);
  const tones = new Set([...inJsx, ...inData].map(match => match[1]));
  assert.ok(tones.size > 6);
  for (const tone of tones) assert.equal(css.includes(`.kpi-tone-${tone} .kpi-card-value`), ATTENTION_TONES.includes(tone), tone);
});
