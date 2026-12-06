<!-- converted from MENRO-Test-Cases-Prototype-2-75-Percent.docx -->


CAPSTONE TESTING: TEST CASES

Note: 26 test cases covering core modules for Prototype 2 (75%).

| Project Title: | Web-Based Geo-Tagged Reforestation Monitoring System for the Municipal Environment and Natural Resources Office of Bulan, Sorsogon |
| --- | --- |
| Course & Block: |  |
| Date: | November 9, 2026 |
| Panel Member / Tester: |  |
| Test Case ID | Title / Objective | Requirement ID (trace to SRS/ Backlog/ WBS) | Module / Feature | Test Type (Unit/ Integration/ System/ UAT) | Priority (H/ M/ L) | Severity (Critical/ Major/ Minor) | Preconditions / Setup | Test Data | Test Steps | Expected Result | Acceptance Criteria | Tester’s Signature |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SAMPLE: TC-AUTH-001 | User can login with valid credentials | REQ-AUTH-01 | Authentication | System | H | Major | Verified account exists | email=user@test.com password=P@ssw0rd! | 1) Open login page
2) Enter email & password
3) Click Login | Redirect to dashboard within 2s; session created | HTTP 200; token saved; username displayed |  |
| TC-AUTH-001 | Verified participant can log in using email and password | REQ-AUTH-01 | Authentication | System | H | Critical | An active participant account exists and its email is verified | Valid participant email and password | 1) Open the login page
2) Enter the verified email and password
3) Click Login
4) Open a protected participant page | Firebase signs in the participant, the backend verifies the ID token and active profile, and the participant dashboard opens | Login succeeds; role comes from the backend profile; protected participant route is accessible |  |
| TC-AUTH-002 | New participant can sign in using Google and complete the profile | REQ-AUTH-02 | Google Sign-In and Profile | Integration | H | Major | A Google account not yet registered in the system is available | Google account and required participant profile details | 1) Click Continue with Google
2) Choose the Google account
3) Allow the system to create the participant profile
4) Complete the required profile fields | A participant profile is created with participant role and the user is sent to profile completion before protected features | No privileged role can be selected; completed profile is saved under the authenticated UID |  |
| TC-AUTH-003 | Unverified email and password participant is blocked | REQ-AUTH-03 | Email Verification | Integration | H | Critical | An active participant account exists but its email is not verified | Unverified participant credentials | 1) Sign in using the unverified account
2) Attempt to open a protected API-backed page
3) Request a new verification email | The backend denies protected access and the UI explains that email verification is required | Protected request returns 403; no participant data is returned; resend verification action is available |  |
| TC-SEC-004 | Client role values cannot bypass backend authorization | REQ-SEC-01 | Role-Based Authorization | Integration | H | Critical | An active participant account and an Admin-only endpoint are available | Participant ID token with a modified or spoofed frontend role value | 1) Change the client-side role value to admin
2) Call an Admin-only endpoint directly
3) Inspect the response | The backend reads the role from the stored user profile and denies the participant | Request returns 403 and no privileged action or data change occurs |  |
| TC-USER-005 | Admin can manage user role and account status | REQ-USER-01 | User Management | Integration | H | Critical | An Admin account and a target user account exist | Target UID; valid role; active and inactive status values | 1) Open Registered Users
2) Change the target user's role
3) Set the account to inactive
4) Attempt to use the inactive account | Role and status changes are saved with an audit record, and inactive access is denied | Only Admin can change role or status; audit log stores actor and old and new values; inactive token is rejected |  |
| TC-REQ-006 | Participant submits a valid seedling request | REQ-REQ-01 | Seedling Requests | System | H | Major | Participant profile is complete; active inventory and planting site in the same barangay exist | Species and quantity, barangay, planting site, proposed date, and expected participants | 1) Open Request Seedlings
2) Select available seedlings and quantities
3) Select the matching planting site
4) Enter event details
5) Submit | One Pending request is created with its request number, requested items, site, and event proposal | HTTP 201; request appears in My Requests; mismatched barangay and site combinations are rejected |  |
| TC-REQ-007 | Staff review and Admin approval create a scheduled event | REQ-REQ-02 | Request Review and Event Creation | Integration | H | Critical | A valid Pending request exists | Staff account, Admin account, request ID | 1) Review the request as Staff
2) Confirm the request becomes Reviewed
3) Approve it as Admin
4) Open the event calendar | The request becomes Approved and a linked scheduled event is created without deducting stock | Review and decision roles remain separate; event keeps source request and allocation details; inventory is unchanged until release |  |
| TC-DIST-008 | Staff release updates inventory, distribution, event allocation, and notification atomically | REQ-DIST-01 | Distribution and Inventory | Integration | H | Critical | An Approved request and sufficient active inventory exist | Approved request with one or more release quantities | 1) Release the approved request as Staff
2) Open inventory
3) Open distributions and the linked event
4) Check participant notifications | Stock is deducted once, a Released distribution is created, event allocation is marked released, and the participant is notified | All linked records agree on released quantities; invalid release leaves every record unchanged; repeated release does not duplicate the transaction |  |
| TC-PHOTO-009 | Planting evidence requires original EXIF GPS and never substitutes device GPS | REQ-PHOTO-01 | Planting Report Photo Verification | System | H | Critical | Participant has a released event allocation and a registered planting site | Original geotagged image and a separate image without EXIF GPS | 1) Select Take Photo or Upload Existing Photos
2) Confirm previews appear
3) Submit the geotagged image
4) Try the non-geotagged image while device coordinates are available | The original photo can be uploaded and verified from its metadata; the non-geotagged photo remains previewable but cannot be accepted as location proof | Server stores photo EXIF coordinates; client or device coordinates do not replace missing EXIF GPS; the UI separates upload validity from location verification |  |
| TC-PHOTO-010 | Photo outside the registered planting site is submitted for MENRO review | REQ-PHOTO-02 | Geo-Tag Verification | Integration | H | Major | A valid original photo contains GPS inside Bulan but outside the assigned site | Photo EXIF coordinates outside the site polygon or radius | 1) Upload the photo
2) Review the location message and map
3) Submit the report
4) Open the report as Staff or Admin | The system preserves the real EXIF coordinates, marks the submission Needs Review, and keeps the image visible | No silent verification occurs; distance and site mismatch are shown; authorized reviewer can accept or reject the submission |  |
| TC-PHOTO-011 | Duplicate planting image is rejected | REQ-PHOTO-03 | Duplicate Evidence Detection | Integration | H | Major | A planting image has already been saved as evidence | The exact same image bytes uploaded again | 1) Submit the original image once
2) Upload the same file in another planting submission
3) Inspect the response and records | The second upload is rejected as duplicate evidence | Duplicate hash is detected; no duplicate photo file, contribution, or quantity is counted |  |
| TC-REPORT-012 | Staff or Admin accepts or rejects a submission needing review | REQ-REPORT-01 | Planting Report Review | Integration | H | Critical | A planting contribution has Needs Review and Pending Review statuses | Reviewer UID; acceptance remarks or rejection reason | 1) Open the planting report details
2) Select the flagged submission
3) Accept it and verify totals
4) Repeat with another submission and reject with a reason | Acceptance counts the quantity without hiding automated findings; rejection records the reason and reopens the quantity for reporting | Authenticated reviewer and time are saved; verification result stays truthful; parent progress and event quantities are recalculated |  |
| TC-MON-013 | Participant records scheduled tree survival monitoring using EXIF evidence | REQ-MON-01 | Tree Survival Monitoring | System | H | Major | A completed planting report is eligible and its monitoring date is due | Healthy, damaged, and dead counts; maturity status; remarks; original geotagged monitoring photo | 1) Open Survival Monitoring
2) Select the eligible report
3) Enter condition counts and maturity
4) Upload and verify the monitoring photo
5) Submit | A monitoring history entry is added with survival rate, EXIF location comparison, remarks, and next monitoring date | Counts equal planted quantity; non-geotagged image is rejected; next date follows the schedule; monitoring ends after the two-year criterion |  |
| TC-AN-014 | Dashboard and analytics use connected operational records | REQ-AN-01 | Dashboard and Analytics | System | M | Major | Released distributions, completed or reviewed planting submissions, sites, events, and monitoring records exist | Barangay and date filters | 1) Open the management dashboard
2) Compare seedlings, distributed, planted, survival, report, and event KPIs with source records
3) Change filters
4) Inspect charts and maps | KPIs, trends, barangay coverage, survival values, event statistics, and map markers update from the same filtered records | No invented chart points; totals agree with source records; empty filters show an understandable no-data state |  |
| TC-PDF-015 | Authorized user generates and downloads a PDF report | REQ-REP-01 | Reports and PDF Download | System | H | Major | Staff or Admin is signed in and qualifying system records exist | Report type and valid date range or event filter | 1) Open Reports
2) Choose a report type and filters
3) Generate the report
4) Download the PDF
5) Attempt the same endpoint as Participant | A report history record and downloadable PDF are produced for Staff or Admin; Participant access is denied | PDF response uses application/pdf and expected filename; report uses real filtered rows; unauthorized request returns 403 |  |
| TC-AUTH-016 | Registered user can reset a forgotten password | REQ-AUTH-04 | Password Reset | System | M | Major | An email and password account exists | Registered email; unregistered email; blank email | 1) Open the login page
2) Click Forgot password with a blank email
3) Enter the registered email and request a reset
4) Open the reset link from the email and set a new password
5) Log in with the new password | A blank email is blocked with a message; a password reset email is sent for the registered email and the new password works | Firebase reset email is sent; the old password no longer works; the message does not reveal whether an email is registered |  |
| TC-INV-017 | Staff adds seedling stock and adjusts quantities | REQ-INV-01 | Seedling Inventory | Integration | H | Major | Staff and Admin accounts exist | New species with quantity 500; adjustment to 20; quantity -5; quantity 12.5 | 1) Open Seedlings as Staff
2) Add a new seedling item
3) Adjust its stock to a low quantity
4) Try a negative and a decimal quantity
5) Try adding an item as Admin | The item is saved with current, reserved and available quantities; low stock creates a Low Seedling Stock notification; invalid quantities are rejected | Quantity must be a whole number and cannot be negative; only Staff can add, edit, archive or restore inventory (Admin can view only) |  |
| TC-SITE-018 | Staff registers a valid planting site | REQ-SITE-01 | Planting Site Management | Integration | H | Major | Staff account exists; verified barangay boundaries are loaded | Site name, barangay, site type, location description, area, coordinates inside and outside Bulan | 1) Open Planting Sites
2) Fill in the site details and draw the boundary
3) Save the site
4) Repeat with coordinates outside the municipality
5) Repeat with area 0 and a blank site name | A valid site is saved and shown on the map; invalid sites are rejected with a clear message | Coordinates must be within the Municipality of Bulan; barangay must be a verified barangay; area must be greater than 0; required fields are enforced |  |
| TC-POL-019 | Admin configures purpose reporting and monitoring policies | REQ-POL-01 | Settings and Purpose Policies | Integration | M | Major | Admin and Staff accounts exist; current policy is loaded | Policy version, audit reason, effective date, sampling percentage 10, interval 6 months; sampling 0; interval 200 | 1) Open Settings as Admin
2) Edit a purpose policy and save without an audit reason
3) Save with valid values
4) Try sampling 0% and an interval of 200 months
5) Open the same settings endpoint as Staff | Valid policies are saved with version and audit reason; invalid values are rejected; Staff is denied | Sampling must be in (0, 100] and interval 1 to 120 months; each purpose configured exactly once; saving over a changed policy returns 409; non-Admin returns 403 |  |
| TC-REQ-020 | Request letter upload accepts only safe files | REQ-REQ-03 | Request Letter Upload | Integration | H | Major | Participant can submit a seedling request | Valid PDF; 12 MB PDF; encrypted PDF; macro-enabled DOCX; .exe renamed to .pdf | 1) Start a seedling request
2) Attach each test file as the request letter
3) Submit the request with the valid PDF
4) Open the letter from the request as Staff | Only the valid letter is accepted and stored; unsafe or oversized files are rejected before submission | Only PDF, JPEG, PNG or DOCX up to 10 MB; malformed, encrypted or active-content files rejected; Staff can open the stored letter |  |
| TC-WALK-021 | Staff encodes an assisted walk-in request with a signed acknowledgement | REQ-WALK-01 | Walk-In Requests | Integration | H | Major | Staff account; active inventory and planting site exist | Walk-in requester details, seedling items, site, signed acknowledgement file | 1) Open Walk-in Requests > New as Staff
2) Enter the requester details and seedlings
3) Attach the signed acknowledgement
4) Submit
5) Try the same action as Participant | A Pending walk-in request is created, marked as encoded by Staff, with its acknowledgement linked | Only Staff can encode walk-in requests; acknowledgement viewable only by Staff and Admin; Participant receives 403 |  |
| TC-SCHED-022 | Staff proposes a planting schedule and the requester confirms it | REQ-SCHED-01 | Schedule Coordination | Integration | H | Major | A Pending seedling request exists | Proposed release and planting dates; past date; another participant's account | 1) As Staff, propose release and planting dates
2) As the requester, open My Requests and confirm the schedule
3) Try confirming with a past date
4) Try confirming as another participant
5) Try confirming an older proposal after Staff changes it | The schedule status changes to Confirmed and is recorded in the schedule history; Staff is notified | Only the requester can confirm; past dates rejected; stale proposal version rejected with a refresh message |  |
| TC-GUEST-023 | Guest planter joins a planting event through an invitation link | REQ-GUEST-01 | Guest Event Participation | System | H | Major | A scheduled event and a valid invitation link from the requester exist | Full name; valid Philippine mobile number; invalid number; same number twice; expired link | 1) Open the invitation link without signing in
2) Enter full name and mobile number and join
3) Join again with the same number
4) Try an invalid number
5) Open an expired link | The guest joins the event and gets a guest session for submitting a contribution | Valid Philippine mobile number and name up to 120 characters required; same number cannot join twice; expired or tampered link is rejected |  |
| TC-NOTIF-024 | User views notifications and marks them as read | REQ-NOTIF-01 | Notifications | Integration | M | Minor | Participant has unread notifications (e.g., request approved, seedlings released) | Participant account; another user's notification ID | 1) Open Notifications
2) Mark one notification as read
3) Click Mark all as read
4) Try marking another user's notification as read | Only the signed-in user's notifications are listed; the unread count updates after each action | Read status and time are saved; a user cannot read or change another user's notifications |  |
| TC-OFF-025 | Staff submits an official planting report for a released request | REQ-REPORT-02 | Official Planting Report | Integration | H | Major | A released request with a linked planting event exists | Released species and planted quantities; attendance sheet; remarks over 2000 characters; negative quantity | 1) Open Planting Reports as Staff and select the released request
2) Enter planted quantities per species
3) Upload photos and the attendance sheet
4) Submit
5) Retry with a negative quantity and long remarks | The official report is saved against the request, event and distribution, and the attendance file can be downloaded | Only Staff can submit; each released species once; quantities are nonnegative whole numbers; remarks up to 2000 characters; reused submission key with different data returns 409 |  |
| TC-MON-026 | Requester answers a monitoring information request | REQ-MON-02 | Monitoring Information Requests | Integration | M | Major | Staff has sent an information request linked to a sample monitoring visit | Answer text; blank answer; a different participant account | 1) As Staff, send an information request
2) As the requester, open Monitoring Information and answer it
3) Try answering again
4) Try answering as another participant | The answer is saved and visible to Staff on the request | Text is required; only the intended requester may answer; a second answer returns 409 |  |