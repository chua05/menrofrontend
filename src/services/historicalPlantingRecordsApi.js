import { authenticatedFetch, authenticatedJson } from "./authenticatedApi";
import { READ_TIMEOUT_MS, WRITE_TIMEOUT_MS, serverFailureMessage } from "../utils/requestTimeout";

// Every call is bounded so "Saving…" and "Loading…" always recover.
export async function historicalApi(path, options = {}, timeoutMs = READ_TIMEOUT_MS) {
  const { response, body } = await authenticatedJson(path, options, { timeoutMs });
  if (!response.ok || body?.success !== true) {
    throw Object.assign(new Error(serverFailureMessage(response.status, body, response.status >= 500
      ? "Historical planting records are temporarily unavailable." : "Unable to save the historical record.")),
    { status: response.status, fieldErrors: body?.fieldErrors, code: body?.code, duplicates: Array.isArray(body?.duplicates) ? body.duplicates : [] });
  }
  return body?.data;
}

const MAX_PAGES = 50;
// Historical records are few; the table loads every page so search and filters cover all records.
export async function listHistoricalRecords() {
  const records = [];
  let cursor = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data = await historicalApi(`/historical-planting-records?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    records.push(...(Array.isArray(data?.records) ? data.records : []));
    cursor = typeof data?.nextCursor === "string" ? data.nextCursor : null;
    if (!cursor) break;
  }
  return records;
}

export const changeHistoricalRecordStatus = (record, archived, reason) =>
  historicalApi(`/historical-planting-records/${encodeURIComponent(record.id)}/${archived ? "archive" : "restore"}`,
    { method: "PATCH", body: JSON.stringify({ reason, expectedVersion: record.version }) }, WRITE_TIMEOUT_MS);

const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
// Private evidence is fetched with the user's token and handed to the browser as a local blob.
export async function fetchHistoricalDocument(record, document) {
  const response = await authenticatedFetch(`/historical-planting-records/${encodeURIComponent(record.id)}/documents/${encodeURIComponent(document.documentId)}`);
  if (!response.ok) throw new Error(response.status === 503 ? "Private document storage is unavailable right now." : "The file is unavailable or access was denied.");
  const blob = await response.blob();
  if (!DOCUMENT_TYPES.includes(blob.type)) throw new Error("The file type could not be verified.");
  return blob;
}
