import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LEGAL_DOCUMENTS,
  LEGAL_PLACEHOLDER_PATTERN,
  PRIVACY_POLICY,
  TERMS_OF_SERVICE,
  collectLegalPlaceholders,
  legalDocumentText,
  splitLegalPlaceholders,
} from "../src/content/legalDocuments.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const headingsOf = (document) => document.sections.map((section) => section.heading);

function assertHeading(document, pattern) {
  assert.ok(
    headingsOf(document).some((heading) => pattern.test(heading)),
    `${document.title} is missing a section heading matching ${pattern}`,
  );
}

test("Terms of Service covers every required topic as a section heading", () => {
  const required = [
    /purpose and scope/i,
    /account registration and eligibility/i,
    /user responsibilities/i,
    /role-based access and authorized use/i,
    /seedling requests and distribution/i,
    /planting reports and historical planting records/i,
    /geo-tagged planting verification/i,
    /tree survival monitoring/i,
    /accuracy and authenticity of submitted information/i,
    /prohibited activities/i,
    /account security and misuse/i,
    /administrative review and approval/i,
    /system limitations/i,
    /contact and support/i,
  ];
  for (const pattern of required) assertHeading(TERMS_OF_SERVICE, pattern);
});

test("Privacy Policy covers every required topic as a section heading", () => {
  const required = [
    /personal information collected during registration/i,
    /account and authentication information/i,
    /submitted documents and request letters/i,
    /uploaded photos and planting evidence/i,
    /gps coordinates and location information/i,
    /planting and survival monitoring records/i,
    /purposes of data collection and processing/i,
    /authorized access to collected information/i,
    /data storage and security/i,
    /data retention and deletion/i,
    /data subject rights/i,
    /contact information for privacy/i,
  ];
  for (const pattern of required) assertHeading(PRIVACY_POLICY, pattern);
});

test("both documents reference Republic Act No. 10173 (Data Privacy Act of 2012)", () => {
  for (const document of [TERMS_OF_SERVICE, PRIVACY_POLICY]) {
    const text = legalDocumentText(document);
    assert.match(text, /Republic Act No\. 10173/);
    assert.match(text, /Data Privacy Act of 2012/);
  }
});

test("Privacy Policy lists every RA 10173 data subject right and the NPC complaint route", () => {
  const rights = PRIVACY_POLICY.sections.find((section) => /data subject rights/i.test(section.heading));
  const text = legalDocumentText({ sections: [rights] });
  for (const pattern of [
    /right to be informed/i,
    /right to access/i,
    /right to object/i,
    /right to erasure or blocking/i,
    /right to damages/i,
    /right to rectification/i,
    /right to data portability/i,
    /National Privacy Commission/i,
  ]) {
    assert.match(text, pattern);
  }
});

test("Privacy Policy states the lawful processing criteria relied on", () => {
  const text = legalDocumentText(PRIVACY_POLICY);
  assert.match(text, /consent/i);
  assert.match(text, /Section 12/);
  assert.match(text, /Section 13/);
});

test("unconfirmed details are visible placeholders, not invented contact data", () => {
  for (const document of [TERMS_OF_SERVICE, PRIVACY_POLICY]) {
    assert.match(document.effectiveDate, LEGAL_PLACEHOLDER_PATTERN);
    const text = legalDocumentText(document);
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, "no email addresses");
    assert.doesNotMatch(text, /(\+63|\b09\d{2}[ -]?\d{3}[ -]?\d{4}\b|\(0\d{2}\))/, "no phone numbers");
    assert.doesNotMatch(text, /https?:\/\//, "no external URLs");
  }
  const contactSections = [
    TERMS_OF_SERVICE.sections.find((section) => /contact and support/i.test(section.heading)),
    PRIVACY_POLICY.sections.find((section) => /contact information for privacy/i.test(section.heading)),
  ];
  for (const section of contactSections) {
    assert.match(legalDocumentText({ sections: [section] }), LEGAL_PLACEHOLDER_PATTERN);
  }
  const privacyText = legalDocumentText(PRIVACY_POLICY);
  assert.match(privacyText, /\[For MENRO confirmation: [^\]]*Data Protection Officer[^\]]*\]/);
  const retention = PRIVACY_POLICY.sections.find((section) => /retention/i.test(section.heading));
  assert.match(legalDocumentText({ sections: [retention] }), LEGAL_PLACEHOLDER_PATTERN);
  assert.doesNotMatch(legalDocumentText({ sections: [retention] }), /\b\d+\s*(day|month|year)s?\b/i,
    "no invented retention period");
});

test("content describes implemented data handling verified against the code", () => {
  const text = legalDocumentText(PRIVACY_POLICY);
  for (const pattern of [
    /Firebase Authentication/,
    /Cloud Firestore/,
    /PDF, JPEG, PNG, or DOCX/,
    /10 MB/,
    /EXIF/,
    /AES-256-GCM/,
    /masked/i,
    /device make and model/i,
    /SHA-256/,
    /Participant/,
    /Staff/,
    /Administrator/,
  ]) {
    assert.match(text, pattern);
  }
});

test("placeholder splitter isolates every placeholder for highlighted rendering", () => {
  assert.deepEqual(splitLegalPlaceholders("Call [For MENRO confirmation: office hours] today."), [
    { text: "Call ", placeholder: false },
    { text: "[For MENRO confirmation: office hours]", placeholder: true },
    { text: " today.", placeholder: false },
  ]);
  assert.deepEqual(splitLegalPlaceholders("Plain text."), [{ text: "Plain text.", placeholder: false }]);
});

test("legal placeholder splitting uses a fixed literal pattern and preserves adjacent placeholders", () => {
  const source = read("src/content/legalDocuments.js");
  assert.ok(source.includes(String.raw`const PLACEHOLDER_GLOBAL = /\[For MENRO confirmation:[^\]]*\]/g;`));
  assert.doesNotMatch(source, /new RegExp\(/);
  assert.deepEqual(
    splitLegalPlaceholders("A [For MENRO confirmation: date] [For MENRO confirmation: contact] Z"),
    [
      { text: "A ", placeholder: false },
      { text: "[For MENRO confirmation: date]", placeholder: true },
      { text: " ", placeholder: false },
      { text: "[For MENRO confirmation: contact]", placeholder: true },
      { text: " Z", placeholder: false },
    ],
  );
});

test("documents are addressable by id and keep their public routes", () => {
  assert.equal(LEGAL_DOCUMENTS.terms, TERMS_OF_SERVICE);
  assert.equal(LEGAL_DOCUMENTS.privacy, PRIVACY_POLICY);
  assert.equal(TERMS_OF_SERVICE.path, "/terms-of-service");
  assert.equal(PRIVACY_POLICY.path, "/privacy-policy");
  assert.equal(TERMS_OF_SERVICE.title, "Terms of Service");
  assert.equal(PRIVACY_POLICY.title, "Privacy Policy");
  const app = read("src/App.jsx");
  assert.match(app, /path="\/terms-of-service" element={<TermsOfServicePage \/>}/);
  assert.match(app, /path="\/privacy-policy" element={<PrivacyPolicyPage \/>}/);
});

test("section ids are unique so headings can be linked", () => {
  for (const document of [TERMS_OF_SERVICE, PRIVACY_POLICY]) {
    const ids = document.sections.map((section) => section.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test("standalone pages render the shared component with the correct document", () => {
  const terms = read("src/pages/TermsOfServicePage.jsx");
  const privacy = read("src/pages/PrivacyPolicyPage.jsx");
  assert.match(terms, /<LegalPage document={TERMS_OF_SERVICE} \/>/);
  assert.match(privacy, /<LegalPage document={PRIVACY_POLICY} \/>/);
  const page = read("src/components/legal/LegalPage.jsx");
  assert.match(page, /<LegalDocument document={document}/);
  const dialog = read("src/components/legal/LegalDocumentDialog.jsx");
  assert.match(dialog, /<LegalDocument document={document}/);
  assert.match(dialog, /role="dialog"/);
  assert.match(dialog, /aria-modal="true"/);
  assert.match(dialog, /"Escape"/);
  const css = read("src/styles/legal.css");
  assert.match(css, /\.legal-dialog-header\s*{[^}]*position:\s*sticky/);
  assert.match(css, /\.legal-dialog-footer\s*{[^}]*position:\s*sticky/);
  assert.match(css, /\.legal-dialog-body\s*{[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.legal-placeholder/);
  assert.match(css, /@media \(max-width: \d+px\)/);
});

test("registration links open the matching document and keep their routes", () => {
  const source = read("src/pages/RegisterPage.jsx");
  assert.match(source, /<Link to="\/terms-of-service" target="_blank" rel="noopener noreferrer" onClick={openLegalDocument\("terms"\)}>\s*Terms of Service\s*<\/Link>/);
  assert.match(source, /<Link to="\/privacy-policy" target="_blank" rel="noopener noreferrer" onClick={openLegalDocument\("privacy"\)}>\s*Privacy Policy\s*<\/Link>/);
  assert.match(source, /<LegalDocumentDialog\s+documentId={legalDocumentId}\s+onClose={\(\) => setLegalDocumentId\(null\)}\s*\/>/);
});

test("registration agreement checkbox and validation are unchanged", () => {
  const source = read("src/pages/RegisterPage.jsx");
  assert.match(source, /const \[acceptedTerms, setAcceptedTerms\] = useState\(false\);/);
  assert.match(source, /if \(!acceptedTerms\) {\s*e\.terms = "You must accept the Terms and Privacy Policy";\s*}/);
  assert.match(source, /type="checkbox"\s+id="terms"\s+name="acceptedTerms"\s+checked={acceptedTerms}\s+onChange={\(e\) =>\s+setAcceptedTerms\(e\.target\.checked\)\s+}/);
  assert.equal((source.match(/setAcceptedTerms\(/g) || []).length, 1, "only the checkbox changes acceptance");
  assert.match(source, /{errors\.terms && \(\s*<p className="register-terms-error">/);
});

test("landing footer links open the correct documents", () => {
  const landing = read("src/pages/LandingPage.jsx");
  assert.match(landing, /<Link to="\/privacy-policy">Privacy Policy<\/Link>/);
  assert.match(landing, /<Link to="\/terms-of-service">Terms of Service<\/Link>/);
});

test("reviewer checklist lists every placeholder used in the documents", () => {
  const checklist = read("docs/terms-privacy-review-checklist.md");
  const placeholders = collectLegalPlaceholders([TERMS_OF_SERVICE, PRIVACY_POLICY]);
  assert.ok(placeholders.length >= 5);
  for (const placeholder of placeholders) {
    assert.ok(checklist.includes(placeholder), `checklist is missing ${placeholder}`);
  }
});

const withoutPlaceholders = (text) => text.replace(new RegExp(LEGAL_PLACEHOLDER_PATTERN.source, "g"), "");
const sectionText = (document, pattern) =>
  legalDocumentText({ sections: [document.sections.find((section) => pattern.test(section.heading))] });

test("lawful basis is left entirely to MENRO confirmation, not asserted as fact", () => {
  const purposes = sectionText(PRIVACY_POLICY, /purposes of data collection/i);
  const lawful = purposes.split("\n").find((line) => /lawful basis/i.test(line));
  assert.ok(lawful, "lawful basis line present");
  assert.match(lawful, LEGAL_PLACEHOLDER_PATTERN);
  const asserted = withoutPlaceholders(lawful);
  assert.doesNotMatch(asserted, /consent|Section 1[23]|public authority|based on/i);
  assert.doesNotMatch(withoutPlaceholders(legalDocumentText(PRIVACY_POLICY)), /public authority|processing is based on/i);
});

test("rectification names exactly the profile fields users can edit in the System", () => {
  const rights = sectionText(PRIVACY_POLICY, /data subject rights/i);
  assert.match(rights, /full name, contact number, sector, barangay or sector details, and profile photo/);
  const profilePage = read("src/pages/ProfilePage.jsx");
  assert.match(profilePage, /\/auth\/profile`, {\s*method: "PUT"/);
  for (const field of ["fullName", "contactNumber", "userType", "userTypeDetail", "barangay", "photoURL"]) {
    assert.match(profilePage, new RegExp(`${field}: `));
  }
  assert.doesNotMatch(profilePage, /JSON\.stringify\({[^}]*\b(email|username):/);
});

test("retention section makes no unimplemented anonymization claim", () => {
  const retention = sectionText(PRIVACY_POLICY, /retention/i);
  assert.doesNotMatch(withoutPlaceholders(retention), /anonymi[sz]|restricted form/i);
});

test("profile photo stored on the account record is disclosed", () => {
  const account = sectionText(PRIVACY_POLICY, /account and authentication/i);
  assert.match(account, /profile photo/i);
});

test("checklist flags Terms prohibited-activity statements that the code does not enforce", () => {
  const checklist = read("docs/terms-privacy-review-checklist.md");
  assert.match(checklist, /## Terms §10 prohibited-activity statements not enforced by the System/);
  for (const pattern of [/one account per person/i, /malware/i, /another person's account or identification/i, /invitation links/i]) {
    assert.match(checklist, pattern);
  }
});

test("browser storage and the device account list are described as implemented", () => {
  const account = sectionText(PRIVACY_POLICY, /account and authentication/i);
  assert.doesNotMatch(account, /local storage and removed when you sign out/i);
  assert.match(account, /browser storage/i);
  assert.match(account, /Switch Account/);
  assert.match(account, /remains on the device after you sign out/i);
  assert.match(account, /Remove Account/);
  assert.match(account, /shared device/i);
});

test("password-reset emails sent through Firebase Authentication are disclosed", () => {
  const account = sectionText(PRIVACY_POLICY, /account and authentication/i);
  assert.match(account, /password-reset emails?[^.]*Firebase Authentication/i);
});

test("free-text historical record notes that may name people or organizations are disclosed", () => {
  const records = sectionText(PRIVACY_POLICY, /planting and survival monitoring records/i);
  assert.match(records, /historical planting records/i);
  assert.match(records, /previous monitoring notes/i);
  assert.match(records, /name of the person or organization/i);
});

test("checklist asks reviewers to confirm the device account list disclosure", () => {
  const checklist = read("docs/terms-privacy-review-checklist.md");
  assert.match(checklist, /Switch Account/);
  assert.match(checklist, /shared devices?/i);
});
