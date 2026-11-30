import { useEffect, useRef } from "react";
import { FiExternalLink, FiX } from "react-icons/fi";

import LegalDocument from "./LegalDocument";
import { LEGAL_DOCUMENTS } from "../../content/legalDocuments";
import "../../styles/legal.css";

export default function LegalDocumentDialog({ documentId, onClose }) {
  const document = documentId ? LEGAL_DOCUMENTS[documentId] : null;
  const closeButton = useRef(null);
  const body = useRef(null);
  const latestOnClose = useRef(onClose);

  useEffect(() => {
    latestOnClose.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!document) return undefined;
    const previousFocus = globalThis.document.activeElement;
    const previousOverflow = globalThis.document.body.style.overflow;
    globalThis.document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    if (body.current) body.current.scrollTop = 0;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") latestOnClose.current();
    };
    globalThis.addEventListener("keydown", handleKeyDown);
    return () => {
      globalThis.removeEventListener("keydown", handleKeyDown);
      globalThis.document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [document]);

  if (!document) return null;

  const titleId = `legal-dialog-title-${document.id}`;

  return (
    <div className="legal-dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="legal-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="legal-dialog-header">
          <div>
            <span className="legal-dialog-eyebrow">MENRO Bulan</span>
            <h2 id={titleId}>{document.title}</h2>
          </div>
          <button ref={closeButton} type="button" className="legal-dialog-icon-btn" onClick={onClose} aria-label={`Close ${document.title}`}>
            <FiX size={18} />
          </button>
        </header>

        <div ref={body} className="legal-dialog-body">
          <LegalDocument document={document} showTitle={false} idPrefix={`dialog-${document.id}-`} />
        </div>

        <footer className="legal-dialog-footer">
          <a href={document.path} target="_blank" rel="noopener noreferrer" className="legal-dialog-link">
            Open in new tab <FiExternalLink size={13} />
          </a>
          <button type="button" className="legal-dialog-close" onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
