import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOfficialReportFieldErrors } from "../src/utils/officialReportFieldErrors.js";

const items = [{ inventoryId: "seedling-1" }, { inventoryId: "seedling-2" }];

test("normalizes the supported server field names to displayed form fields", () => {
  const result = normalizeOfficialReportFieldErrors({
    "field-items.seedling-2.leftoverQuantity": "Enter the final count.",
    "field-confirmationBasis": "Select a basis.",
    "field-remarks": "Add remarks.",
    photos: "Upload required photos.",
    attendance: "Choose a document.",
  }, items);
  assert.deepEqual(result, {
    "leftoverQuantity-1": "Enter the final count.",
    confirmationBasis: "Select a basis.",
    remarks: "Add remarks.",
    photos: "Upload required photos.",
    attendance: "Choose a document.",
  });
});

test("drops unknown and prototype-related backend keys", () => {
  const incoming = Object.fromEntries([
    ["__proto__", "unsafe"],
    ["constructor", "unsafe"],
    ["field-items.unknown.leftoverReason", "unknown item"],
    ["unrenderedField", "not shown by this form"],
  ]);
  assert.deepEqual(normalizeOfficialReportFieldErrors(incoming, items), {});
});

test("maps the single-item quantity error and preserves the multi-item summary", () => {
  assert.deepEqual(normalizeOfficialReportFieldErrors({ items: "Correct the quantity." }, items.slice(0, 1)), {
    "leftoverQuantity-0": "Correct the quantity.",
  });
  assert.deepEqual(normalizeOfficialReportFieldErrors({ items: "Correct the quantities." }, items), {
    items: "Correct the quantities.",
  });
});

test("accepts only bounded leftover indices", () => {
  assert.deepEqual(normalizeOfficialReportFieldErrors({
    "leftoverQuantity-1": "Enter a valid value.",
    "leftoverReason-9": "Unknown row.",
  }, items), { "leftoverQuantity-1": "Enter a valid value." });
});
