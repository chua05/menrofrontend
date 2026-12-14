import test from "node:test";
import assert from "node:assert/strict";
import {
  canCreateHistoricalRecords, emptyReferenceRow, emptyTreeRow, treeNameChoices, selectedTreeChoice, canViewHistoricalRecords, documentListError, formFromRecord, historicalRecordBody, initialHistoricalForm,
  siteLocation, totalTreesPlanted, validateHistoricalForm,
} from "../src/utils/historicalPlantingRecord.js";

const sites = [{ id: "site-1", siteName: "Mangrove Park", barangay: "Zone 1", latitude: "12.67", longitude: 123.87 }];
const now = new Date("2026-11-28T00:00:00+08:00");
const valid = (overrides = {}) => ({
  ...initialHistoricalForm(), plantingEventName: "2019 Coastal Planting", originalPlantingDate: "2019-06-05",
  plantingPurpose: "Reforestation / Mangrove / Riverbank / Slope", siteId: "site-1", sourceOfInformation: "MENRO 2019 report",
  treesPlanted: [{ key: "a", treeName: "Narra", quantity: "30" }, { key: "b", treeName: "Bakawan", quantity: "20" }], ...overrides,
});
const file = (name, type, size = 1000) => ({ name, type, size });

function withGlobalValue(name, value, callback) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  try { return callback(); }
  finally {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete globalThis[name];
  }
}

test("historical form row keys retain crypto.randomUUID when available", () => {
  withGlobalValue("crypto", { randomUUID: () => "uuid-row-key" }, () => {
    assert.equal(emptyTreeRow().key, "uuid-row-key");
  });
});

test("historical form row key fallbacks stay unique without crypto.randomUUID", () => {
  withGlobalValue("crypto", {}, () => withGlobalValue("Math", { ...Math, random: () => 0.5 }, () => {
    const keys = [emptyTreeRow().key, emptyReferenceRow().key, ...formFromRecord({
      treesPlanted: [{ treeName: "Narra", quantity: 1 }, { treeName: "Bakawan", quantity: 2 }],
      existingReferences: [{ type: "request", number: "REQ-1" }, { type: "distribution", number: "DIST-1" }],
    }).treesPlanted.map(row => row.key), ...formFromRecord({
      treesPlanted: [{ treeName: "Narra", quantity: 1 }],
      existingReferences: [{ type: "request", number: "REQ-2" }],
    }).existingReferences.map(row => row.key)];
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(keys.every(key => key.startsWith("historical-row-")));
  }));
});

test("only Admin creates; Admin and Staff view; Participants see no historical tab", () => {
  assert.equal(canCreateHistoricalRecords("admin"), true);
  assert.equal(canCreateHistoricalRecords("staff"), false);
  assert.deepEqual(["admin", "staff", "participant", undefined].map(canViewHistoricalRecords), [true, true, false, false]);
});

test("total trees planted sums whole-number quantities only", () => {
  assert.equal(totalTreesPlanted(valid().treesPlanted), 50);
  assert.equal(totalTreesPlanted([{ quantity: "3" }, { quantity: "1.5" }, { quantity: "" }]), 3);
});

test("barangay and coordinates are derived from the selected site", () => {
  assert.deepEqual(siteLocation(sites[0]), { barangay: "Zone 1", coordinates: "12.670000, 123.870000" });
  assert.deepEqual(siteLocation({ barangay: "Zone 2", latitude: "", longitude: null }), { barangay: "Zone 2", coordinates: "" });
  assert.deepEqual(siteLocation(null), { barangay: "", coordinates: "" });
});

test("a complete form passes; required and inconsistent fields are reported by backend field key", () => {
  assert.deepEqual(validateHistoricalForm(valid(), { sites, now }), {});
  const errors = validateHistoricalForm(valid({
    plantingEventName: " ", originalPlantingDate: "2027-01-01", plantingPurpose: "Other", siteId: "", sourceOfInformation: "",
    treesPlanted: [{ treeName: "Narra", quantity: "0" }, { treeName: "narra", quantity: "2" }],
    existingReferences: [{ type: "request", reference: "bad ref!" }],
  }), { sites, now });
  assert.deepEqual(Object.keys(errors).sort(), ["existingReferences.0", "originalPlantingDate", "plantingEventName", "plantingPurposeDetail",
    "siteId", "sourceOfInformation", "treesPlanted.0.quantity", "treesPlanted.1.treeName"].sort());
  assert.ok(validateHistoricalForm(valid({ originalPlantingDate: "2019-02-30" }), { sites, now }).originalPlantingDate);
  assert.ok(validateHistoricalForm(valid({ treesPlanted: [] }), { sites, now }).treesPlanted);
});

test("supporting files: PDF/JPEG/PNG/DOCX up to 10 MB each, no geo-tag requirement", () => {
  assert.equal(documentListError([file("a.pdf", "application/pdf"), file("b.JPG", "image/jpeg"), file("c.png", "image/png"),
    file("d.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")]), "");
  assert.match(documentListError([file("a.gif", "image/gif")]), /not a PDF/);
  assert.match(documentListError([file("a.pdf", "image/png")]), /not a PDF/);
  assert.match(documentListError([file("a.pdf", "application/pdf", 11 * 1024 * 1024)]), /10 MB/);
  assert.match(documentListError(Array.from({ length: 11 }, (_, i) => file(`${i}.pdf`, "application/pdf"))), /at most 10/);
});

test("request body is trimmed, numeric and sends no derived location", () => {
  const body = historicalRecordBody(valid({ plantingEventName: "  Event  ", organizer: " Council ", existingReferences: [{ key: "r", type: "distribution", reference: " DIST-2025-002 " }] }), "key-1");
  assert.equal(body.plantingEventName, "Event"); assert.equal(body.organizer, "Council");
  assert.deepEqual(body.treesPlanted, [{ treeName: "Narra", quantity: 30 }, { treeName: "Bakawan", quantity: 20 }]);
  assert.equal(body.totalTreesPlanted, 50); assert.equal(body.clientSubmissionId, "key-1");
  assert.deepEqual(body.existingReferences, [{ type: "distribution", reference: "DIST-2025-002" }]);
  assert.equal("plantingPurposeDetail" in body, false);
  for (const key of ["barangay", "coordinates", "recordStatus", "historicalRecordId"]) assert.equal(key in body, false);
});

import {
  HISTORICAL_STATUS, canManageHistoricalRecords, evidenceSummary, filterHistoricalRecords, formatDisplayDate,
  historicalFilterOptions, sortHistoricalRecords,
} from "../src/utils/historicalPlantingRecord.js";

const rows = [
  { id: "HPR-2026-001", historicalRecordId: "HPR-2026-001", plantingEventName: "Coastal Mangrove Planting", originalPlantingDate: "2019-06-05", barangay: "Zone 1",
    plantingSite: { id: "site-1", siteName: "Mangrove Park" }, treesPlanted: [{ treeName: "Bakawan", quantity: 20 }], recordStatus: "Recorded", recordedAt: "2026-11-01T00:00:00Z",
    supportingDocuments: [{ contentType: "image/jpeg" }, { contentType: "image/png" }, { contentType: "application/pdf" }], existingReferences: [{ type: "request", id: "r", number: "REQ-2025-004" }] },
  { id: "HPR-2026-002", historicalRecordId: "HPR-2026-002", plantingEventName: "School Greening", originalPlantingDate: "2021-01-10", barangay: "Zone 2",
    plantingSite: { id: "site-2", siteName: "Central School" }, treesPlanted: [{ treeName: "Narra", quantity: 5 }], recordStatus: "Archived", recordedAt: "2026-11-02T00:00:00Z", supportingDocuments: [] },
];

test("filters default to Recorded and combine search, year and barangay", () => {
  assert.deepEqual(filterHistoricalRecords(rows).map(row => row.id), ["HPR-2026-001"]);
  assert.deepEqual(filterHistoricalRecords(rows, { status: "All" }).map(row => row.id), ["HPR-2026-001", "HPR-2026-002"]);
  assert.deepEqual(filterHistoricalRecords(rows, { status: HISTORICAL_STATUS.ARCHIVED }).map(row => row.id), ["HPR-2026-002"]);
  assert.deepEqual(filterHistoricalRecords(rows, { status: "All", search: "narra central" }).map(row => row.id), ["HPR-2026-002"]);
  assert.deepEqual(filterHistoricalRecords(rows, { status: "All", search: "req-2025-004" }).map(row => row.id), ["HPR-2026-001"]);
  assert.deepEqual(filterHistoricalRecords(rows, { status: "All", year: "2021" }).map(row => row.id), ["HPR-2026-002"]);
  assert.deepEqual(filterHistoricalRecords(rows, { status: "All", barangay: "Zone 1" }).map(row => row.id), ["HPR-2026-001"]);
  assert.deepEqual(historicalFilterOptions(rows), { years: ["2021", "2019"], barangays: ["Zone 1", "Zone 2"] });
});

test("newest planting date first; evidence summary counts photos and documents", () => {
  assert.deepEqual(sortHistoricalRecords(rows).map(row => row.id), ["HPR-2026-002", "HPR-2026-001"]);
  assert.equal(evidenceSummary(rows[0]), "2 photos, 1 document");
  assert.equal(evidenceSummary(rows[1]), "No files");
  assert.equal(formatDisplayDate("2019-06-05"), "Jun 5, 2019");
});

test("edit form starts from the saved record; only Admin manages", () => {
  const form = formFromRecord(rows[0]);
  assert.equal(form.siteId, "site-1"); assert.equal(form.treesPlanted[0].quantity, "20");
  assert.deepEqual(form.existingReferences.map(row => [row.type, row.reference]), [["request", "REQ-2025-004"]]);
  assert.deepEqual(["admin", "staff"].map(canManageHistoricalRecords), [true, false]);
});

const inventory = ["Narra", "Bakawan", "Pili"];
test("tree names must come from inventory when the inventory list is loaded", () => {
  assert.deepEqual(validateHistoricalForm(valid(), { sites, now, speciesOptions: inventory }), {});
  const errors = validateHistoricalForm(valid({ treesPlanted: [{ key: "a", treeName: "Mahogany", quantity: "3" }] }), { sites, now, speciesOptions: inventory });
  assert.deepEqual(Object.keys(errors), ["treesPlanted.0.treeName"]);
  // Case-insensitive match; empty inventory rejects everything new
  assert.deepEqual(validateHistoricalForm(valid({ treesPlanted: [{ key: "a", treeName: "narra", quantity: "3" }] }), { sites, now, speciesOptions: inventory }), {});
  assert.ok(validateHistoricalForm(valid(), { sites, now, speciesOptions: [] })["treesPlanted.0.treeName"]);
});

test("stored species not in inventory stay valid for the record being edited only", () => {
  const form = valid({ treesPlanted: [{ key: "a", treeName: "Mahogany", quantity: "3" }] });
  assert.deepEqual(validateHistoricalForm(form, { sites, now, speciesOptions: inventory, preservedSpecies: ["Mahogany"] }), {});
  assert.ok(validateHistoricalForm(form, { sites, now, speciesOptions: inventory })["treesPlanted.0.treeName"]);
});

test("tree dropdown choices dedupe, hide species already used in other rows, and keep the preserved/selected value", () => {
  const rows = [{ treeName: "Narra" }, { treeName: "" }, { treeName: "" }];
  assert.deepEqual(treeNameChoices(["Narra", "narra", "Pili", "Bakawan"], rows, 1, ["Mahogany"]), ["Pili", "Bakawan", "Mahogany"]);
  assert.deepEqual(treeNameChoices(["Narra", "Pili"], [{ treeName: "Narra" }, { treeName: "pili" }], 0, []), ["Narra"]);
  assert.deepEqual(treeNameChoices(["Narra", "Pili"], rows, 0, []), ["Narra", "Pili"]);
  assert.deepEqual(treeNameChoices([], [{ treeName: "" }], 0, []), []);
});

test("a stored tree name that differs only by case or spacing selects the canonical inventory option", () => {
  const choices = treeNameChoices(["Narra", "Pili"], [{ treeName: "narra" }], 0, ["narra"]);
  assert.deepEqual(choices, ["Narra", "Pili"]);
  assert.equal(selectedTreeChoice("narra", choices), "Narra");
  assert.equal(selectedTreeChoice("  NARRA ", choices), "Narra");
  assert.equal(selectedTreeChoice("Mahogany", choices), "Mahogany");
  assert.equal(selectedTreeChoice("", choices), "");
});
