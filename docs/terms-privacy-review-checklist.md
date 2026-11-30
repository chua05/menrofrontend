# Terms of Service and Privacy Policy — MENRO Review Checklist

The Terms of Service and Privacy Policy (`src/content/legalDocuments.js`) are a
**draft for MENRO review**. They must not be published as final until every
item below has been confirmed or replaced by MENRO Bulan and, where applicable,
the Municipality's Data Protection Officer or legal office.

Each placeholder appears in the documents exactly as written below and is shown
to users with a highlighted "[For MENRO confirmation: …]" marker. To resolve an
item, replace the placeholder constant in `src/content/legalDocuments.js` with
the confirmed text, then remove the item from this list (the test
`tests/legalDocuments.test.js` checks that every placeholder still in the
documents is listed here).

## Placeholders shown in the documents

| # | Placeholder (verbatim) | Appears in | Owner / notes |
|---|---|---|---|
| 1 | `[For MENRO confirmation: effective date of this version]` | Terms and Privacy header | Set on publication. |
| 2 | `[For MENRO confirmation: official MENRO Bulan office address, telephone number, email address, and office hours]` | Terms §14, Privacy §12 | No official contact details exist in the code base; do not reuse personal numbers. |
| 3 | `[For MENRO confirmation: support channel and expected response time for account and technical concerns]` | Terms §14 | Who handles account lock-outs, password resets, and system errors. |
| 4 | `[For MENRO confirmation: name or designation and contact details of the Data Protection Officer (DPO) of the Municipality of Bulan / MENRO]` | Privacy §12 | Required by RA 10173 / NPC Circular on DPO registration. |
| 5 | `[For MENRO confirmation: retention period for each record type under the applicable records disposition schedule]` | Privacy §10 | Accounts, seedling requests, request letters, ID records, evidence photos, monitoring records, audit/access logs, notifications. The System currently has no automatic deletion. |
| 6 | `[For MENRO confirmation: procedure and turnaround time for handling requests for access, correction, erasure, or blocking]` | Privacy §10 | The System has no self-service deletion or data export; requests are manual. |
| 7 | `[For MENRO confirmation: lawful basis relied on for each processing purpose. Draft options for review: consent given at registration; the criteria in Section 12 (personal information) of the Data Privacy Act; the criteria in Section 13 (sensitive personal information, such as government-issued ID numbers); and the ordinance or mandate that authorizes the reforestation program]` | Privacy §7 | No lawful basis is asserted as fact; the draft options are inside the placeholder. Confirm with the legal office / DPO. |
| 8 | `[For MENRO confirmation: minimum age or guardian consent requirement for users who are minors, such as students]` | Terms §2 | The sector list includes "Student / School Representative"; registration has no age check. |
| 9 | `[For MENRO confirmation: grounds and procedure for deactivating or reactivating accounts]` | Terms §11 | Admins can set accounts inactive (implemented); the policy is not defined. |
| 10 | `[For MENRO confirmation: how users will be notified of changes to these documents]` | Terms §13, Privacy §12 | No in-app mechanism exists to re-collect consent after changes. |
| 11 | `[For MENRO confirmation: organizational and physical security measures, breach notification procedure, and hosting region]` | Privacy §9 | Only code-level measures are described in the draft. |
| 12 | `[For MENRO confirmation: email delivery provider used in production and its data processing agreement]` | Privacy §2 | Backend sends verification/welcome emails through Resend when `MAIL_PROVIDER=resend` is configured (`menrobackend/src/services/email.service.js`). |
| 13 | `[For MENRO confirmation: whether planting and monitoring records that form part of official program records are kept, anonymized, or restricted after a deletion or blocking request]` | Privacy §10 | The System has no anonymization feature; deactivation (inactive status) is the only implemented control. |

## Terms §10 prohibited-activity statements not enforced by the System

These rules appear in Terms §10 (Prohibited Activities) and §3 (User Responsibilities) as conduct rules only. The code does not enforce them, so MENRO must confirm it wants them as policy and how breaches will be handled:

- [ ] **One account per person** — "register more than one account to obtain additional seedlings". Registration only rejects a duplicate email address; there is no check for the same person, contact number, or ID across accounts.
- [ ] **Use of another person's account or identification** — no identity verification beyond email verification; ID numbers on seedling requests are not checked against any registry.
- [ ] **Sharing event invitation links** — guest invitation links work for anyone holding them until they expire or are revoked.
- [ ] **Malware or unrelated content** — uploads are checked for file type, size, and matching contents (and images for GPS/screenshot/duplicates), but files are not scanned for malware and content relevance is judged only by Staff review.
- [ ] **False, altered, or borrowed photos, documents, and coordinates; misrepresented quantities or survival counts** — partly detected (EXIF GPS, Bulan boundary, site match, duplicate hash, screenshot and future-timestamp checks); otherwise relies on Staff review.
- [ ] **Following MENRO personnel instructions / caring for released seedlings** (Terms §3) — not tracked by the System.
- [ ] Sanctions for breaches (rejection, deactivation, other action) — see placeholder 9.

## Statements to verify against the deployed configuration

These are described from the code but depend on how production is configured:

- [ ] Evidence photos are stored either in the private Cloud Storage bucket or in the backend server's upload folder (`EVIDENCE_STORAGE_PROVIDER`, `menrobackend/src/config/evidenceStorage.js`). Confirm which one production uses.
- [ ] Request letters require the private cloud bucket (`menrobackend/src/config/requestLetterStorage.js`). Confirm request-letter storage is enabled in production.
- [ ] Identification number encryption keys are configured and managed by MENRO (`menrobackend/src/services/requestIdentification.service.js`).
- [ ] Event guest invitation links and their expiry are acceptable as a way to collect guest names and contact numbers.
- [ ] **Switch Account device list** (Privacy §2, "Accounts on this device"): each signed-in account's identifier, name, email, profile photo link, and last-used time stay in the browser's local storage after sign-out (`menro_remembered_accounts_v1`, `src/utils/rememberedAccounts.js`) until removed through Switch Account → Remove Account or cleared with browser data. They are visible to the next user on shared devices. Confirm this is acceptable and whether shared office devices need guidance.
- [ ] Password-reset emails are sent by Google Firebase Authentication (`src/services/passwordReset.js`), not the System's email delivery service. Confirm the Firebase email template and sender.
- [ ] Historical planting records (organizer, remarks, previous monitoring notes) are free text and may name the people or organizations that planted or monitored the trees. Confirm encoders are guided on what to record.

## Known gaps to decide on (not changed in this task)

- [ ] **Google sign-up has no Terms/Privacy agreement step.** Users who "Continue with Google" on the register or login page go to the Complete Profile page, which has no agreement checkbox. Decide whether consent must be collected there (this task did not change the Google/complete-profile workflow).
- [ ] **Event guests** join through an invitation link without seeing the Terms or Privacy Policy. Decide whether a notice is needed on the guest join form.
- [ ] Acceptance of the Terms is not stored with a version or timestamp on the user record; decide whether MENRO needs proof of consent.
- [ ] Section 13 (sensitive personal information) basis for collecting government ID numbers on seedling requests.

## Sign-off

| Reviewer | Role | Date | Notes |
|---|---|---|---|
| | MENRO Bulan | | |
| | Data Protection Officer | | |
| | Legal office | | |
