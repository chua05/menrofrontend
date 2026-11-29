import test from "node:test";
import assert from "node:assert/strict";
import {
  canCreateHistoricalRecords, canViewHistoricalRecords, documentListError, historicalRecordBody, initialHistoricalForm,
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
