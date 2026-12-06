<!-- converted from MENRO-Test-Cases-Remaining-25-Percent.docx -->


CAPSTONE TESTING: TEST CASES

Note: 12 test cases covering the remaining 25% of the system (final prototype, 100%). Continues from Prototype 2 cases TC-001 to TC-026.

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
| TC-AUTH-027 | New participant registers with email and password and verifies the email | REQ-AUTH-05 | Registration and Email Verification | System | H | Major | The email address is not yet registered | Full name, username, email, contact number 09123456789, sector, password and matching confirmation; mismatched confirmation | 1) Open Register
2) Fill in all fields with a mismatched password confirmation and submit
3) Correct the confirmation and submit
4) Open the verification link from the email
5) Log in | The mismatch is blocked; the account is created with the participant role and the user is asked to verify the email before using protected pages | Account saved under the new UID with participant role; verification email sent; protected pages open only after the email is verified |  |
| TC-PROF-028 | Participant updates their profile | REQ-USER-02 | Profile Management | System | M | Minor | Participant is signed in with a completed profile | New full name, contact number, barangay, address and bio | 1) Open Profile
2) Edit full name, contact number, barangay, address and bio
3) Save
4) Reload the page
5) Check the new name in the header and sidebar | The changes are saved and still shown after reload and across the app | Only the signed-in user's own profile changes; role, status and User ID cannot be edited; Last Updated changes |  |
| TC-EVT-029 | Staff adds and edits a planting event and it appears on the calendar | REQ-EVT-01 | Events and Event Calendar | Integration | H | Major | Staff account; a planting site in a known barangay exists | Event name, type, date, start 08:00 and end 11:00, barangay, site; end time earlier than start; site from another barangay | 1) Open Events as Staff and add an event
2) Open the Event Calendar as Staff and as Participant
3) Edit the event with an end time earlier than the start
4) Choose a site from another barangay
5) Try editing a request-backed event's date directly | The event is saved and shown on the calendar for all roles; invalid times and site-barangay mismatch are rejected | End time must be later than start time; site must belong to the barangay; request-backed events can only be rescheduled through the seedling request workflow |  |
| TC-RESCHED-030 | Late seedling release is rescheduled with the requester | REQ-SCHED-02 | Late Release Rescheduling | Integration | H | Major | An approved request whose seedlings cannot be released on the scheduled date | Delay reason; new available release date; past date; return reason | 1) As Staff, record a late-release conflict with a delay reason and new release date
2) As the requester, submit a new schedule proposal
3) As Staff, return the proposal without a reason, then with a reason
4) Requester resubmits; Staff approves
5) Try rescheduling an event that already has planting activity | The request and linked event move to the approved new schedule and the history records each step | Delay and return reasons required; release date must be valid and not in the past; events with planting activity cannot be rescheduled |  |
| TC-CAM-031 | In-app camera capture is verified before it is used as evidence | REQ-PHOTO-04 | Camera Capture Session | Integration | H | Critical | Participant has a released allocation and an assigned planting site | Photo taken inside the site with GPS accuracy 20 m; accuracy 80 m; photo outside the site; reused session | 1) Start Take Photo in the planting report
2) Capture a photo inside the site with good GPS
3) Repeat with poor GPS accuracy
4) Repeat outside the site
5) Try using the same capture session twice or after it expires | Only the good capture is accepted as evidence; the others are rejected with a clear reason | GPS accuracy must be 50 m or better; capture must be inside Bulan and the assigned site; session is single-use, time-limited and owned by the user |  |
| TC-COHORT-032 | Staff prepares and Admin approves a sampling plan and baseline | REQ-PSM-01 | Verified Planting Cohorts | Integration | H | Major | A verified planting report has created a cohort | Sampling plan with species and site distribution; baseline samples with unique tree or plot IDs, height, diameter and photos; duplicate sample ID | 1) As Staff, open Verified Planting Cohorts and save a sampling plan
2) Try registering a baseline before approval
3) As Admin, approve the plan
4) As Staff, register the baseline with one photo per sample; try a duplicate ID
5) As Admin, approve the baseline | The plan and baseline are saved and approved in order; invalid baselines are rejected | Only Staff saves and only Admin approves; baseline needs an approved plan; each sample has a unique ID and one verified photo; approved plan cannot be replaced |  |
| TC-PSM-033 | Staff records a permanent sample monitoring visit and Admin reviews it | REQ-PSM-02 | Permanent Sample Monitoring | Integration | H | Major | Cohort has an approved plan and baseline | Assessment for every sample; Needs Rechecking without remarks; return reason | 1) As Staff, create a monitoring visit for the cohort
2) Submit with one sample not assessed
3) Mark a sample Needs Rechecking without remarks
4) Complete all assessments with evidence and submit
5) As Admin, return it with a reason, then approve after Staff fixes it | The visit is submitted only when every sample is assessed and is approved by Admin | Every approved sample needs an assessment; Needs Rechecking needs remarks; return reason required (max 1000 characters); visits are Staff and Admin only |  |
| TC-PSA-034 | Permanent sample and reforestation analytics show filtered results | REQ-AN-02 | Permanent Sample and Reforestation Analytics | System | M | Major | Approved monitoring visits and planting reports exist | Barangay, site and date filters; Participant account | 1) Open Permanent Sample Analytics as Staff
2) Apply barangay, site and date filters
3) Compare the figures with the source visits
4) Open Reforestation Analytics
5) Try the analytics endpoint as Participant | Charts and totals update with the filters and match the approved source records | Figures agree with the source records; empty filters show a no-data state; Participant receives 403 |  |
| TC-MAP-035 | Map shows planting sites with boundaries and filters | REQ-MAP-01 | Map Visualization | System | M | Minor | Planting sites with boundaries and planting reports exist | Barangay and site filters | 1) Open Map Visualization as Staff or Admin
2) Check that site boundaries and the legend appear
3) Filter by barangay, then by site
4) Open a site to see its details
5) Use the pan and zoom controls | Only the filtered sites are shown, each in the right place with its boundary and summary | Site boundaries match the stored polygon; legend matches the colours; map tiles load from OpenStreetMap |  |
| TC-SRCH-036 | Global search returns only records the user may see | REQ-SRCH-01 | Global Search | Integration | M | Major | Requests, reports, events and sites exist for several participants | Search text of 1 character; a request number; another participant's name | 1) Search with 1 character
2) Search for a request number as Staff
3) Search for another participant's request as Participant
4) Open a result | Results open the matching page; a participant sees only their own requests, reports and monitoring records | Text under 2 characters returns no results; at most 20 results; search is rate-limited; no other participant's data is returned |  |
| TC-ARCH-037 | Staff archives and restores inventory items and planting sites | REQ-INV-02 | Archive and Restore | Integration | M | Minor | An inventory item and a planting site exist | Item ID; site ID; Admin account | 1) As Staff, archive an inventory item and a planting site
2) Check they no longer appear in active lists or new requests
3) Open the archived lists
4) Restore both
5) As Admin, try archiving an inventory item, then archive and restore a site | Archived records are hidden from active use and come back unchanged when restored | Archive keeps the record and history (no deletion); only Staff can archive or restore inventory; Staff and Admin can archive or restore sites |  |
| TC-GUEST-038 | Guest planter submits a contribution with photo evidence | REQ-GUEST-02 | Guest Contribution | System | H | Major | Guest has joined the event (TC-GUEST-023) and has a valid guest session | Planted quantity; geotagged photo; expired guest session | 1) In the guest session, add a contribution with the planted quantity
2) Upload a geotagged photo
3) Submit
4) As Staff, view the event contributions
5) Try submitting after the guest session expires | The contribution is saved against the event with its evidence and appears for Staff review | Guest can act only for the invited event; same photo rules as registered participants; expired session is rejected |  |