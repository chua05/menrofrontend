import assert from "node:assert/strict";
import test from "node:test";
import { buildInventorySearchIndex, filterInventoryRecords, indexInventoryRecords, inventoryStockStatus, stockStatusNote } from "../src/utils/inventorySearch.js";

const records = [
  { id: "a", batchReference: "BAT-2026-003", treeName: "Kalamansi", scientificName: "Citrus microcarpa", category: "Fruit Tree",
    currentQuantity: 1000, totalReceivedQuantity: 1200, status: "Available", sourceType: "Donation", dateReceived: "2026-10-12",
    storageLocation: "MENRO Nursery", description: "From the barangay council" },
  { id: "b", batchReference: "BAT-2026-004", treeName: "Narra", scientificName: "Pterocarpus indicus", category: "Other", categorySpecification: "Shade",
    currentQuantity: 20, totalReceivedQuantity: null, status: "Limited", sourceType: "Other", sourceSpecification: "Church group",
    dateReceived: "2026-09-01", storageLocation: "Other", storageLocationSpecification: "Barangay hall" },
  { id: "c", batchReference: "BAT-2026-005", treeName: "Kalamansi", scientificName: "Citrus microcarpa", category: "Fruit Tree",
    currentQuantity: 0, totalReceivedQuantity: 100, status: "Out of Stock", sourceType: "MENRO Propagation", dateReceived: "2026-08-15" },
];
const indexed = indexInventoryRecords(records);
const ids = (filters) => filterInventoryRecords(indexed, { search: "", treeName: "", status: "", ...filters }).map((r) => r.id);

test("inventory search finds batch ref, source, tree, category, quantity and dates", () => {
  assert.deepEqual(ids({ search: "BAT-2026-003" }), ["a"]);
  assert.deepEqual(ids({ search: "bat-2026" }), ["a", "b", "c"]);
  assert.deepEqual(ids({ search: "Donation" }), ["a"]);
  assert.deepEqual(ids({ search: "kalamansi" }), ["a", "c"]);
  assert.deepEqual(ids({ search: "2026-10-12" }), ["a"]);
  assert.deepEqual(ids({ search: "Oct 12, 2026" }), ["a"]);
  assert.deepEqual(ids({ search: "October 12 2026" }), ["a"]);
  assert.deepEqual(ids({ search: "10/12/2026" }), ["a"]);
  assert.deepEqual(ids({ search: "1,000" }), ["a"]);
  assert.deepEqual(ids({ search: "1000" }), ["a"]);
  assert.deepEqual(ids({ search: "fruit tree" }), ["a", "c"]);
  assert.deepEqual(ids({ search: "shade" }), ["b"]);
  assert.deepEqual(ids({ search: "church group" }), ["b"]);
  assert.deepEqual(ids({ search: "  KALAMANSI   donation " }), ["a"]);
  assert.deepEqual(ids({ search: "needs review" }), []);
  assert.deepEqual(ids({ search: "limited" }), ["b"]);
  assert.deepEqual(ids({ search: "out of stock" }), ["c"]);
  assert.deepEqual(ids({ search: "mango" }), []);
});

test("search works together with tree name and status filters", () => {
  assert.deepEqual(ids({ search: "kalamansi", status: "Out of Stock" }), ["c"]);
  assert.deepEqual(ids({ treeName: "Kalamansi", search: "donation" }), ["a"]);
  assert.deepEqual(ids({ status: "Needs Review" }), []);
  assert.deepEqual(ids({ status: "Limited" }), ["b"]);
  assert.deepEqual(ids({}), ["a", "b", "c"]);
});

test("the index is built once per record and is already normalised", () => {
  const index = buildInventorySearchIndex(records[0]);
  assert.equal(index, index.toLowerCase());
  assert.equal(indexed[0].index, index);
  assert.equal(indexed[0].record, records[0]);
});

test("inventoryStockStatus prefers the server status and falls back to the shared rule", () => {
  assert.equal(inventoryStockStatus({ stockStatus: "Limited", currentQuantity: 90, totalReceivedQuantity: 100 }).status, "Limited");
  assert.equal(inventoryStockStatus({ currentQuantity: 30, totalReceivedQuantity: 100 }).status, "Limited");
  assert.equal(inventoryStockStatus({ currentQuantity: 31, totalReceivedQuantity: 100 }).status, "Available");
  assert.equal(inventoryStockStatus({ currentQuantity: 0, totalReceivedQuantity: 100 }).status, "Out of Stock");
  assert.equal(inventoryStockStatus({ stockStatus: "Available", currentQuantity: 50, totalReceivedQuantity: 100, remainingStockPercent: 50 }).remainingPercent, 50);
});

test("a legacy batch with 100 initially received, 5 left and no counters shows Limited with an estimated note", () => {
  const legacy = inventoryStockStatus({ initialQuantity: 100, currentQuantity: 5 });
  assert.equal(legacy.status, "Limited");
  assert.equal(legacy.baselineQuantity, 100);
  assert.equal(legacy.baselineSource, "estimated");
  assert.equal(stockStatusNote({ ...legacy, remainingStockPercent: legacy.remainingPercent }), "5% of an estimated 100 remaining");
});

test("legacy batches use the estimated baseline and never show Needs Review", () => {
  const legacy = inventoryStockStatus({ currentQuantity: 40, initialQuantity: 50, replenishmentCycle: 2, distributedQuantity: 60, stockStatus: "Available manual" });
  assert.equal(legacy.status, "Available");
  assert.equal(legacy.totalReceivedQuantity, null);
  assert.equal(legacy.baselineQuantity, 100);
  assert.equal(legacy.baselineSource, "estimated");
  assert.equal(legacy.baselineIssue, undefined);
  // A stale stored "Needs Review" is not a status any more; the quantities decide.
  const stale = inventoryStockStatus({ stockStatus: "Needs Review", status: "Needs Review", currentQuantity: 20, distributedQuantity: 80 });
  assert.equal(stale.status, "Limited");
  const server = inventoryStockStatus({ stockStatus: "Limited", currentQuantity: 20, totalReceivedQuantity: null,
    remainingStockPercent: 20, stockBaselineQuantity: 100, stockBaselineSource: "estimated" });
  assert.equal(server.baselineQuantity, 100);
  assert.equal(server.baselineSource, "estimated");
  assert.equal(server.totalReceivedQuantity, null);
});

test("stock status note distinguishes received totals from estimates and never mentions Needs Review", async () => {
  const { stockStatusNote } = await import("../src/utils/inventorySearch.js");
  assert.equal(stockStatusNote({ status: "Out of Stock", totalReceivedQuantity: null, remainingStockPercent: null }), "");
  assert.equal(stockStatusNote({ status: "Limited", totalReceivedQuantity: 1000, baselineQuantity: 1000, baselineSource: "verified", remainingStockPercent: 30 }), "30% of 1,000 received remaining");
  assert.equal(stockStatusNote({ status: "Available", totalReceivedQuantity: 1200, remainingStockPercent: 83.3333 }), "83.3% of 1,200 received remaining");
  assert.equal(stockStatusNote({ status: "Out of Stock", totalReceivedQuantity: 100, remainingStockPercent: 0 }), "0% of 100 received remaining");
  assert.equal(stockStatusNote({ status: "Limited", totalReceivedQuantity: null, baselineQuantity: 40, baselineSource: "estimated", remainingStockPercent: 20 }),
    "20% of an estimated 40 remaining");
  for (const status of ["Available", "Limited", "Out of Stock"]) {
    assert.doesNotMatch(stockStatusNote({ status, totalReceivedQuantity: null, remainingStockPercent: null }), /review|missing|invalid/i);
  }
});

test("stock status note never rounds an Available batch down to read as 30% or less", async () => {
  const { stockStatusNote } = await import("../src/utils/inventorySearch.js");
  assert.equal(stockStatusNote({ status: "Available", totalReceivedQuantity: 10000, remainingStockPercent: 30.01 }), "30.01% of 10,000 received remaining");
  assert.equal(stockStatusNote({ status: "Available", totalReceivedQuantity: 100000, remainingStockPercent: 30.001 }), "30.001% of 100,000 received remaining");
  assert.equal(stockStatusNote({ status: "Limited", totalReceivedQuantity: 1000, remainingStockPercent: 30 }), "30% of 1,000 received remaining");
  assert.equal(stockStatusNote({ status: "Available", totalReceivedQuantity: 1000, remainingStockPercent: 30.5 }), "30.5% of 1,000 received remaining");
});
