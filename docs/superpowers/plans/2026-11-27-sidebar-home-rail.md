# Sidebar: "Home" label and YouTube-style push/rail navigation

## Spec (user request, verbatim)

1. Rename Dashboard to Home
Change the "Dashboard" navigation label to "Home" and replace its current icon with an appropriate Home icon. Also, rename the "Main" section to "Home", while keeping the other sections: Management, Monitoring, Analytics, and System

2. Improve Sidebar Opening and Closing Behavior
Change the current sidebar behavior to work similarly to YouTube's sidebar navigation. Currently, clicking the hamburger menu opens the sidebar as an overlay, covering part of the page content.
Instead, when the sidebar opens, the main page content should automatically shift to the right and adjust to the remaining available space without being covered. When the sidebar closes, it should collapse into a narrow navigation rail that displays only the navigation icons, rather than disappearing completely.
The collapsed sidebar should retain the icons for all navigation items under Home, Management, Monitoring, Analytics, and System. Users should still be able to navigate by clicking these icons, with tooltips displaying the corresponding page names.
Ensure smooth opening and closing animations, proper content resizing, and responsive behavior. The sidebar must not overlap, hide, or disrupt existing page content, including tables, charts, maps, forms, and buttons. Preserve the existing MENRO design, colors, navigation routes, permissions, and functionality.

## Context

React 19 + Vite app in `menrofrontend/`. Shell: `src/layouts/DashboardLayout.jsx` (holds `sidebarOpen` state, renders `Sidebar` + `Topbar` + `<Outlet/>`), `src/layouts/Sidebar.jsx` (NAVIGATION per role: admin, staff, participant; today renders inside `ModalDialog` as an overlay drawer with backdrop, `inert` when closed), `src/layouts/Topbar.jsx` (hamburger `.topbar-menu-btn`, `aria-controls="menro-sidebar"`), styles in `src/styles/dashboard-shell.css` (`--sidebar-width: 248px`, `.sidebar` fixed + translateX, `.sidebar-backdrop`, `.sb-*` classes, sticky `.topbar`). Icons come from `lucide-react`.

Mock UI harness for browser checks: `npx playwright test -c playwright.ui-a11y.config.js` (starts its own Vite on :5184 with mocked auth/API; role via `?role=admin|staff|participant`). Other mocked configs: `playwright.ui-layout.config.js`, `playwright.dashboard-responsive.config.js`, `playwright.phase3c.config.js`. Unit tests: `node --test tests/<file>`. Lint: `npx eslint <files>`.

## Global Constraints

- Navigation routes, role permissions, feature flags (`cohortFeature`, `informationFeature`, `sampleAnalyticsFeature`) and unread badges keep working exactly as today.
- Keep MENRO colors and visual style (sidebar green gradient, `.sb-item` hover/active styles, white badge with green count).
- Expanded sidebar width stays `248px` (`--sidebar-width`). Collapsed rail width is `72px` (new `--sidebar-rail-width`).
- Push layout, never overlay, at viewport widths `>= 768px`: page content (`.dashboard-main`, including the sticky topbar) starts at the sidebar's right edge and resizes to the remaining width. Nothing in the page is ever covered by the sidebar at these widths.
- Below `768px` (phones) there is no rail; the hamburger opens the existing overlay drawer (modal, backdrop, focus trap, Escape closes, navigating closes) exactly as today. (Ruling: a permanent rail or a push on a 360–390px phone would disrupt the phone layouts the app is tuned for; YouTube itself uses a drawer on small screens.)
- Animations: width/margin transitions about 220–240ms using the existing easing `cubic-bezier(0.22, 1, 0.36, 1)`; respect `prefers-reduced-motion: reduce` (no transition).
- After the sidebar finishes expanding/collapsing, fire `window.dispatchEvent(new Event("resize"))` once so Leaflet maps and charts re-measure.
- Accessibility: in push mode the sidebar is a normal `<nav>`/`<aside>` landmark, never `inert`/`aria-hidden`; the hamburger has `aria-expanded` and `aria-controls="menro-sidebar"`; rail links keep an accessible name equal to the page name.

## Tasks

### Task 1: Rename "Dashboard" to "Home" and "Main" section to "Home"

Files: `src/layouts/Sidebar.jsx`.

- In `NAVIGATION` for all three roles (admin, staff, participant): section `"Main"` becomes `"Home"`; item label `"Dashboard"` becomes `"Home"`; its icon `LayoutDashboard` becomes lucide's `House` icon (import `House` from `lucide-react`; drop the `LayoutDashboard` import if unused). Routes (`/admin/dashboard`, `/staff/dashboard`, `/participant/dashboard`) are unchanged.
- All other sections and items stay exactly as they are (admin/staff: Management, Monitoring, Analytics, System; participant: Seedlings, Activities, Monitoring, Account).
- Add a unit test `tests/sidebarHomeLabel.test.js` (node:test, reads `src/layouts/Sidebar.jsx` as text, same style as `tests/sidebarBadgeConsistency.test.js`) asserting: no `section: "Main"` and no `label: "Dashboard"` remain; `section: "Home"` and `label: "Home"` each appear 3 times; `House` is imported from `lucide-react`.
- Update any existing test that asserts the old "Dashboard" sidebar link name or "Main" section (search `tests/` for them) so it asserts the new names.
- Verify: `node --test tests/sidebarHomeLabel.test.js tests/sidebarBadgeConsistency.test.js tests/notificationRoutes.test.js`, `npx eslint src/layouts/Sidebar.jsx tests/sidebarHomeLabel.test.js`.

### Task 2: YouTube-style sidebar: push layout when expanded, icon rail when collapsed

Files: `src/layouts/DashboardLayout.jsx`, `src/layouts/Sidebar.jsx`, `src/layouts/Topbar.jsx`, `src/styles/dashboard-shell.css`; new `src/layouts/useSidebarMode.js` (small hook) and new `src/layouts/SidebarTooltip.jsx` if a portal tooltip is used.

Behavior:
- Two modes picked by viewport width (`matchMedia("(min-width: 768px)")`, kept live on resize): **docked** (>= 768px) and **drawer** (< 768px).
- Docked mode:
  - The sidebar is always on screen, either **expanded** (248px: logo + "MENRO / Bulan, Sorsogon", section headings, icon + label rows, user footer with avatar, name, role) or **collapsed** to a 72px **rail** (logo only; no section heading text, sections separated by a thin divider; one centered icon per nav item for every item of every section the role has; user footer shows the avatar only).
  - The hamburger toggles expanded/collapsed. No backdrop, no modal, no focus trap, not `inert`. The close (X) button in the sidebar header is not shown in docked mode (the hamburger is the toggle).
  - `.dashboard-main` gets `margin-left` equal to the current sidebar width (248px or 72px) and animates with it, so the topbar and all page content shift right and shrink to the remaining width. Nothing overlaps.
  - Default state: expanded when viewport `>= 1280px`, collapsed rail when `768–1279px`. The user's last toggle is remembered in `localStorage` key `menro-sidebar-expanded` (`"1"`/`"0"`) and used instead of the default on later visits; storage errors fall back to the default.
  - Navigating via a sidebar link does not change expanded/collapsed state.
  - Rail tooltips: hovering or keyboard-focusing a rail item shows a tooltip with the page name to the right of the icon, in MENRO styling (dark green background, white text, small radius), not clipped by the scrolling nav (render it `position: fixed` or via a portal). Each rail link also has `aria-label` equal to the page name. No tooltips when expanded.
  - Unread badges: expanded keeps today's pill; in the rail the count is shown as a small badge on the icon's top-right corner (same white/green colors), still with its `aria-label`.
  - Hamburger: `aria-expanded` = expanded state, `aria-controls="menro-sidebar"`, accessible name "Collapse sidebar" when expanded and "Expand sidebar" when collapsed.
  - When the expand/collapse transition ends, dispatch one `window` `resize` event.
- Drawer mode (< 768px): exactly today's behavior and markup (ModalDialog overlay, backdrop, X close button, focus handling, closes on navigation and Escape), hamburger accessible name "Open sidebar", always shows the full expanded layout inside the drawer.
- Switching between modes (window resize across 768px) never leaves the page stuck: the drawer closes when entering docked mode.
- Keep existing `id="menro-sidebar"` on the sidebar element in both modes.
- Update existing tests that assumed the overlay on desktop (e.g. `tests/e2e/modal-topbar.spec.js` "closed sidebar is inert…" and "sidebar navigation never leaves focused descendants…", `tests/e2e/phase3c-routing.spec.js` lines that click "Open sidebar") so desktop tests reflect docked mode (sidebar links reachable without opening; hamburger named Expand/Collapse) and the overlay/focus assertions run at a phone viewport (390×844) instead. Do not delete coverage: the drawer focus behavior must still be tested at phone width.
- Add `tests/e2e/sidebar-rail.spec.js` (run under the ui-a11y harness; add it to that config's `testMatch` alongside the existing spec, e.g. `testMatch: ["modal-topbar.spec.js", "sidebar-rail.spec.js"]`) covering, for admin at 1440×900: expanded by default, content `.dashboard-main` left edge equals sidebar right edge (±1px); clicking the hamburger collapses to 72px and the content left edge moves to 72px; every nav item of the admin role is present in the rail as a link with its page name as accessible name; hovering a rail icon shows a visible tooltip with that page name; clicking a rail icon navigates to its route; state persists across reload; at 1024×768 default is the rail; at 390×844 the sidebar is an overlay drawer opened by "Open sidebar".
- Verify: `npx playwright test -c playwright.ui-a11y.config.js`, `npx playwright test -c playwright.phase3c.config.js`, `node --test tests/sidebarBadgeConsistency.test.js tests/sidebarHomeLabel.test.js`, `npx eslint` on changed files, `npx vite build`.

### Task 3: Layout audit: no overlap or broken resizing across pages and widths

Files: new `tests/e2e/sidebar-layout-audit.spec.js` (+ add to the ui-a11y harness `testMatch`); fixes in CSS/components only where the audit finds a real problem.

- For each role (admin, staff, participant) and each page in its sidebar navigation, at widths 1920, 1440, 1280, 1024, 768 with the sidebar both expanded and collapsed (docked mode), assert: no page element's bounding box starts left of the sidebar's right edge (ignore elements inside `aside.sidebar`, fixed-position modals/toasts); the document has no horizontal scroll (`scrollWidth <= clientWidth + 1`); visible Leaflet containers (`.leaflet-container`) and Recharts wrappers (`.recharts-responsive-container`) are no wider than their parent and have nonzero size after toggling the sidebar.
- At 390×844 (drawer mode) assert the page content starts at x=0 and has no horizontal scroll with the drawer closed.
- Mock API responses the same way `tests/e2e/dashboard-responsive.spec.js` does (route `**/api/**`, fulfill `{ success: true, data: [...] }`, abort non-local origins).
- Fix any genuine overlap/overflow the audit finds (e.g. fixed-position page elements that assumed `left: 0` / `100vw` widths, `position: sticky` headers, map containers needing `invalidateSize`), keeping fixes minimal and in the affected page's stylesheet or component.
- Verify: the audit spec passes; `npx playwright test -c playwright.dashboard-responsive.config.js` and `-c playwright.ui-layout.config.js` still pass (update only assertions that hard-coded the old overlay layout, e.g. x-positions assuming no sidebar); `npx vite build`.
