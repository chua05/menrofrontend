// Binds authenticated API requests to the sign-in session that started them.
// When the account changes (logout, switch account, add account), every
// in-flight request is aborted and requests that have not been sent yet are
// refused, so a response or token from one account can never be applied to
// another account's screen.

export const ACCOUNT_SESSION_ENDED = "ACCOUNT_SESSION_ENDED";

// Still an AbortError (so existing handlers treat it as a cancellation), but
// distinguishable: a write cut off by an account change has an outcome that
// belongs to the previous account and must not be decided here.
function sessionEndedError() {
  const error = new Error("The previous account session ended.");
  error.name = "AbortError";
  error.code = ACCOUNT_SESSION_ENDED;
  return error;
}

export function isAccountSessionEnded(error) {
  return error?.code === ACCOUNT_SESSION_ENDED;
}

function anySignal(signals) {
  if (typeof AbortSignal.any === "function") return AbortSignal.any(signals);
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

export function createAuthRequestScope() {
  let controller = new AbortController();

  return {
    current: () => controller.signal,
    link(sessionSignal, callerSignal) {
      return callerSignal ? anySignal([sessionSignal, callerSignal]) : sessionSignal;
    },
    assertActive(sessionSignal) {
      if (sessionSignal.aborted || sessionSignal !== controller.signal) {
        throw sessionEndedError();
      }
    },
    // For helpers that read tokens themselves: remember the session (and the
    // uid, bound on first check if the session was still restoring) so a
    // retry or a late response is never applied to a different account.
    begin(getUid) {
      const sessionSignal = controller.signal;
      let uid = getUid() || null;
      const request = {
        get signal() { return sessionSignal; },
        get uid() { return uid; },
        isActive() {
          if (sessionSignal.aborted || sessionSignal !== controller.signal) return false;
          const currentUid = getUid() || null;
          if (uid === null) uid = currentUid;
          return currentUid !== null && currentUid === uid;
        },
        assertActive() {
          if (!request.isActive()) throw sessionEndedError();
        },
      };
      return request;
    },
    abortAll() {
      const previous = controller;
      controller = new AbortController();
      previous.abort(sessionEndedError());
    },
  };
}
