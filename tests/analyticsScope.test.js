// KPIs and charts state the period they cover, so an all-time KPI and a six-month chart are never read as the same scope.
import test from "node:test";
import assert from "node:assert/strict";
import { chartPeriodLabel, kpiPeriodLabel } from "../src/utils/analyticsScope.js";

test("KPI scope: all time without dates, otherwise the selected range", () => {
  assert.equal(kpiPeriodLabel({}), "All time");
  assert.equal(kpiPeriodLabel({ dateFrom: "2026-03-01", dateTo: "2026-03-31" }), "Mar 1, 2026 – Mar 31, 2026");
  assert.equal(kpiPeriodLabel({ dateFrom: "2026-03-01" }), "From Mar 1, 2026");
  assert.equal(kpiPeriodLabel({ dateTo: "2026-03-31" }), "Up to Mar 31, 2026");
});

test("chart scope: the first and last month the backend returned", () => {
  assert.equal(chartPeriodLabel([{ period: "Jul 2026" }, { period: "Aug 2026" }, { period: "Dec 2026" }]), "Jul 2026 – Dec 2026");
  assert.equal(chartPeriodLabel([{ period: "Mar 2026" }]), "Mar 2026");
  assert.equal(chartPeriodLabel([]), "");
  assert.equal(chartPeriodLabel(undefined), "");
});
