import { isAccountSessionEnded } from "../services/authRequestScope.js";
import { isAmbiguousWriteFailure } from "./requestTimeout.js";

// How a failed planting-report write or check affects its pending record:
// "keep"     - the account changed while it ran; the outcome belongs to the
//              previous account, so its pending record is neither saved nor
//              cleared here (it stays reconcilable by that account);
// "pending"  - the write may have reached MENRO; record it for Check Submission;
// "rejected" - MENRO answered definitively; nothing was saved.
export function pendingWriteOutcome(failure) {
  if (isAccountSessionEnded(failure)) return "keep";
  if (isAmbiguousWriteFailure(failure)) return "pending";
  return "rejected";
}
