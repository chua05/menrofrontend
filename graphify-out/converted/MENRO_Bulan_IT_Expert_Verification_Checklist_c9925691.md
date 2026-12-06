<!-- converted from MENRO_Bulan_IT_Expert_Verification_Checklist.docx -->

IT EXPERT VERIFICATION CHECKLIST
Verification of Test Evidence Based on the ISO/IEC 25010 Software Quality Model
System evaluated: MENRO Bulan — Geo-Tagged Reforestation Monitoring System (Municipal Environment and Natural Resources Office, Bulan, Sorsogon)
Evaluation reference: ISO/IEC 25010 Software Quality Model — Functional Suitability, Usability, Performance Efficiency, and Security
Evaluation objective: Capstone Objective 4 — To evaluate the proposed system based on ISO/IEC 25010 software quality standards using the following criteria: 4.1 Functional Suitability; 4.2 Usability; 4.3 Performance Efficiency; and 4.4 Security.
Version evaluated: Frontend main branch commit 805bb64 and backend main branch commit a4d216c (26 November 2026), as identified in the accompanying Developer Technical Evaluation and Evidence Summary.
Good day. You have been invited to verify the technical evidence of the MENRO Bulan Geo-Tagged Reforestation Monitoring System as an IT expert. You are not asked to rate the system or to state whether you like it. You are asked to confirm whether each result reported by the developers is supported by the evidence given to you. Your answers will be used only for this study and handled in accordance with the Data Privacy Act of 2012 (RA 10173).
Part I. IT Expert Information
General classification (check one):
☐  IT faculty member	☐  IT practitioner / software developer
☐  Government / LGU IT personnel
Part II. Evidence Received
Check each item that was actually given to you. Leave a box blank if the item was missing, and answer No to the statements in Part IV that depend on it. The developers' own record of which items exist is in the Developer Technical Evaluation and Evidence Summary; it does not replace your own check.
☐  System requirements and feature documentation
☐  Running system and authorized test accounts
☐  Functional test cases and results
☐  Defect reports and retest evidence
☐  Automated frontend/backend test results
☐  Playwright browser test evidence
☐  Performance/load test results
☐  Lighthouse or other usability/accessibility results
☐  Security test results
☐  Authentication and authorization test evidence
☐  Relevant code, configuration, and architecture documentation
Part III. Directions
Review the supplied system and technical evidence, then compare each statement in Part IV with that evidence. For every statement:
•  Check Yes if the evidence supports the statement.
•  Check No if the evidence is insufficient, missing, or contradicts the statement, or if you cannot tell from the evidence.
•  Write Remarks when clarification or correction is needed, and for every No state what is wrong or missing.
This checklist verifies technical evidence, not personal satisfaction with the system. A Yes means the evidence supports the statement; it does not certify the system as compliant with ISO/IEC 25010.
Part IV. Evaluation Checklist

Part V. Findings and Verdict
Corrections the developers must make before the results can be accepted:












Verdict (select one):
☐  The evidence supports the reported results.
☐  The evidence supports the reported results once the listed corrections are made.
☐  The evidence does not support the reported results.
______________________________________	____________________
Signature over Printed Name of Evaluator	Date
| Name (optional): | Position or designation: |
| --- | --- |
| Office or institution: | Field of specialization: |
| No. | Verification statement | Yes | No | Remarks |
| --- | --- | --- | --- | --- |
| A. Functional Suitability
Evidence: system requirements, test cases, automated test results, browser tests, defect reports | A. Functional Suitability
Evidence: system requirements, test cases, automated test results, browser tests, defect reports | A. Functional Suitability
Evidence: system requirements, test cases, automated test results, browser tests, defect reports | A. Functional Suitability
Evidence: system requirements, test cases, automated test results, browser tests, defect reports | A. Functional Suitability
Evidence: system requirements, test cases, automated test results, browser tests, defect reports |
| 1 | The implemented system functions correspond to the approved functional requirements and defined module scope. |  |  |  |
| 2 | The core MENRO workflows produce correct results, including Seedling Requests, Inventory and Distribution, Planting Reports, Monitoring, Analytics, and Event Scheduling. |  |  |  |
| 3 | The functional test cases cover successful operations, invalid inputs, role restrictions, and important workflow transitions. |  |  |  |
| 4 | Reported defects have documented fixes and retest results supporting their resolution. |  |  |  |
| 5 | The reported functional test results are consistent with the attached test evidence and actual implemented system behavior. |  |  |  |
| B. Usability
Evidence: actual UI tests, usability test results, accessibility checks, responsive browser tests, and user feedback where available | B. Usability
Evidence: actual UI tests, usability test results, accessibility checks, responsive browser tests, and user feedback where available | B. Usability
Evidence: actual UI tests, usability test results, accessibility checks, responsive browser tests, and user feedback where available | B. Usability
Evidence: actual UI tests, usability test results, accessibility checks, responsive browser tests, and user feedback where available | B. Usability
Evidence: actual UI tests, usability test results, accessibility checks, responsive browser tests, and user feedback where available |
| 6 | The system provides clear navigation, understandable labels, and consistent interfaces across its modules. |  |  |  |
| 7 | The request forms, reports, tables, buttons, and confirmation dialogs provide understandable instructions and feedback. |  |  |  |
| 8 | Required-field validation, error messages, and correction procedures help users identify and correct invalid information. |  |  |  |
| 9 | The system's forms, tables, and major workflows remain usable across the tested screen sizes and devices. |  |  |  |
| 10 | The reported usability and accessibility findings are supported by documented tests, screenshots, or actual user-evaluation results. |  |  |  |
| C. Performance Efficiency
Evidence: performance test results, browser performance measurements, load-test reports, and environment specifications | C. Performance Efficiency
Evidence: performance test results, browser performance measurements, load-test reports, and environment specifications | C. Performance Efficiency
Evidence: performance test results, browser performance measurements, load-test reports, and environment specifications | C. Performance Efficiency
Evidence: performance test results, browser performance measurements, load-test reports, and environment specifications | C. Performance Efficiency
Evidence: performance test results, browser performance measurements, load-test reports, and environment specifications |
| 11 | The performance tests cover relevant MENRO operations, including login, data retrieval, request submission, report loading, and analytics. |  |  |  |
| 12 | The tests document the number of simulated users, load conditions, execution environment, and testing tools. |  |  |  |
| 13 | The reported response times, throughput, and error rates match the actual test outputs. |  |  |  |
| 14 | The system's performance results are evaluated against documented and reasonable acceptance criteria. |  |  |  |
| 15 | The performance findings and limitations are accurately described and supported by the collected evidence. |  |  |  |
| D. Security
Evidence: authentication tests, role-based access tests, upload validation, security scans, configuration review, and relevant test logs | D. Security
Evidence: authentication tests, role-based access tests, upload validation, security scans, configuration review, and relevant test logs | D. Security
Evidence: authentication tests, role-based access tests, upload validation, security scans, configuration review, and relevant test logs | D. Security
Evidence: authentication tests, role-based access tests, upload validation, security scans, configuration review, and relevant test logs | D. Security
Evidence: authentication tests, role-based access tests, upload validation, security scans, configuration review, and relevant test logs |
| 16 | Authentication and role-based permissions restrict access to functions according to authorized MENRO user roles. |  |  |  |
| 17 | The system validates submitted data and prevents unauthorized modifications to requests, records, and protected resources. |  |  |  |
| 18 | Uploaded photos, documents, and sensitive system information are handled through the implemented security controls. |  |  |  |
| 19 | The documented security tests cover relevant risks such as unauthorized access, invalid inputs, insecure uploads, and improper data exposure. |  |  |  |
| 20 | Identified security issues, remaining risks, and implemented corrections are supported by actual test or review evidence. |  |  |  |