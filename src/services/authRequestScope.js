// Binds authenticated API requests to the sign-in session that started them.
// When the account changes (logout, switch account, add account), every
// in-flight request is aborted and requests that have not been sent yet are
// refused, so a response or token from one account can never be applied to
// another account's screen.

function sessionEndedError() {
  const message = "The previous account session ended.";
  if (typeof DOMException === "function") return new DOMException(message, "AbortError");
  const error = new Error(message);
  error.name = "AbortError";
  return error;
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
    abortAll() {
      const previous = controller;
      controller = new AbortController();
      previous.abort(sessionEndedError());
    },
  };
}
