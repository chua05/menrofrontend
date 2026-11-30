import { Link } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";

import LegalDocument from "./LegalDocument";
import { LEGAL_DOCUMENTS } from "../../content/legalDocuments";
import "../../styles/legal.css";

export default function LegalPage({ document }) {
  const related = document.id === "terms" ? LEGAL_DOCUMENTS.privacy : LEGAL_DOCUMENTS.terms;

  return (
    <div className="legal-page">
      <div className="legal-shell">
        <Link to="/" className="legal-back-link">
          <FiArrowLeft size={14} />
          Back to home
        </Link>

        <section className="legal-card">
          <LegalDocument document={document} />
          <p className="legal-related">
            Read this together with the <Link to={related.path}>{related.title}</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
