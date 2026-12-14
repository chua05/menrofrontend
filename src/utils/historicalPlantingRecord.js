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

// Whether the planting was monitored before it was encoded (a marker with reference notes only). Survival results are
// recorded by MENRO Staff field assessments in Survival Monitoring and count only after Admin approval.
export const PREVIOUS_MONITORING = Object.freeze({ NONE: "NO_RECORDED_MONITORING_DATA", OUTSIDE_SYSTEM: "MONITORED_OUTSIDE_SYSTEM" });
export const PREVIOUS_MONITORING_LABELS = Object.freeze({
  [PREVIOUS_MONITORING.NONE]: "No recorded monitoring data",
  [PREVIOUS_MONITORING.OUTSIDE_SYSTEM]: "Monitored before encoding (results kept outside this system)",
});
export const PREVIOUS_MONITORING_NOTES_MAX = 1000;
export const previousMonitoringLabel = status => PREVIOUS_MONITORING_LABELS[status] || "Not stated";

export const REFERENCE_TYPE_LABELS = Object.freeze({ request: "Seedling Request", distribution: "Distribution" });

let fallbackUiKeySequence = 0;

function createUiKey() {
  try {
    const key = globalThis.crypto?.randomUUID?.();
    if (key) return key;
  } catch {
    // Older browsers or restricted contexts may not expose crypto.randomUUID.
  }
  fallbackUiKeySequence += 1;
  return `historical-row-${fallbackUiKeySequence}`;
}

// Historical photos predate the system, so no GPS/geo-tag is required.
const DOCUMENT_TYPES = Object.freeze({
  "application/pdf": /\.pdf$/i,
  "image/jpeg": /\.jpe?g$/i,
  "image/png": /\.png$/i,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": /\.docx$/i,
});
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx";

export const emptyTreeRow = () => ({ key: createUiKey(), treeName: "", quantity: "" });
export const emptyReferenceRow = () => ({ key: createUiKey(), type: "request", reference: "" });

export function initialHistoricalForm() {
  return {
    plantingEventName: "", originalPlantingDate: "", plantingPurpose: "", plantingPurposeDetail: "", siteId: "", organizer: "",
    treesPlanted: [emptyTreeRow()], sourceOfInformation: "", seedlingSource: "", existingReferences: [], remarks: "",
    // No pre-selection: the Admin states explicitly whether the planting was monitored before.
    previousMonitoringStatus: "", previousMonitoringNotes: "",
  };
}

const wholeNumber = value => /^\d+$/.test(String(value ?? "").trim());

function hasIsoDateShape(value) {
  if (value.length !== 10 || value[4] !== "-" || value[7] !== "-") return false;
  for (let index = 0; index < value.length; index += 1) {
    if (index === 4 || index === 7) continue;
    if (value[index] < "0" || value[index] > "9") return false;
  }
  return true;
}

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
const nameKey = value => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();

// Tree Name choices for one row: inventory species (each once) not already used by another row, plus the stored
// species of the record being edited when inventory no longer lists it.
export function treeNameChoices(speciesOptions = [], rows = [], index = 0, preservedSpecies = []) {
  const usedElsewhere = new Set(rows.filter((_, i) => i !== index).map(row => nameKey(row.treeName)).filter(Boolean));
  const seen = new Set(), choices = [];
  for (const name of [...speciesOptions, ...preservedSpecies]) {
    const key = nameKey(name);
    if (!key || seen.has(key) || usedElsewhere.has(key)) continue;
    seen.add(key); choices.push(String(name).trim().replace(/\s+/g, " "));
  }
  return choices;
}

// The option a row's <select> shows: the choice matching the stored name ignoring case and spacing (so a stored
// "narra" selects the inventory "Narra"), otherwise the stored value itself.
export function selectedTreeChoice(value, choices = []) {
  const key = nameKey(value);
  if (!key) return "";
  return choices.find(choice => nameKey(choice) === key) ?? value;
}

// speciesOptions: inventory species names once loaded (null while unavailable, so the server decides).
// preservedSpecies: names already stored on the record being edited.
// creating: Add requires an explicit Previous Monitoring choice; an edit of an older record without one is not forced.
export function validateHistoricalForm(form, { sites = [], files = [], now = new Date(), speciesOptions = null, preservedSpecies = [], creating = false } = {}) {
  const errors = {};
  const add = (key, message) => { if (message) errors[key] = message; };
  add("plantingEventName", textError(form.plantingEventName, { required: true, max: HISTORICAL_LIMITS.eventName, label: "Planting event name" }));

  const date = String(form.originalPlantingDate || "");
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!hasIsoDateShape(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) add("originalPlantingDate", "Enter the original planting date.");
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
  const allowedNames = Array.isArray(speciesOptions) ? new Set([...speciesOptions, ...preservedSpecies].map(nameKey)) : null;
  rows.forEach((row, index) => {
    const name = String(row.treeName || "").trim().replace(/\s+/g, " ");
    if (!name) add(`treesPlanted.${index}.treeName`, "Select the tree name.");
    else if (allowedNames && !allowedNames.has(nameKey(name))) add(`treesPlanted.${index}.treeName`, "Select a tree from the seedling inventory.");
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
  // "" on an edit means an older record that never stated it; nothing is sent then.
  const monitoringStatus = form.previousMonitoringStatus || "";
  if (!monitoringStatus && creating) add("previousMonitoringStatus", "Select whether the planting was monitored before it was encoded.");
  else if (monitoringStatus && !Object.values(PREVIOUS_MONITORING).includes(monitoringStatus)) add("previousMonitoringStatus", "Select whether the planting was monitored before it was encoded.");
  else if (monitoringStatus === PREVIOUS_MONITORING.OUTSIDE_SYSTEM) {
    add("previousMonitoringNotes", textError(form.previousMonitoringNotes, { required: true, max: PREVIOUS_MONITORING_NOTES_MAX, label: "Previous monitoring notes" })
      .replace("Previous monitoring notes is required.", "Describe who monitored the planting and where the results are kept."));
  }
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
    ...(form.previousMonitoringStatus ? { previousMonitoringStatus: form.previousMonitoringStatus } : {}),
    ...(form.previousMonitoringStatus === PREVIOUS_MONITORING.OUTSIDE_SYSTEM ? { previousMonitoringNotes: trimmed(form.previousMonitoringNotes) } : {}),
    clientSubmissionId,
  };
}

export const canCreateHistoricalRecords = role => role === "admin";
export const canViewHistoricalRecords = role => role === "admin" || role === "staff";

// ------------------------------------------------------------
// Table, filters and record management (Task 3)
// ------------------------------------------------------------
export const HISTORICAL_STATUS = Object.freeze({ RECORDED: "Recorded", ARCHIVED: "Archived" });
export const DUPLICATE_CODES = Object.freeze({ EXACT: "HISTORICAL_RECORD_DUPLICATE", POSSIBLE: "HISTORICAL_RECORD_POSSIBLE_DUPLICATE" });

export const recordYear = record => String(record?.originalPlantingDate || "").slice(0, 4);

export function historicalFilterOptions(records = []) {
  const years = [...new Set(records.map(recordYear).filter(year => /^\d{4}$/.test(year)))].sort((a, b) => b.localeCompare(a));
  const barangays = [...new Set(records.map(record => record.barangay).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { years, barangays };
}

function searchableText(record) {
  return [record.historicalRecordId, record.plantingEventName, record.plantingSite?.siteName, record.plantingSite?.siteId, record.barangay,
    record.organizer, record.plantingPurpose, record.sourceOfInformation, record.seedlingSource, record.recordedBy?.name,
    ...(record.treesPlanted || []).map(row => row.treeName), ...(record.existingReferences || []).map(row => row.number)]
    .filter(Boolean).join(" ").toLowerCase();
}

// status: "Recorded" | "Archived" | "All"; year and barangay: "All" or a value.
export function filterHistoricalRecords(records = [], { search = "", status = HISTORICAL_STATUS.RECORDED, year = "All", barangay = "All" } = {}) {
  const terms = String(search).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return records.filter(record => (status === "All" || record.recordStatus === status) &&
    (year === "All" || recordYear(record) === year) &&
    (barangay === "All" || record.barangay === barangay) &&
    terms.every(term => searchableText(record).includes(term)));
}

// Newest planting first; equal dates keep the newest record first.
export function sortHistoricalRecords(records = []) {
  return [...records].sort((a, b) => String(b.originalPlantingDate || "").localeCompare(String(a.originalPlantingDate || "")) ||
    String(b.recordedAt || "").localeCompare(String(a.recordedAt || "")));
}

export function evidenceSummary(record) {
  const documents = record?.supportingDocuments || [];
  const photos = documents.filter(doc => String(doc.contentType || "").startsWith("image/")).length;
  const files = documents.length - photos;
  if (!documents.length) return "No files";
  return [photos && `${photos} photo${photos === 1 ? "" : "s"}`, files && `${files} document${files === 1 ? "" : "s"}`].filter(Boolean).join(", ");
}

export function formFromRecord(record) {
  return {
    plantingEventName: record.plantingEventName || "", originalPlantingDate: record.originalPlantingDate || "",
    plantingPurpose: record.plantingPurpose || "", plantingPurposeDetail: record.plantingPurposeDetail || "",
    siteId: record.plantingSite?.id || "", organizer: record.organizer || "",
    treesPlanted: (record.treesPlanted || []).map(row => ({ key: createUiKey(), treeName: row.treeName, quantity: String(row.quantity) })),
    sourceOfInformation: record.sourceOfInformation || "", seedlingSource: record.seedlingSource || "",
    existingReferences: (record.existingReferences || []).map(row => ({ key: createUiKey(), type: row.type, reference: row.number || row.id })),
    remarks: record.remarks || "",
    previousMonitoringStatus: record.previousMonitoringStatus || "", previousMonitoringNotes: record.previousMonitoringNotes || "",
  };
}

// Read-only monitoring reference for the Survival Monitoring section, built from fields already on the form.
// Eligibility mirrors the backend rule: a Recorded record with a site, a planting date and trees planted.
export function monitoringReference(form, { sites = [], files = [], record = null } = {}) {
  const site = sites.find(row => String(row.id) === String(form.siteId)) || null;
  const location = siteLocation(site);
  const species = (form.treesPlanted || []).filter(row => String(row.treeName || "").trim() && treeQuantity(row.quantity) > 0)
    .map(row => [String(row.treeName).trim(), treeQuantity(row.quantity)]);
  const totalPlanted = totalTreesPlanted(form.treesPlanted);
  const saved = (record?.supportingDocuments || []).length;
  const plural = (count, word) => `${count} file${count === 1 ? "" : "s"} ${word}`;
  const documents = [saved && plural(saved, "attached"), files.length && plural(files.length, "selected")].filter(Boolean).join(", ") || "None";
  const eligible = Boolean(site) && hasIsoDateShape(String(form.originalPlantingDate || "")) && species.length > 0 && totalPlanted > 0;
  return {
    recordId: record?.historicalRecordId || "Assigned when saved",
    site: site ? `${site.siteName || site.siteId}${site.siteId && site.siteName ? ` (${site.siteId})` : ""}` : "",
    barangay: location.barangay,
    plantingDate: form.originalPlantingDate ? formatDisplayDate(form.originalPlantingDate) : "",
    coordinates: site ? location.coordinates || "Not recorded for this site" : "",
    species, totalPlanted, documents, eligible,
    eligibility: eligible
      ? (record?.monitoringLifecycleId ? "Linked to Tree Survival Monitoring." : "Registered for Tree Survival Monitoring as Not Yet Monitored when saved.")
      : "Complete the planting site, original planting date and at least one tree to register this planting for monitoring.",
  };
}

export const canManageHistoricalRecords = role => role === "admin";

// "2019-06-05" -> "Jun 5, 2019" without a time-zone shift.
export function formatDisplayDate(value) {
  const date = String(value || "");
  if (!hasIsoDateShape(date)) return value ? String(value) : "—";
  const match = [null, date.slice(0, 4), date.slice(5, 7), date.slice(8, 10)];

  return new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
}

export function formatDisplayDateTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return "—";
  return date.toLocaleString("en-US", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
