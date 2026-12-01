// One survival-rate format (two decimals) and one Monitoring Coverage presentation for every page.
import test from "node:test";
import assert from "node:assert/strict";
import { coverageView, formatRate, sampleTreesContext } from "../src/utils/survivalFormat.js";

test("rates always show two decimals; unknown is a dash, a genuine zero is 0.00%", () => {
  assert.equal(formatRate(68.333), "68.33%");
  assert.equal(formatRate(90), "90.00%");
  assert.equal(formatRate(0), "0.00%");
  assert.equal(formatRate(100), "100.00%");
  assert.equal(formatRate(null), "—");
  assert.equal(formatRate(undefined), "—");
  assert.equal(formatRate("x"), "—");
});

test("coverage: N/A without eligible plantings, 0.00% when none of them is monitored, missing data is unavailable", () => {
  assert.deepEqual(coverageView({ eligiblePlantings: 12, monitoredPlantings: 1, rate: 8.33 }),
    { value: "8.33%", note: "1 of 12 eligible planting records", available: true });
  assert.deepEqual(coverageView({ eligiblePlantings: 4, monitoredPlantings: 0, rate: 0 }),
    { value: "0.00%", note: "0 of 4 eligible planting records", available: true });
  assert.deepEqual(coverageView({ eligiblePlantings: 0, monitoredPlantings: 0, rate: null }),
    { value: "N/A", note: "No planting records are due for monitoring yet", available: true });
  assert.deepEqual(coverageView(undefined), { value: "—", note: "Coverage data unavailable", available: false });
});

test("sample context names the trees behind the rate", () => {
  assert.equal(sampleTreesContext({ survivingSampleTrees: 9, assessedSampleTrees: 10 }), "9 of 10 assessed sample trees alive");
  assert.equal(sampleTreesContext({ survivingSampleTrees: 1, assessedSampleTrees: 1 }, "own"), "1 of 1 assessed sample tree alive in your approved visits");
  assert.equal(sampleTreesContext({ totalSampleTrees: 10 }), "10 sample trees", "older responses without the counts");
});
