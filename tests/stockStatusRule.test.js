import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  BASELINE_SOURCE, LIMITED_THRESHOLD_PERCENT, STOCK_STATUS, calculateStockStatus, estimateOperationalBaseline,
  resolveReceivedBaseline, resolveStockBaseline, stockStatusForRecord,
} from "../src/utils/stockStatus.js";

const THREE_STATUSES = ["Available", "Limited", "Out of Stock"];

test("only the three client-approved statuses exist", () => {
  assert.equal(LIMITED_THRESHOLD_PERCENT, 30);
  assert.deepEqual(STOCK_STATUS, { AVAILABLE: "Available", LIMITED: "Limited", OUT_OF_STOCK: "Out of Stock" });
  assert.deepEqual(BASELINE_SOURCE, { VERIFIED: "verified", ESTIMATED: "estimated" });
});

test("thresholds against 100 received: > 30% Available, > 0% and <= 30% Limited, 0 Out of Stock", () => {
  assert.equal(calculateStockStatus(100, 100), "Available");
  assert.equal(calculateStockStatus(31, 100), "Available");
  assert.equal(calculateStockStatus(30, 100), "Limited");
  assert.equal(calculateStockStatus(1, 100), "Limited");
  assert.equal(calculateStockStatus(0, 100), "Out of Stock");
});

test("no rounding of the percentage", () => {
  assert.equal(calculateStockStatus(2, 7), "Limited");
  assert.equal(calculateStockStatus(3, 10), "Limited");
  assert.equal(calculateStockStatus(4, 10), "Available");
  assert.equal(calculateStockStatus(301, 1000), "Available");
  assert.equal(calculateStockStatus(300, 1000), "Limited");
});

test("zero, missing or invalid current quantity is Out of Stock", () => {
  for (const current of [0, null, undefined, "", -5, "abc"]) {
    assert.equal(calculateStockStatus(current, 100), "Out of Stock");
    assert.equal(calculateStockStatus(current, null), "Out of Stock");
  }
});

test("calculateStockStatus never returns anything but the three statuses", () => {
  for (const total of [null, undefined, 0, -1, 2.5, "x", 5, 10, 100]) {
    for (const current of [0, 1, 5, 9, 11, 100, 150]) {
      assert.ok(THREE_STATUSES.includes(calculateStockStatus(current, total)), `${current}/${total}`);
    }
  }
  assert.equal(calculateStockStatus(5, null), "Available");
  assert.equal(calculateStockStatus(11, 10), "Available");
});

test("resolveReceivedBaseline stays the verified historical total only", () => {
  assert.equal(resolveReceivedBaseline({ totalReceivedQuantity: 150, initialQuantity: 100, replenishmentCycle: 2 }), 150);
  assert.equal(resolveReceivedBaseline({ totalReceivedQuantity: "150" }), 150);
  assert.equal(resolveReceivedBaseline({ initialQuantity: 100, currentQuantity: 60, distributedQuantity: 40 }), 100);
  assert.equal(resolveReceivedBaseline({ initialQuantity: 100, currentQuantity: 50, replenishmentCycle: 1 }), null);
  assert.equal(resolveReceivedBaseline({ initialQuantity: 100, currentQuantity: 50, distributedQuantity: 250 }), null);
  assert.equal(resolveReceivedBaseline({ initialQuantity: 100, distributedQuantity: 100 }), null);
  assert.equal(resolveReceivedBaseline({ totalReceivedQuantity: 0 }), null);
  assert.equal(resolveReceivedBaseline({ totalReceivedQuantity: 2.5 }), null);
  assert.equal(resolveReceivedBaseline(null), null);
});

test("estimateOperationalBaseline adds current, distributed and reserved, skipping invalid counters", () => {
  assert.equal(estimateOperationalBaseline({ currentQuantity: 330, distributedQuantity: 80 }), 410);
  assert.equal(estimateOperationalBaseline({ availableQuantity: 20, distributedQuantity: 70, reservedQuantity: 10 }), 100);
  assert.equal(estimateOperationalBaseline({ currentQuantity: 40, distributedQuantity: -10, reservedQuantity: 2.5 }), 40);
  assert.equal(estimateOperationalBaseline({ currentQuantity: 0, distributedQuantity: 0 }), null);
  assert.equal(estimateOperationalBaseline({ currentQuantity: -3, distributedQuantity: 10 }), null);
  assert.equal(estimateOperationalBaseline(null), null);
});

test("resolveStockBaseline prefers a reliable verified total and labels an estimate", () => {
  assert.deepEqual(resolveStockBaseline({ currentQuantity: 30, totalReceivedQuantity: 100, distributedQuantity: 999 }), { quantity: 100, source: "verified" });
  assert.deepEqual(resolveStockBaseline({ currentQuantity: 330, initialQuantity: 10, replenishmentCycle: 3, distributedQuantity: 80 }), { quantity: 410, source: "estimated" });
  assert.deepEqual(resolveStockBaseline({ currentQuantity: 9, totalReceivedQuantity: 5, distributedQuantity: 1 }), { quantity: 10, source: "estimated" });
  assert.deepEqual(resolveStockBaseline({ currentQuantity: 0 }), { quantity: null, source: null });
});

test("legacy batches get one of the three statuses from the estimated baseline", () => {
  const restocked = stockStatusForRecord({ initialQuantity: 10, currentQuantity: 330, distributedQuantity: 80, replenishmentCycle: 2 });
  assert.equal(restocked.status, "Available");
  assert.equal(restocked.totalReceivedQuantity, null);
  assert.equal(restocked.baselineQuantity, 410);
  assert.equal(restocked.baselineSource, "estimated");
  assert.equal(stockStatusForRecord({ initialQuantity: 100, currentQuantity: 50, distributedQuantity: 250 }).status, "Limited");
  assert.equal(stockStatusForRecord({ currentQuantity: 30, distributedQuantity: 60, reservedQuantity: 10 }).status, "Limited");
  assert.equal(stockStatusForRecord({ initialQuantity: 50, currentQuantity: 40, replenishmentCycle: 2 }).status, "Available");
});

test("stockStatusForRecord shape for a verified baseline", () => {
  assert.deepEqual(stockStatusForRecord({ currentQuantity: 30, totalReceivedQuantity: 100 }), {
    status: "Limited", currentQuantity: 30, totalReceivedQuantity: 100,
    baselineQuantity: 100, baselineSource: "verified", remainingPercent: 30,
  });
});

test("zero stock is Out of Stock with or without a baseline", () => {
  assert.deepEqual(stockStatusForRecord({ currentQuantity: 0 }), {
    status: "Out of Stock", currentQuantity: 0, totalReceivedQuantity: null,
    baselineQuantity: null, baselineSource: null, remainingPercent: null,
  });
  assert.equal(stockStatusForRecord({ currentQuantity: 0, initialQuantity: 100, replenishmentCycle: 3 }).status, "Out of Stock");
  assert.equal(stockStatusForRecord(null).status, "Out of Stock");
});

// Frontend/backend consistency: the backend util is the authority, the frontend file is its port.
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const backendUtil = [process.env.MENRO_BACKEND_DIR, `${repoRoot}../menro-mpt-backend`, `${repoRoot}../menrobackend`]
  .filter(Boolean)
  .map((dir) => `${dir}/src/utils/stockStatus.util.js`)
  .find((file) => existsSync(file));

test("frontend and backend calculate identical results for the same records", { skip: backendUtil ? false : "backend checkout not found (set MENRO_BACKEND_DIR)" }, () => {
  const backend = createRequire(import.meta.url)(backendUtil);
  assert.deepEqual({ ...backend.STOCK_STATUS }, { ...STOCK_STATUS });
  assert.equal(backend.LIMITED_THRESHOLD_PERCENT, LIMITED_THRESHOLD_PERCENT);
  const counters = [undefined, null, "", 0, 1, 10, 30, 70, 100, 250, -1, 2.5, "40", "x"];
  const records = [null, {}];
  for (const current of counters) {
    for (const distributed of [undefined, 0, 70, 250, -1]) {
      records.push({ currentQuantity: current, distributedQuantity: distributed });
      records.push({ availableQuantity: current, distributedQuantity: distributed, reservedQuantity: 10, initialQuantity: 100 });
      records.push({ currentQuantity: current, distributedQuantity: distributed, initialQuantity: 100, replenishmentCycle: 2 });
      for (const initial of [undefined, null, "", 0, 5, 100, "100", 2.5, -5]) {
        records.push({ currentQuantity: current, distributedQuantity: distributed, initialQuantity: initial });
      }
      for (const total of [undefined, 0, 5, 100, 400, "150", 2.5]) {
        records.push({ currentQuantity: current, distributedQuantity: distributed, totalReceivedQuantity: total });
      }
    }
  }
  for (const record of records) {
    assert.deepEqual(stockStatusForRecord(record), backend.stockStatusForRecord(record), JSON.stringify(record));
  }
});

test("an empty current quantity falls back to the available quantity", () => {
  assert.equal(stockStatusForRecord({ currentQuantity: "", availableQuantity: 20, totalReceivedQuantity: 100 }).status, "Limited");
  assert.equal(stockStatusForRecord({ currentQuantity: "", availableQuantity: "" }).status, "Out of Stock");
});

test("an estimated total received never falls below a reliable initial received quantity", () => {
  // 100 received, 5 remaining, distribution counters missing: 5% remaining, not 100%.
  for (const record of [
    { initialQuantity: 100, currentQuantity: 5 },
    { initialQuantity: 100, currentQuantity: 5, availableQuantity: 5, distributedQuantity: null, reservedQuantity: undefined },
    { initialQuantity: 100, currentQuantity: 5, distributedQuantity: "", replenishmentCycle: 1 },
  ]) {
    const result = stockStatusForRecord(record);
    assert.equal(result.status, "Limited");
    assert.equal(result.baselineQuantity, 100);
    assert.equal(result.baselineSource, "estimated");
    assert.equal(result.remainingPercent, 5);
    assert.equal(result.totalReceivedQuantity, null);
  }
  assert.equal(estimateOperationalBaseline({ initialQuantity: 100, currentQuantity: 5 }), 100);
  assert.deepEqual(resolveStockBaseline({ initialQuantity: 100, currentQuantity: 5 }), { quantity: 100, source: "estimated" });
});

test("the initial-quantity floor keeps the exact 30% thresholds and never lowers a larger estimate", () => {
  assert.equal(stockStatusForRecord({ initialQuantity: 100, currentQuantity: 30 }).status, "Limited");
  assert.equal(stockStatusForRecord({ initialQuantity: 100, currentQuantity: 31 }).status, "Available");
  assert.equal(stockStatusForRecord({ initialQuantity: 100, currentQuantity: 0 }).status, "Out of Stock");
  assert.equal(estimateOperationalBaseline({ initialQuantity: 10, currentQuantity: 330, distributedQuantity: 80, replenishmentCycle: 2 }), 410);
  for (const initialQuantity of [0, -5, 2.5, "x", "", null, undefined]) {
    assert.equal(estimateOperationalBaseline({ initialQuantity, currentQuantity: 5 }), 5, String(initialQuantity));
  }
});
