/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useRef, useState } from "react";
import ModalDialog from "../components/ModalDialog";
import "../styles/confirm-dialog.css";

// One accessible confirmation dialog for the whole app, replacing window.confirm.
//   const confirm = useConfirm();
//   if (!(await confirm({ title: "Archive site?", message: "…", confirmLabel: "Archive site", tone: "danger" }))) return;
// Resolves true only when the confirm button is chosen; Escape, Cancel, the close button and the backdrop resolve false.
const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    resolver.current?.(false); // A newer question replaces an unanswered one.
    resolver.current = resolve;
    setRequest(typeof options === "string" ? { message: options } : options);
  }), []);

  const answer = useCallback((value) => {
    const resolve = resolver.current;
    resolver.current = null;
    setRequest(null);
    resolve?.(value);
  }, []);

  const tone = request?.tone === "primary" ? "primary" : "danger";
  const title = request?.title || "Are you sure?";
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <ModalDialog className="confirm-dialog" label={title} onClose={() => answer(false)}>
          <div className="confirm-dialog-panel">
          <div className="confirm-dialog-body">
            <h2 className="confirm-dialog-title">{title}</h2>
            {request.message && <p className="confirm-dialog-message">{request.message}</p>}
            {request.details && <dl className="confirm-dialog-details">{request.details.map(([term, value]) => (
              <div key={term}><dt>{term}</dt><dd>{value}</dd></div>
            ))}</dl>}
          </div>
          <div className="confirm-dialog-actions">
            <button type="button" className="confirm-dialog-cancel" onClick={() => answer(false)}>{request.cancelLabel || "Cancel"}</button>
            <button type="button" className={`confirm-dialog-confirm is-${tone}`} onClick={() => answer(true)} autoFocus={tone === "primary"}>
              {request.confirmLabel || "Confirm"}
            </button>
          </div>
          </div>
        </ModalDialog>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  // Outside the provider (isolated component tests) fall back to the browser dialog.
  return confirm || ((options) => Promise.resolve(window.confirm(typeof options === "string" ? options : [options.title, options.message].filter(Boolean).join("\n\n"))));
}
