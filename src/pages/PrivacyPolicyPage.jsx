import LegalPage from "../components/legal/LegalPage";
import { PRIVACY_POLICY } from "../content/legalDocuments";

export default function PrivacyPolicyPage() {
  return <LegalPage document={PRIVACY_POLICY} />;
}
