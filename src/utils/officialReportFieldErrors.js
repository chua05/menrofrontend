const FIELD_ERROR_KEYS = new Set(["photos", "attendance", "confirmationBasis", "remarks", "items"]);
const LEFTOVER_FIELD = /^(leftoverQuantity|leftoverReason)-(\d+)$/;
const ITEM_FIELD_ERROR = /^field-items\.([A-Za-z0-9_-]+)\.(leftoverQuantity|leftoverReason)$/;

export function normalizeOfficialReportFieldErrors(fieldErrors, items = []) {
  const normalized = {};
  for (const [key, message] of Object.entries(fieldErrors || {})) {
    if (typeof message !== "string" || !message.trim()) continue;
    const itemMatch = ITEM_FIELD_ERROR.exec(key);
    if (itemMatch) {
      const index = items.findIndex(row => row.inventoryId === itemMatch[1]);
      if (index >= 0) normalized[`${itemMatch[2]}-${index}`] = message;
      continue;
    }
    if (key === "field-confirmationBasis") {
      normalized.confirmationBasis = message;
      continue;
    }
    if (key === "field-remarks") {
      normalized.remarks = message;
      continue;
    }
    if (key === "items" && items.length === 1) {
      normalized["leftoverQuantity-0"] = message;
      continue;
    }
    if (FIELD_ERROR_KEYS.has(key)) {
      normalized[key] = message;
      continue;
    }
    const indexedField = LEFTOVER_FIELD.exec(key);
    if (indexedField && Number(indexedField[2]) < items.length) normalized[key] = message;
  }
  return normalized;
}
