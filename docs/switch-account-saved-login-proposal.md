# Switch Account: Saved Login (Phase B) Proposal

Status: **proposal, not approved and not built.** Phase A has shipped: a list of
non-secret remembered accounts, and switching that always needs a fresh sign-in.
This document covers the password-less "Save Login" part of the request. That part
needs an architectural change, so it waits for approval.

## 1. What Phase A does today

| Concern | Phase A behaviour |
| --- | --- |
| Remembered list | `localStorage["menro_remembered_accounts_v1"]` holds only `uid`, `displayName`, `email`, `photoURL` (http(s) up to 2 KB, or a small `data:image/*` up to 4 KB; otherwise left out), and `lastUsedAt`. No passwords, ID tokens, refresh tokens, roles or permissions. |
| When an account is added | Only after `/api/auth/verify` accepts the Firebase session (see `AuthContext`). |
| Switch / Add Account | Aborts the current account's pending requests, clears its published notification data and temporary caches, calls `signOut(auth)`, then opens `/login`. The chosen email goes in router state, with an in-memory hand-off as backup. It never goes in the URL, so it cannot reach server logs. A password or Google sign-in is always required. |
| Role / permissions | Always come fresh from the backend after the new sign-in. The remembered list is never used for authorization. |
| Remove Account | Takes the entry off this device's list. Removing the current account signs the user out first. The Firebase or Firestore account is never deleted. |

## 2. Why saved login cannot be added to the current architecture

* `src/firebase/config.js` creates **one** Firebase app and one `Auth` instance. That
  instance uses the default persistence: IndexedDB `firebaseLocalStorageDb`, keyed
  by API key and app name. This persistence stores **one** current user. When B
  signs in, A's refresh token is replaced. Firebase's standard persistence does not
  support several remembered sessions.
* To keep A signed in while B is active, A's refresh token would have to live
  somewhere else. If we stored it ourselves (localStorage, IndexedDB, or encrypted
  with a key held in the same browser), we would build a custom long-lived
  credential store. That is what the security requirements forbid: credentials in
  unprotected browser storage, with no server-side visibility or revocation.
* The backend (`verifyToken` / `verifyTokenForBootstrap`) checks every request with
  `verifyIdToken(token, true)` (revocation check) plus the Firestore `status`.
  Phase B must keep this server-side check in place.

## 3. Options

### Option A: One named Firebase app per remembered account (client-only)

Call `initializeApp(config, "acct-<uid>")` for each saved account. Each named app
gets its own `Auth` instance and its own IndexedDB persistence entry
(`firebase:authUser:<apiKey>:acct-<uid>`). An `ActiveAuth` facade picks which
instance `authenticatedFetch`, `AuthContext` and `getAuthToken` use.

* Credentials are still Firebase-managed refresh tokens, and the Firebase SDK
  persists them. We never write them to storage ourselves. The SDK refreshes and
  revokes them in the normal way.
* Switching becomes: pick the instance, `await instance.authStateReady()`, call
  `getIdToken(true)` (forced refresh, so a revoked, disabled or password-reset user
  fails here), then `POST /api/auth/verify`. If any step fails, delete that named
  app's persistence (`signOut(namedAuth)`) and fall back to the Phase A
  login-with-prefill flow.
* Costs and risks:
  * Every refactor point that imports `auth` must move to the facade:
    `authenticatedApi`, `AuthContext`, `LoginPage`, `googleRedirectAuth`, `Topbar`
    search, and any direct `auth.currentUser` use.
  * Google popup sign-in must target the named instance.
  * The refresh tokens of N accounts sit in IndexedDB, open to any XSS on the
    origin. That is the same exposure as today's single session, multiplied by N.
  * There is no server-side list of "saved devices" for a user to revoke.

### Option B: Backend-managed device sessions (recommended)

The backend issues an opaque, random **device session handle** per (device, uid).
It sets the handle as an `HttpOnly; Secure; SameSite=Strict` cookie scoped to
`/api/auth/device-sessions`, or one cookie holding a list of handles. Only a
salted hash of each handle is stored in Firestore
(`deviceSessions/{id}: uid, createdAt, lastUsedAt, expiresAt, userAgentHash, revokedAt`).

* **Save Login:** right after a normal sign-in, `POST /auth/device-sessions` with a
  fresh ID token (`auth_time` within the last 5 minutes) creates a handle.
* **Switch to a saved account:**
  `POST /auth/device-sessions/:uid/exchange`. The cookie is sent automatically.
  The backend checks that the handle is not expired or revoked, then that the user
  is not disabled (`admin.auth().getUser`), that `tokensValidAfterTime` is earlier
  than the handle's `createdAt` (this catches password resets and
  `revokeRefreshTokens`), and that the Firestore `status` is `active`. It then
  returns a **Firebase custom token** (`createCustomToken(uid)`). The client calls
  `signInWithCustomToken(auth, token)` on the **single** existing Auth instance and
  then follows the normal `/auth/verify` path, which loads the role fresh.
* **Remove Saved Login:** `DELETE /auth/device-sessions/:uid` revokes the handle
  server-side and clears that cookie entry.
* Benefits:
  * No credential is readable by JavaScript.
  * Revocation, disabling and password resets apply on the server.
  * Administrators can list and revoke a user's saved devices.
  * The frontend keeps exactly one Auth instance, so the existing isolation logic
    (request scope abort, state reset) is reused unchanged.
* Costs:
  * New endpoints, a Firestore collection and rules, and a scheduled clean-up of
    expired handles.
  * Cookies must work across the Vercel to Render origins. This needs
    `SameSite=None; Secure` plus strict CORS and a CSRF token, **or** serving the
    API under the frontend's site. This deployment constraint must be resolved
    first.
  * The service account needs the `iam.serviceAccounts.signBlob` permission for
    `createCustomToken`.

### Rejected

* Storing passwords, whether plaintext or reversibly encrypted. Forbidden.
* Copying Firebase refresh tokens into our own storage. Forbidden: credentials in
  unprotected storage, invisible to revocation.
* Using `browserSessionPersistence` tricks or several tabs as "slots". Fragile, and
  still single-user per origin.

## 4. Threat model (Phase B)

| Threat | Option A | Option B |
| --- | --- | --- |
| XSS reads saved credentials | Refresh tokens of all saved accounts can be read from IndexedDB | Handle is HttpOnly, so it cannot be read. XSS can still make same-session calls while the page is open. |
| Stolen device or shared computer | Anyone opening the browser can switch into every saved account | Same at the UI level. Mitigations: a short `expiresAt` (for example 14 days), an optional re-auth prompt for admin and staff, and server-side revocation from another device. |
| Account disabled or password reset | Caught at forced `getIdToken(true)` | Caught at exchange (`getUser().disabled`, `tokensValidAfterTime`) |
| Role changed by an administrator | Role reloaded by `/auth/verify` | Same |
| Cross-account data exposure in the SPA | Must abort and reset per switch (Phase A mechanism) | Same mechanism, unchanged |
| CSRF on exchange endpoint | n/a | `SameSite`, Origin check and CSRF token. Exchange returns a token only to an allowed origin. |
| Log leakage | Tokens never logged | Handles and custom tokens never logged. Only hashed handles are stored. |

## 5. Revocation, disable and password-reset handling

* **Disable** (Firebase `disabled` or Firestore `status != active`): exchange or
  verify fails, the saved login for that uid is removed on this device, and the
  user sees the Phase A login form with the email prefilled and an inactive or
  disabled message.
* **Password reset or `revokeRefreshTokens`:** `tokensValidAfterTime` moves past
  the handle's `createdAt` (Option B), or the forced refresh fails (Option A). The
  result is the same as for a disabled account.
* **Logout:** ends only the active session. Saved logins for other accounts are
  kept unless the user picks "Remove Saved Login". For Option B, add an optional
  "Sign out of all accounts on this device".
* **Remove Account:** removes the list entry **and** revokes the device session.

## 6. Recommendation

Adopt **Option B** once the cross-origin cookie deployment question is settled.
Until then, keep Phase A. Option A is acceptable only as a stop-gap if the
stakeholders accept that several refresh tokens can be read by JavaScript in
IndexedDB, and it still needs the auth-facade refactor.

## 7. Where the Phase B UI will go (not rendered today)

All Phase B UI goes into `src/components/SwitchAccountDialog.jsx`, backed by a
`savedLogin` boolean added to each remembered entry. The flag is non-secret and
only reflects whether the server holds a device session.

1. **Saved-login indicator:** in `.switch-account-identity`, under the email. A
   small "Saved login" chip, styled like `.switch-account-current`.
2. **Save Login / Not Now prompt:** after a successful sign-in reached from Switch
   Account or Add Account. `LoginPage` already knows `switchRequest.mode`. Before
   `navigate(dashboardPathForRole(...))`, it would open a confirmation dialog that
   reuses the Remove Account confirmation layout (`.switch-account-confirm`).
   "Save Login" calls `POST /auth/device-sessions`. "Not Now" changes nothing.
   Saving is never enabled silently.
3. **Save Login for the current account:** an extra item in the three-dot menu
   (`.switch-account-menu`), shown only for `account.isCurrent && !account.savedLogin`.
4. **Remove Saved Login:** an extra item in the same menu, shown only when
   `account.savedLogin`, with its own confirmation. It calls
   `DELETE /auth/device-sessions/:uid` and keeps the list entry.
5. **Switch with saved login:** `handleSwitch` in the dialog tries
   `exchangeDeviceSession(uid)` first. On success, the existing `logout()` reset is
   replaced by `abortAuthenticatedRequests()` plus the state reset, then
   `signInWithCustomToken`. On any failure, it falls back to the current
   `switchToAccount` (login form with the email prefilled).
