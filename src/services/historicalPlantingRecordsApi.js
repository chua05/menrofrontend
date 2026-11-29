import { authenticatedJson } from "./authenticatedApi";
import { READ_TIMEOUT_MS, serverFailureMessage } from "../utils/requestTimeout";

// Every call is bounded so "Saving…" and "Loading…" always recover.
export async function historicalApi(path, options = {}, timeoutMs = READ_TIMEOUT_MS) {
  const { response, body } = await authenticatedJson(path, options, { timeoutMs });
  if (!response.ok || body?.success !== true) {
    throw Object.assign(new Error(serverFailureMessage(response.status, body, response.status >= 500
      ? "Historical planting records are temporarily unavailable." : "Unable to save the historical record.")),
    { status: response.status, fieldErrors: body?.fieldErrors });
  }
  return body?.data;
}

export async function listHistoricalRecords() {
  const page = await historicalApi("/historical-planting-records");
  return Array.isArray(page?.records) ? page.records : [];
}
