// Seedling Inventory search: one prebuilt index per record, filtered before pagination.
import { buildSearchIndex, matchesSearch } from "./recordSearch.js";
import { BASELINE_SOURCE, STOCK_STATUS, stockStatusForRecord } from "./stockStatus.js";

// Only the three automatic statuses. A stale stored value (e.g. the retired "Needs Review") is ignored.
const KNOWN_STATUSES = new Set(Object.values(STOCK_STATUS));
const has = (record, key) => record && Object.prototype.hasOwnProperty.call(record, key) && record[key] !== undefined;

/** Stock status for display: the server's calculated status when present, otherwise the shared 30% rule. */
export function inventoryStockStatus(record) {
  const local = stockStatusForRecord(record);
  const serverStatus = KNOWN_STATUSES.has(record?.stockStatus) ? record.stockStatus
    : KNOWN_STATUSES.has(record?.status) && has(record, "remainingStockPercent") ? record.status : "";
  if (!serverStatus) return local;
  return {
    status: serverStatus,
    currentQuantity: local.currentQuantity,
    totalReceivedQuantity: has(record, "totalReceivedQuantity") ? record.totalReceivedQuantity : local.totalReceivedQuantity,
    baselineQuantity: has(record, "stockBaselineQuantity") ? record.stockBaselineQuantity : local.baselineQuantity,
    baselineSource: has(record, "stockBaselineSource") ? record.stockBaselineSource : local.baselineSource,
    remainingPercent: has(record, "remainingStockPercent") ? record.remainingStockPercent : local.remainingPercent,
  };
}

export function buildInventorySearchIndex(record) {
  return buildSearchIndex([
    record.id, record.batchReference, record.inventoryNumber, record.treeName, record.scientificName,
    record.category, record.categorySpecification, record.currentQuantity, record.totalReceivedQuantity,
    record.status, record.sourceType, record.sourceSpecification, record.storageLocation,
    record.storageLocationSpecification, record.dateReceived, record.description,
  ]);
}

export function indexInventoryRecords(records) {
  return (records || []).map((record) => ({ record, index: buildInventorySearchIndex(record) }));
}

export function filterInventoryRecords(indexed, { search = "", treeName = "", status = "" } = {}) {
  return (indexed || [])
    .filter(({ record, index }) =>
      (!treeName || record.treeName === treeName) &&
      (!status || record.status === status) &&
      matchesSearch(index, search))
    .map(({ record }) => record);
}

function formatPercent(value) {
  if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return "";
  const number = Number(value);
  // Show extra decimals when one decimal would round a value above 30% down to the Limited threshold.
  for (const places of [1, 2, 3, 4]) {
    const factor = 10 ** places;
    const rounded = Math.round(number * factor) / factor;
    if (!(number > 30 && rounded <= 30)) return `${rounded}%`;
  }
  return `${number}%`;
}

/** Read-only explanation shown next to the automatic status; an estimated baseline is labelled as such. */
export function stockStatusNote(record) {
  const percent = formatPercent(record?.remainingStockPercent);
  if (!percent) return "";
  const estimated = record?.baselineSource === BASELINE_SOURCE.ESTIMATED;
  const total = Number(estimated ? record?.baselineQuantity : record?.totalReceivedQuantity);
  if (!(total > 0)) return "";
  return estimated
    ? `${percent} of an estimated ${total.toLocaleString("en-US")} remaining`
    : `${percent} of ${total.toLocaleString("en-US")} received remaining`;
}
