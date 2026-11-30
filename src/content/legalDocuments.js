// Terms of Service and Privacy Policy content for the MENRO Bulan
// Geo-Tagged Reforestation Monitoring System.
//
// The content describes only behaviour implemented in this frontend and the
// MENRO backend. Anything that MENRO has not yet confirmed (contact details,
// Data Protection Officer, retention periods, effective date, operational
// policies) is written as a visible "[For MENRO confirmation: ...]"
// placeholder. Every placeholder must also be listed in
// docs/terms-privacy-review-checklist.md (enforced by tests).
//
// Block shapes:
//   { type: "paragraph", text }
//   { type: "list", items: [string | { term, text }] }

export const LEGAL_PLACEHOLDER_PATTERN = /\[For MENRO confirmation:[^\]]*\]/;
const PLACEHOLDER_GLOBAL = new RegExp(LEGAL_PLACEHOLDER_PATTERN.source, "g");

const SYSTEM_NAME = "MENRO Bulan Geo-Tagged Reforestation Monitoring System";

const EFFECTIVE_DATE = "[For MENRO confirmation: effective date of this version]";
const OFFICE_CONTACT =
  "[For MENRO confirmation: official MENRO Bulan office address, telephone number, email address, and office hours]";
const SUPPORT_CHANNEL =
  "[For MENRO confirmation: support channel and expected response time for account and technical concerns]";
const DPO_CONTACT =
  "[For MENRO confirmation: name or designation and contact details of the Data Protection Officer (DPO) of the Municipality of Bulan / MENRO]";
const RETENTION_PERIOD =
  "[For MENRO confirmation: retention period for each record type under the applicable records disposition schedule]";
const DELETION_PROCEDURE =
  "[For MENRO confirmation: procedure and turnaround time for handling requests for access, correction, erasure, or blocking]";
const LAWFUL_BASIS =
  "[For MENRO confirmation: lawful basis relied on for each processing purpose. Draft options for review: consent given at registration; the criteria in Section 12 (personal information) of the Data Privacy Act; the criteria in Section 13 (sensitive personal information, such as government-issued ID numbers); and the ordinance or mandate that authorizes the reforestation program]";
const PROGRAM_RECORDS_AFTER_DELETION =
  "[For MENRO confirmation: whether planting and monitoring records that form part of official program records are kept, anonymized, or restricted after a deletion or blocking request]";
const ELIGIBILITY_RULE =
  "[For MENRO confirmation: minimum age or guardian consent requirement for users who are minors, such as students]";
const SECURITY_MEASURES =
  "[For MENRO confirmation: organizational and physical security measures, breach notification procedure, and hosting region]";
const EMAIL_PROVIDER =
  "[For MENRO confirmation: email delivery provider used in production and its data processing agreement]";
const TERMS_CHANGES =
  "[For MENRO confirmation: how users will be notified of changes to these documents]";
const ACCOUNT_DEACTIVATION_POLICY =
  "[For MENRO confirmation: grounds and procedure for deactivating or reactivating accounts]";

const PRIVACY_REFERENCE =
  "Republic Act No. 10173, the Data Privacy Act of 2012, and its Implementing Rules and Regulations";

export const TERMS_OF_SERVICE = Object.freeze({
  id: "terms",
  path: "/terms-of-service",
  title: "Terms of Service",
  effectiveDate: EFFECTIVE_DATE,
  intro: [
    `These Terms of Service ("Terms") govern your access to and use of the ${SYSTEM_NAME} (the "System"), operated by the Municipal Environment and Natural Resources Office (MENRO) of the Municipality of Bulan, Sorsogon. By creating an account, continuing with Google, or otherwise using the System, you agree to these Terms and acknowledge the Privacy Policy.`,
  ],
  sections: [
    {
      id: "purpose-and-scope",
      heading: "1. Purpose and Scope of the System",
      blocks: [
        { type: "paragraph", text: "The System supports MENRO Bulan's reforestation and tree-planting program. It is used to:" },
        {
          type: "list",
          items: [
            "receive, review, approve, and release seedling requests;",
            "schedule tree-planting events and register event participants;",
            "record planting reports with geo-tagged photo evidence;",
            "monitor the survival and condition of planted trees over time; and",
            "produce maps, analytics, and reports on reforestation progress for MENRO.",
          ],
        },
        { type: "paragraph", text: "These Terms apply to all users of the System, including registered Participants, MENRO Staff, MENRO Administrators, and guests who join a planting event through an invitation link." },
      ],
    },
    {
      id: "account-registration",
      heading: "2. Account Registration and Eligibility",
      blocks: [
        { type: "paragraph", text: "You may register with an email address and password, or continue with a Google account. Registration requires your full name, a username, your email address, a Philippine mobile number, and the sector you represent. Depending on your sector, you must also select your barangay in Bulan or give the name of your organization, school, office, or company. The registration location is fixed to Bulan, Sorsogon." },
        { type: "paragraph", text: "Accounts registered with email and password must verify their email address before signing in. Google sign-up users must complete their profile before using the System." },
        { type: "paragraph", text: "New accounts are created with the Participant role. You must agree to these Terms and the Privacy Policy to complete registration." },
        { type: "paragraph", text: `Eligibility: ${ELIGIBILITY_RULE}` },
      ],
    },
    {
      id: "user-responsibilities",
      heading: "3. User Responsibilities",
      blocks: [
        { type: "paragraph", text: "As a user of the System you agree to:" },
        {
          type: "list",
          items: [
            "provide information that is true, complete, and current, and update your profile when it changes;",
            "use the System only for MENRO Bulan reforestation activities;",
            "take care of seedlings released to you and plant them at the approved planting site;",
            "submit planting reports and monitoring updates only for planting activities you actually took part in; and",
            "follow the instructions of MENRO personnel during events, seedling release, and monitoring.",
          ],
        },
      ],
    },
    {
      id: "role-based-access",
      heading: "4. Role-Based Access and Authorized Use",
      blocks: [
        { type: "paragraph", text: "Access to features and records is controlled by your assigned role. The System checks your role on every request to its server." },
        {
          type: "list",
          items: [
            { term: "Participant", text: "submits seedling requests and request letters, joins planting events, submits planting reports and survival monitoring updates, and views their own records and notifications." },
            { term: "Staff", text: "MENRO personnel who review seedling requests, schedule and release seedlings, review planting reports and monitoring observations, manage planting sites and events, and view registered users and reports." },
            { term: "Administrator", text: "MENRO personnel who give final approval of seedling requests, manage user roles and account status, and have the additional access described in the Privacy Policy." },
            { term: "Event guest", text: "a person who joins a specific planting event through an invitation link without creating an account; guests can only view that event and submit their own planting contributions for it." },
          ],
        },
        { type: "paragraph", text: "Roles are assigned only by an Administrator. You may use only the features and records made available to your role, and only for MENRO purposes." },
      ],
    },
    {
      id: "seedling-requests",
      heading: "5. Seedling Requests and Distribution",
      blocks: [
        { type: "paragraph", text: "Participants may request seedlings through the request wizard. A request includes requester and address details, the purpose of the request, the species and quantity requested, the preferred release date and method, the proposed planting site, a care and maintenance plan, a valid identification document type and number, and a request letter file." },
        {
          type: "list",
          items: [
            "Staff review the request and may return it to you for correction, which you may then resubmit.",
            "An Administrator gives final approval or rejection. Approval schedules the related tree-planting event.",
            "Seedling stock is deducted only when Staff record the actual release of seedlings.",
            "Requested quantities depend on available inventory and are not guaranteed until approved and released.",
            "Release schedules may be changed through the System's rescheduling workflow when a release cannot proceed as planned.",
          ],
        },
      ],
    },
    {
      id: "planting-reports",
      heading: "6. Planting Reports and Historical Planting Records",
      blocks: [
        { type: "paragraph", text: "After seedlings are released for an event, participants and invited guests submit planting contributions stating the species, quantity planted, and planting date, together with photo evidence. Contributions are combined into the event's planting report, which Staff review and may accept, reject, or return for correction." },
        { type: "paragraph", text: "Accepted planting reports, their photos, and their review history become part of MENRO's historical planting records and are used for maps, analytics, and program reports. Submitted reports cannot be deleted by the submitter." },
      ],
    },
    {
      id: "geo-tagged-verification",
      heading: "7. Geo-Tagged Planting Verification",
      blocks: [
        { type: "paragraph", text: "Planting evidence must be a photo that carries location data. The System automatically reads the photo's embedded (EXIF) GPS coordinates and capture time, or uses your device's location when you take the photo with the System's in-app camera, and then:" },
        {
          type: "list",
          items: [
            "rejects photos without readable GPS data, photos located outside the Municipality of Bulan, screenshots, duplicate photos, and photos with a future capture time;",
            "compares the photo location with the registered planting site and flags photos taken outside the site; and",
            "requires a minimum location accuracy for photos taken with the in-app camera.",
          ],
        },
        { type: "paragraph", text: "Automated checks only flag or reject evidence. The final decision on every report is made by MENRO Staff." },
      ],
    },
    {
      id: "survival-monitoring",
      heading: "8. Tree Survival Monitoring",
      blocks: [
        { type: "paragraph", text: "After planting, participants submit monitoring observations at the schedules set by the System. An observation records the number of healthy, damaged, and dead trees, the resulting survival rate and condition, and a geo-tagged photo. Staff review each observation and may approve it, reject it, or return it for rechecking. The System sends reminders when an observation is due." },
      ],
    },
    {
      id: "accuracy-and-authenticity",
      heading: "9. Accuracy and Authenticity of Submitted Information",
      blocks: [
        { type: "paragraph", text: "By submitting any information, document, or photo, you confirm that it is accurate, that it is your own or that you are authorized to submit it, and that photos have not been edited, staged, or reused from another activity. MENRO may verify submissions against site records, photo metadata, and on-site inspection, and may reject or return submissions that cannot be verified." },
      ],
    },
    {
      id: "prohibited-activities",
      heading: "10. Prohibited Activities",
      blocks: [
        { type: "paragraph", text: "You must not:" },
        {
          type: "list",
          items: [
            "submit false, altered, borrowed, or duplicated photos, coordinates, documents, or identification details;",
            "misrepresent planted quantities, tree survival counts, or planting locations;",
            "register more than one account to obtain additional seedlings, or use another person's account or identification;",
            "attempt to access records, features, or accounts that your role does not allow;",
            "share event invitation links with people who are not taking part in the event;",
            "upload files containing malware or content unrelated to the reforestation program; or",
            "interfere with, overload, or attempt to bypass the System's security, verification, or rate limits.",
          ],
        },
      ],
    },
    {
      id: "account-security",
      heading: "11. Account Security and Misuse",
      blocks: [
        { type: "paragraph", text: "You are responsible for keeping your password and Google account secure and for all activity under your account. Report any suspected unauthorized use to MENRO immediately." },
        { type: "paragraph", text: `An Administrator may set an account to inactive or change its role. Inactive accounts cannot use the System. ${ACCOUNT_DEACTIVATION_POLICY}` },
      ],
    },
    {
      id: "administrative-review",
      heading: "12. Administrative Review and Approval",
      blocks: [
        { type: "paragraph", text: "Seedling requests, planting reports, and monitoring observations are subject to review by MENRO Staff and, where required, final approval by an Administrator. Reviewers may approve, reject, or return a submission with remarks. Review actions, role changes, and account status changes are recorded with the reviewer's identity and time." },
      ],
    },
    {
      id: "system-limitations",
      heading: "13. System Limitations",
      blocks: [
        {
          type: "list",
          items: [
            "The System depends on internet access, browser camera and location permissions, and third-party cloud services; it may be unavailable during outages or maintenance, and photo uploads may be temporarily paused.",
            "GPS positions from phones and cameras can be inaccurate. Automated verification may flag valid evidence or miss problems, which is why Staff review all submissions.",
            "Maps, analytics, and survival figures are based on submitted and reviewed data and may not reflect conditions on the ground.",
            "Features may be added, changed, or removed as the program requires.",
          ],
        },
        { type: "paragraph", text: `Changes to these Terms: ${TERMS_CHANGES}` },
      ],
    },
    {
      id: "contact-and-support",
      heading: "14. Contact and Support Information",
      blocks: [
        { type: "paragraph", text: "For questions about these Terms, your account, or the reforestation program, contact the Municipal Environment and Natural Resources Office, Municipality of Bulan, Sorsogon:" },
        { type: "list", items: [OFFICE_CONTACT, SUPPORT_CHANNEL] },
        { type: "paragraph", text: `Personal data in the System is handled under ${PRIVACY_REFERENCE}, as described in the Privacy Policy.` },
      ],
    },
  ],
});

export const PRIVACY_POLICY = Object.freeze({
  id: "privacy",
  path: "/privacy-policy",
  title: "Privacy Policy",
  effectiveDate: EFFECTIVE_DATE,
  intro: [
    `This Privacy Policy explains how the Municipal Environment and Natural Resources Office (MENRO) of the Municipality of Bulan, Sorsogon, as personal information controller, collects, uses, stores, and protects personal data in the ${SYSTEM_NAME} (the "System"), in accordance with ${PRIVACY_REFERENCE}.`,
  ],
  sections: [
    {
      id: "registration-information",
      heading: "1. Personal Information Collected During Registration",
      blocks: [
        { type: "paragraph", text: "When you register, the System collects:" },
        {
          type: "list",
          items: [
            "full name, username, and email address;",
            "Philippine mobile number;",
            "sector (for example Barangay Official, Volunteer, Organization Member, Student / School Representative, Government Employee, Private Sector Representative, or Other);",
            "barangay in Bulan (for Barangay Officials and Volunteers), or the name of your organization, school, office, or company, or your own description of your sector; and",
            "province and municipality, which are fixed to Sorsogon and Bulan.",
          ],
        },
        { type: "paragraph", text: "Event guests who join through an invitation link provide their full name and contact number for that event only." },
      ],
    },
    {
      id: "account-information",
      heading: "2. Account and Authentication Information",
      blocks: [
        {
          type: "list",
          items: [
            { term: "Sign-in", text: "accounts are managed by Google Firebase Authentication. Passwords are handled by Firebase Authentication and are not stored in the System's database. If you continue with Google, the System receives your name, email address, and profile photo link from Google; it never receives your Google password." },
            { term: "Account record", text: "your role (Participant, Staff, or Administrator), account status (active or inactive), email verification status, the profile photo you upload on your Profile page (stored with your account record), and the dates your account was created, updated, and last signed in." },
            { term: "Emails", text: `the System sends email verification and welcome messages to your email address through an email delivery service. ${EMAIL_PROVIDER} If you use "Forgot password?", the password-reset email is sent by Google Firebase Authentication.` },
            { term: "Your browser", text: "after sign-in, your session token and profile are kept in your browser storage and removed when you sign out; display settings are also kept in your browser. Event guest sessions are kept in browser session storage." },
            { term: "Accounts on this device", text: "so you can use Switch Account, the browser also keeps a list of accounts that have signed in on it: each account's identifier, name, email address, profile photo link, and when it was last used. The list never contains passwords or sign-in tokens. It remains on the device after you sign out, and anyone using the same browser can see it, until you remove an account through Switch Account and Remove Account or clear your browser data. On a shared device, remove your account from the list when you finish." },
            { term: "Security records", text: "requests to the server are rate-limited using your network address, and changes to user roles and account status are logged with the Administrator who made them." },
          ],
        },
      ],
    },
    {
      id: "documents-and-request-letters",
      heading: "3. Submitted Documents and Request Letters",
      blocks: [
        { type: "paragraph", text: "A seedling request collects the requester's name, sector, contact number, and address (province, municipality, barangay, and street, purok, or sitio); the purpose of the request; requested species and quantities; preferred release date and method; planting site details (name, location, area, optional coordinates, and whether the area is a coconut farm); the planned caretaker, monitoring frequency, and maintenance plan; and event details where applicable." },
        {
          type: "list",
          items: [
            { term: "Request letter", text: "one file in PDF, JPEG, PNG, or DOCX format of up to 10 MB. The System checks that the file's extension, type, and contents match, and stores it in private cloud storage that is not publicly accessible." },
            { term: "Identification", text: "the type of valid ID, the ID number, and, for School IDs, the school or institution name. The System does not ask for an image of your ID. The ID number is encrypted (AES-256-GCM) before storage and is normally shown only in masked form." },
          ],
        },
      ],
    },
    {
      id: "photos-and-evidence",
      heading: "4. Uploaded Photos and Planting Evidence",
      blocks: [
        { type: "paragraph", text: "Planting and monitoring photos are uploaded as evidence. For each planting evidence photo the System stores the image together with information read from its embedded (EXIF) metadata: GPS coordinates, capture date, time, and time offset, device make and model, editing software name, and orientation. It also stores a SHA-256 fingerprint of the image to detect duplicate submissions, and the results of the automated verification checks. Monitoring photos are stored with their GPS coordinates, capture time, file name, and file size." },
        { type: "paragraph", text: "Photos may show people, places, or property near the planting site. Avoid capturing people's faces or other personal details that are not needed as evidence." },
      ],
    },
    {
      id: "location-information",
      heading: "5. GPS Coordinates and Location Information",
      blocks: [
        {
          type: "list",
          items: [
            "GPS coordinates are read from the EXIF metadata of uploaded photos.",
            "When you use the in-app camera, the System asks for your browser's permission to use the camera and your device location, and records the latitude, longitude, location accuracy, and capture time. You can refuse permission, but geo-tagged evidence cannot then be captured with the in-app camera.",
            "Optional planting site coordinates may be entered in a seedling request.",
            "Coordinates are compared with the Municipality of Bulan boundary and the registered planting site, and are shown on maps to authorized MENRO personnel.",
          ],
        },
        { type: "paragraph", text: "The System does not track your location in the background; location is collected only when you submit evidence or enter coordinates." },
      ],
    },
    {
      id: "monitoring-records",
      heading: "6. Planting and Survival Monitoring Records",
      blocks: [
        { type: "paragraph", text: "The System keeps records of planting contributions (species, quantity, planting date, event, site, and evidence), planting report status and review remarks, and survival monitoring observations (healthy, damaged, and dead tree counts, survival rate, condition, photo, location, and review history). MENRO personnel may also encode historical planting records of plantings made before the System; their free-text fields, such as the organizer, remarks, and previous monitoring notes, may contain the name of the person or organization that planted or monitored the trees. Each record is linked to the participant or guest who submitted it and to the MENRO personnel who reviewed it. The System also creates in-app notifications about your requests, events, reports, and monitoring schedules." },
      ],
    },
    {
      id: "purposes",
      heading: "7. Purposes of Data Collection and Processing",
      blocks: [
        { type: "paragraph", text: "Personal data is processed to:" },
        {
          type: "list",
          items: [
            "create and secure your account and apply role-based access;",
            "evaluate, approve, schedule, and release seedling requests and confirm the identity of requesters;",
            "organize planting events and contact participants about them;",
            "verify that planting and monitoring evidence is genuine and was taken at the correct site;",
            "track tree survival and produce maps, analytics, and reports for MENRO's reforestation program; and",
            "detect and prevent misuse, duplicate submissions, and unauthorized access.",
          ],
        },
        { type: "paragraph", text: `Lawful basis: ${LAWFUL_BASIS}` },
        { type: "paragraph", text: "Personal data is not sold and is not used for purposes unrelated to the reforestation program." },
      ],
    },
    {
      id: "authorized-access",
      heading: "8. Authorized Access to Collected Information",
      blocks: [
        {
          type: "list",
          items: [
            { term: "Participants", text: "can see their own profile, requests, request letters, planting contributions, monitoring records, and notifications." },
            { term: "Staff", text: "can see the list of registered users, seedling requests and request letters, planting reports and evidence photos, monitoring records, sites, events, and reports. Staff do not see identification details." },
            { term: "Administrators", text: "have the same access as Staff, can change user roles and account status, and can see the masked ID number. Only an Administrator can deliberately reveal a full ID number, and every reveal is logged." },
            { term: "Event guests", text: "can see only the event they were invited to and their own contributions." },
          ],
        },
        { type: "paragraph", text: "Information may also be disclosed when required by law or by a lawful order of a court or government authority." },
      ],
    },
    {
      id: "storage-and-security",
      heading: "9. Data Storage and Security",
      blocks: [
        { type: "paragraph", text: "Data is stored in Google Firebase services: Firebase Authentication (accounts), Cloud Firestore (records), and a private Cloud Storage bucket (request letters). Evidence photos are stored either in that private bucket or in the System server's own upload storage, depending on how the System is deployed." },
        { type: "paragraph", text: "Security measures implemented in the System:" },
        {
          type: "list",
          items: [
            "the database and file storage reject direct access from browsers; all access goes through the System's server, which verifies your sign-in and role on every request;",
            "evidence photos and request letters are served only to the owner and to authorized MENRO personnel;",
            "ID numbers are encrypted and masked, and full reveals are logged;",
            "uploads are checked for file type, size, and content, and repeated requests are rate-limited; and",
            "role changes, account status changes, and review decisions are recorded.",
          ],
        },
        { type: "paragraph", text: `No system can be guaranteed to be completely secure. ${SECURITY_MEASURES}` },
      ],
    },
    {
      id: "retention-and-deletion",
      heading: "10. Data Retention and Deletion Procedures",
      blocks: [
        { type: "paragraph", text: "Personal data is kept only for as long as needed for the purposes in this Policy and for MENRO's public records obligations." },
        { type: "list", items: [RETENTION_PERIOD, DELETION_PROCEDURE] },
        { type: "paragraph", text: `The System does not provide self-service account deletion. An Administrator can set an account to inactive, which stops it from being used. Requests to delete or block personal data are handled by MENRO. ${PROGRAM_RECORDS_AFTER_DELETION}` },
      ],
    },
    {
      id: "data-subject-rights",
      heading: "11. Your Data Subject Rights",
      blocks: [
        { type: "paragraph", text: "Under the Data Privacy Act of 2012 you have the:" },
        {
          type: "list",
          items: [
            { term: "Right to be informed", text: "whether and how your personal data is processed, as described in this Policy;" },
            { term: "Right to access", text: "your personal data and information about how it is processed;" },
            { term: "Right to object", text: "to processing, including processing based on consent, subject to legal and program obligations;" },
            { term: "Right to erasure or blocking", text: "of personal data that is incomplete, outdated, false, unlawfully obtained, or no longer necessary;" },
            { term: "Right to damages", text: "for damage sustained from inaccurate, incomplete, outdated, false, unlawfully obtained, or unauthorized use of personal data;" },
            { term: "Right to rectification", text: "of inaccurate or incomplete personal data; on your Profile page you can edit your full name, contact number, sector, barangay or sector details, and profile photo; your email address, username, and other records can be corrected only by request to MENRO;" },
            { term: "Right to data portability", text: "to obtain a copy of your personal data in an electronic, commonly used format; and" },
            { term: "Right to file a complaint", text: "with the National Privacy Commission if you believe your personal data has been mishandled." },
          ],
        },
        { type: "paragraph", text: "To exercise these rights, contact MENRO using the details in the next section." },
      ],
    },
    {
      id: "privacy-contact",
      heading: "12. Contact Information for Privacy-Related Concerns",
      blocks: [
        { type: "paragraph", text: "For questions, requests, or complaints about your personal data, contact:" },
        { type: "list", items: [DPO_CONTACT, OFFICE_CONTACT] },
        { type: "paragraph", text: `Changes to this Policy: ${TERMS_CHANGES}` },
      ],
    },
  ],
});

export const LEGAL_DOCUMENTS = Object.freeze({
  terms: TERMS_OF_SERVICE,
  privacy: PRIVACY_POLICY,
});

function blockText(block) {
  if (block.type === "list") {
    return block.items
      .map((item) => (typeof item === "string" ? item : `${item.term}: ${item.text}`))
      .join("\n");
  }
  return block.text;
}

export function legalDocumentText(document) {
  return [
    document.title || "",
    document.effectiveDate || "",
    ...(document.intro || []),
    ...document.sections.flatMap((section) => [section.heading, ...section.blocks.map(blockText)]),
  ].join("\n");
}

export function splitLegalPlaceholders(text) {
  const parts = [];
  let lastIndex = 0;
  for (const match of String(text).matchAll(PLACEHOLDER_GLOBAL)) {
    if (match.index > lastIndex) parts.push({ text: text.slice(lastIndex, match.index), placeholder: false });
    parts.push({ text: match[0], placeholder: true });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length || parts.length === 0) {
    parts.push({ text: text.slice(lastIndex), placeholder: false });
  }
  return parts;
}

export function collectLegalPlaceholders(documents) {
  const found = new Set();
  for (const document of documents) {
    for (const match of legalDocumentText(document).matchAll(PLACEHOLDER_GLOBAL)) found.add(match[0]);
  }
  return [...found];
}
