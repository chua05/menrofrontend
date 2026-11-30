# Loading Spinner Audit

Scope: every spinner / loading indicator in `src/` of the MENRO frontend. The shared component is
`src/components/LoadingIndicator.jsx` (variants `page`, `section`, `inline`; CSS in `src/styles/loading-indicator.css`),
wrapped for page loads by `src/components/PageLoadingState.jsx`. Layout: `DashboardLayout` renders
`.dashboard-main > Topbar (sticky, z 900) + main.dashboard-page-content > Outlet`; docked sidebar is fixed (z 890).
No button in the app renders a graphical spinner: busy buttons only swap their label text ("Saving...", "Submitting..."),
keep `disabled`, and so keep their dimensions. No `Suspense` fallbacks and no `animate-spin` usage exist.

## Shared component

| Component | Location | Context | Current positioning | Problem | Fix |
|---|---|---|---|---|---|
| `.menro-loading` (grid, `place-items:center`, doubled-class specificity) | loading-indicator.css | all | centred in its container; defeats parent `list > div` grids | none | keep |
| `.menro-loading-page` | loading-indicator.css | page | `min-height: 420px` | fixed 420px: on a tall desktop viewport the spinner sits in the upper part of the content area, not vertically centred in it | `min-height: max(420px, 100dvh - topbar - page padding)`; stays inside content area, no overflow/scrollbar |
| `.menro-loading-section` / `-inline` | loading-indicator.css | card / modal / table / line | centred; inline is `inline-grid` | none | keep |

## Usages

| Component / file:line | Context | Positioning | Problem | Fix |
|---|---|---|---|---|
| `PageLoadingState` in DashboardPage:2318, EventSchedulePage:1233, MonitoringPage:1686, MyRequestsPage:1062, ParticipantSaplingRequestWizard:993, PlantingPage:2848, ReforestationAnalyticsPage:103, SeedlingRequestsPage:1848/5073, SeedlingsPage:1046, UsersPage:533 | page (inside main content area, below topbar) | page variant | not vertically centred on tall screens (420px cap) | shared page-variant fix |
| `routes/ProtectedRoute.jsx:9`, `routes/RootRedirect.jsx:19,36` -> `AuthLoading.jsx` | full page (before the shell renders) | `.startup-panel` with `margin: 12vh auto`, top-anchored | panel is horizontally centred but vertically at 12vh, not centred in the viewport | wrap in `.menro-loading-screen` (grid, `min-height: 100dvh`, centred); existing 2s/10s reveal delays untouched |
| `UsersPage.jsx:812-824` ("Loading users..." with RefreshCcw icon, no spinner) | table area (sits under the table header, outside `<tbody>`) | `.ru-empty-state` flex-centred | not the MENRO spinner; inconsistent with every other loader | `LoadingIndicator` section variant with the existing 260px empty-state height |
| `SitesPage.jsx:1332` overlay (loading/error) | page overlay | `position:absolute; inset:0; z-index:1000` inside the page | z-index 1000 is above the sticky topbar (900): when the page scrolls the overlay can paint over the topbar | `isolation:isolate` on the page root so the overlay and Leaflet panes stay beneath topbar/sidebar (modals are portalled, unaffected) |
| `SitesPage.jsx:1497` (`ps-empty-map-hint`) | map card | inline in a pill, absolutely centred top | none | keep |
| `Topbar.jsx:567` (`notification-empty`) | notification popover | centred grid | none | keep |
| `ReportsPage.jsx:797` (`reports-empty-state`) | table/list card | doubled `.menro-loading` grid overrides flex; min-height 320 | none | keep |
| `SeedlingsPage.jsx:1529` (`sd-distribution-state`), `SeedlingRequestsPage.jsx:1867` (`sr-api-loading`) | table/list card | centred | none | keep |
| `SeedlingRequestsPage.jsx:2568` | modal body | section variant in modal | none | keep |
| `HistoricalPlantingRecordForm/Panel`, `StaffPlantingReportForm`, `PurposePolicySettings`, `EventAttendancePanel`, `MonitoringInformationPanel/Page`, `VerifiedPlantingCohortsPage`, `PermanentSampleMonitoringPage`, `PermanentSampleAnalyticsPage`, `GuestEventPage`, `MapVisualizationPage`, `ProtectedEvidenceImage` | card / modal / section | section variant, block flow | none | keep |
| `DashboardPage.jsx:3006` inside `.survival-list` | card | doubled-class rule beats `.survival-list > div` grid | none | keep |
| `MonitoringPage.jsx:1907` | chart empty message | inline variant | none | keep |
| `MonitoringPage.jsx:1988` | card header | section variant under the card heading | acceptable: centred in the card header | keep |
| Button labels (`Saving...`, `Submitting...`, `Downloading...`, `Loading...`) across pages | button | text only, no spinner | none; dimensions unchanged | keep |
