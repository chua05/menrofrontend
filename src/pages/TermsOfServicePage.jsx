import LegalPage from "../components/legal/LegalPage";
import { TERMS_OF_SERVICE } from "../content/legalDocuments";

export default function TermsOfServicePage() {
  return <LegalPage document={TERMS_OF_SERVICE} />;
}
