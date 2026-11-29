// Historical Planting Records: client-side rules mirroring the backend
// (menroBK historicalPlantingRecord.service). The backend stays authoritative.

export const HISTORICAL_LIMITS = Object.freeze({
  eventName: 200, purposeDetail: 200, organizer: 200, treeName: 120, trees: 50, quantity: 1_000_000,
  source: 500, seedlingSource: 200, references: 10, reference: 64, remarks: 2000,
  documentsPerUpload: 10, documentBytes: 10 * 1024 * 1024, aggregateBytes: 60 * 1024 * 1024, earliestYear: 1900,
});

// Used until the options endpoint answers; the backend validates the purpose either way.
export const DEFAULT_PURPOSES = Object.freeze([
  "Household / Backyard", "Agroforestry / Fruit Tree", "Reforestation / Mangrove / Riverbank / Slope",
  "School / Community / Roadside Greening", "Replacement Planting", "Special Occasion", "Other",
]);

export const REFERENCE_TYPE_LABELS = Object.freeze({ request: "Seedling Request", distribution: "Distribution" });

// Historical photos predate the system, so no GPS/geo-tag is required.
const DOCUMENT_TYPES = Object.freeze({
  "application/pdf": /\.pdf$/i,
  "image/jpeg": /\.jpe?g$/i,
  "image/png": /\.png$/i,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": /\.docx$/i,
});
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx";

export const emptyTreeRow = () => ({ key: globalThis.crypto?.randomUUID?.() || String(Math.random()), treeName: "", quantity: "" });
export const emptyReferenceRow = () => ({ key: globalThis.crypto?.randomUUID?.() || String(Math.random()), type: "request", reference: "" });

export function initialHistoricalForm() {
  return {
    plantingEventName: "", originalPlantingDate: "", plantingPurpose: "", plantingPurposeDetail: "", siteId: "", organizer: "",
    treesPlanted: [emptyTreeRow()], sourceOfInformation: "", seedlingSource: "", existingReferences: [], remarks: "",
  };
}

const wholeNumber = value => /^\d+$/.test(String(value ?? "").trim());

export function treeQuantity(value) {
  return wholeNumber(value) ? Number(String(value).trim()) : 0;
}

export function totalTreesPlanted(rows = []) {
  return rows.reduce((sum, row) => sum + treeQuantity(row.quantity), 0);
}

export function manilaToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// Barangay and coordinates shown in the form come from the selected site; the backend derives them again.
export function siteLocation(site) {
  if (!site) return { barangay: "", coordinates: "" };
  const latitude = Number(site.latitude), longitude = Number(site.longitude);
  const hasCoordinates = site.latitude !== null && site.latitude !== undefined && String(site.latitude).trim() !== "" &&
    site.longitude !== null && site.longitude !== undefined && String(site.longitude).trim() !== "" &&
    Number.isFinite(latitude) && Number.isFinite(longitude);
  return { barangay: site.barangay || "", coordinates: hasCoordinates ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` : "" };
}

export function documentFileError(file) {
  if (!file) return "";
  const pattern = DOCUMENT_TYPES[file.type];
  if (!pattern?.test(file.name || "")) return `${file.name || "This file"} is not a PDF, JPEG, PNG or DOCX file.`;
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > HISTORICAL_LIMITS.documentBytes) return `${file.name} must not be larger than 10 MB.`;
  return "";
}

export function documentListError(files = []) {
  if (files.length > HISTORICAL_LIMITS.documentsPerUpload) return `Add at most ${HISTORICAL_LIMITS.documentsPerUpload} files.`;
  const individual = files.map(documentFileError).find(Boolean);
  if (individual) return individual;
  if (files.reduce((sum, file) => sum + Number(file.size || 0), 0) > HISTORICAL_LIMITS.aggregateBytes) return "The combined files must not exceed 60 MB.";
  return "";
}

function textError(value, { required, max, label }) {
  const text = String(value ?? "").trim();
  if (required && !text) return `${label} is required.`;
  if (text.length > max) return `Use at most ${max} characters.`;
  return "";
}

// Keys match the backend fieldErrors so server and client messages land on the same fields.
export function validateHistoricalForm(form, { sites = [], files = [], now = new Date() } = {}) {
  const errors = {};
  const add = (key, message) => { if (message) errors[key] = message; };
  add("plantingEventName", textError(form.plantingEventName, { required: true, max: HISTORICAL_LIMITS.eventName, label: "Planting event name" }));

  const date = String(form.originalPlantingDate || "");
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) add("originalPlantingDate", "Enter the original planting date.");
  else if (Number(date.slice(0, 4)) < HISTORICAL_LIMITS.earliestYear) add("originalPlantingDate", `Use a date from ${HISTORICAL_LIMITS.earliestYear} onward.`);
  else if (date > manilaToday(now)) add("originalPlantingDate", "The original planting date cannot be in the future.");

  if (!String(form.plantingPurpose || "").trim()) add("plantingPurpose", "Select the planting purpose.");
  else if (form.plantingPurpose === "Other") add("plantingPurposeDetail", textError(form.plantingPurposeDetail, { required: true, max: HISTORICAL_LIMITS.purposeDetail, label: "Planting purpose details" }));

  if (!form.siteId) add("siteId", "Select the planting site.");
  else if (sites.length && !sites.some(site => String(site.id) === String(form.siteId))) add("siteId", "Select an active planting site.");
  add("organizer", textError(form.organizer, { max: HISTORICAL_LIMITS.organizer, label: "Organizer" }));

  const rows = form.treesPlanted || [];
  if (!rows.length) add("treesPlanted", "Add at least one tree planted.");
  if (rows.length > HISTORICAL_LIMITS.trees) add("treesPlanted", `Add at most ${HISTORICAL_LIMITS.trees} tree entries.`);
  const seen = new Set();
  rows.forEach((row, index) => {
    const name = String(row.treeName || "").trim().replace(/\s+/g, " ");
    if (!name) add(`treesPlanted.${index}.treeName`, "Enter the tree name.");
    else if (name.length > HISTORICAL_LIMITS.treeName) add(`treesPlanted.${index}.treeName`, `Use at most ${HISTORICAL_LIMITS.treeName} characters.`);
    else if (seen.has(name.toLowerCase())) add(`treesPlanted.${index}.treeName`, "This tree is already listed.");
    seen.add(name.toLowerCase());
    const quantity = String(row.quantity ?? "").trim();
    if (!wholeNumber(quantity) || Number(quantity) <= 0 || Number(quantity) > HISTORICAL_LIMITS.quantity) add(`treesPlanted.${index}.quantity`, "Enter a whole number greater than zero.");
  });

  add("sourceOfInformation", textError(form.sourceOfInformation, { required: true, max: HISTORICAL_LIMITS.source, label: "Source of information" }));
  add("seedlingSource", textError(form.seedlingSource, { max: HISTORICAL_LIMITS.seedlingSource, label: "Seedling source" }));

  const references = form.existingReferences || [];
  if (references.length > HISTORICAL_LIMITS.references) add("existingReferences", `Add at most ${HISTORICAL_LIMITS.references} references.`);
  const seenReferences = new Set();
  references.forEach((row, index) => {
    const value = String(row.reference || "").trim();
    const key = `${row.type}:${value.toUpperCase()}`;
    if (!value || value.length > HISTORICAL_LIMITS.reference || !/^[A-Za-z0-9_-]+$/.test(value)) add(`existingReferences.${index}`, "Enter a valid request or distribution number, or remove this row.");
    else if (seenReferences.has(key)) add(`existingReferences.${index}`, "This reference is already listed.");
    seenReferences.add(key);
  });

  add("remarks", textError(form.remarks, { max: HISTORICAL_LIMITS.remarks, label: "Remarks" }));
  add("documents", documentListError(files));
  return errors;
}

export function historicalRecordBody(form, clientSubmissionId) {
  const trimmed = value => String(value ?? "").trim();
  return {
    plantingEventName: trimmed(form.plantingEventName),
    originalPlantingDate: form.originalPlantingDate,
    plantingPurpose: form.plantingPurpose,
    ...(form.plantingPurpose === "Other" ? { plantingPurposeDetail: trimmed(form.plantingPurposeDetail) } : {}),
    siteId: form.siteId,
    organizer: trimmed(form.organizer),
    treesPlanted: (form.treesPlanted || []).map(row => ({ treeName: trimmed(row.treeName).replace(/\s+/g, " "), quantity: treeQuantity(row.quantity) })),
    totalTreesPlanted: totalTreesPlanted(form.treesPlanted),
    sourceOfInformation: trimmed(form.sourceOfInformation),
    seedlingSource: trimmed(form.seedlingSource),
    existingReferences: (form.existingReferences || []).map(row => ({ type: row.type, reference: trimmed(row.reference) })),
    remarks: trimmed(form.remarks),
    clientSubmissionId,
  };
}

export const canCreateHistoricalRecords = role => role === "admin";
export const canViewHistoricalRecords = role => role === "admin" || role === "staff";
