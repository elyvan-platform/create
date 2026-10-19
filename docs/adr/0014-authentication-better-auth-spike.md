# ADR 0014 — Authentication: Better Auth spike and coverage matrix (Phase 4.1)

- **Status:** Accepted — option A (decided by a human on 2026-10-19)
- **Date:** 2026-10-19

## Context

Discovery §2.7: no new template uses `next-auth`; Better Auth is evaluated against the current
`product-factory` model, with the decision rule "if Better Auth covers everything we have **without
losses**, adopt it; otherwise extract our own model". Phase 4.2 (layers L1 `auth` → L2 `security` →
L3 `tenancy` → L4 `permissions`) waits for this decision.

### Current model (read from `product-factory` code-derived docs, 2026-10-19)

Fastify API is the authority. Access token: JWT, 60 min, claims `sub`, `email`, `platformRole`.
Refresh token: opaque 48 bytes, stored only as a SHA-256 hash, **rotated on every use** (old row
revoked in a transaction, `rotatedFromId`; replay → 401), 90-day **absolute** session TTL that
rotation never extends. Revocation: logout, logout-all (idempotent), admin per-session and per-user.
MFA: TOTP + recovery codes, **mandatory for `superuser` only**; password alone issues no session for
a superuser (short `challengeToken`, `purpose: "mfa_login"`, rejected by `authenticate`).
**Step-up:** `stepUpToken` (15 min, `X-Step-Up-Token`, bound to `sub`, per-action max age), checked
after authorization so a forbidden user never sees `step_up_required`. Two independent authorities:
`platformRole` (`user`/`superuser`, fail-closed normalisation) and tenant authority (membership +
profiles + dot-notation permission codes, multiple profiles per tenant). Clients: Next.js (server
holds tokens) and Expo (SecureStore, single-flight refresh, MFA state machine). Impersonation is
excluded from extraction (discovery §2.5).

### Evidence gathered

- Official docs (better-auth.com: session management, JWT, bearer, 2FA, organization, admin,
  Fastify, Expo, database), read 2026-10-19 for `better-auth` / `@better-auth/expo` 1.7.11.
- Executable spike (scratch, PostgreSQL 18.6, `better-auth` 1.7.11 handler with `bearer`, `jwt`,
  `twoFactor`): sign-up and sign-in; session from `Authorization: Bearer`; TOTP enrolment with a
  computed code (10 backup codes; enrolment rotates the session token); a 2FA user's sign-in returns
  `twoFactorRedirect` and the `set-auth-token` header it still sends **does not resolve to a
  session**; the second factor completes only with the `better-auth.two_factor` cookie (the pending
  bearer token is rejected, `INVALID_TWO_FACTOR_COOKIE`); `revoke-session` takes effect immediately
  with cookie cache off; `/token` issues a 900 s EdDSA JWT and `/jwks` serves the key; the
  `/refresh-token` endpoint refreshes linked OAuth-provider tokens, not first-party sessions.

## Coverage matrix

| # | Current capability | Better Auth 1.7.11 | Evidence | Result |
|---|---|---|---|---|
| 1 | Fastify API as the authority | Handler mounted on a Fastify route; `trustedOrigins`; CORS with credentials | Docs (handler exercised directly, not inside Fastify) | Covered |
| 2 | Email/password, hashed passwords | `emailAndPassword` | Spike | Covered |
| 3 | Email verification | Email verification flow | Docs only, not exercised | Probably covered |
| 4 | Short-lived access JWT | `jwt` plugin: 15 min default, EdDSA/ES256/RS256, JWKS, key rotation | Spike | Covered (JWT derived from the session) |
| 5 | Rotating refresh token with replay detection | Long-lived DB session token (default 7 d, sliding `updateAge`); no first-party refresh rotation or replay detection | Docs + spike | **Gap — structural** |
| 6 | Absolute session TTL never extended | `expiresIn` + `disableSessionRefresh` approximates it | Docs | Partial (configuration, not enforced against rotation) |
| 7 | Token stored only as a hash | Not confirmed | — | Unknown |
| 8 | Revocation: logout, logout-all, admin per session / per user | `revokeSession`, `revokeSessions`, `revokeOtherSessions`; admin `revokeUserSession(s)`, `listUserSessions`; ban revokes all | Spike (user) + docs (admin) | Covered (cookie cache must stay off or revocation lags) |
| 9 | TOTP + recovery codes, no session before the second factor | `twoFactor`: TOTP/OTP, backup codes, lockout, trusted devices | Spike | Covered |
| 10 | MFA mandatory for the privileged role only | 2FA is per-user opt-in; enforcing it for a role needs hooks | Docs | **Gap — buildable** (custom hook/plugin) |
| 11 | Step-up token for sensitive actions (per-action max age, bound to `sub`, after authorization) | No step-up API; `freshAge` measures session age, not time since MFA | Docs | **Gap — buildable** (custom plugin on `verify-totp`) |
| 12 | `platformRole` separate from tenant authority | `admin` plugin roles on the user (configurable, access control) vs organization member roles | Docs | Covered with mapping (`superuser` → custom admin role; fail-closed check to re-create) |
| 13 | Tenants and memberships | `organization` plugin: orgs, members, invitations, active organization, hooks | Docs | Covered |
| 14 | Profiles and permission codes (multiple per tenant) | `createAccessControl` statements (resource → actions), custom and dynamic roles, multiple roles per member | Docs | Covered with model change (`athletes.read` → `{ athletes: ["read"] }`) |
| 15 | Next.js client | `better-auth/react`, cross-origin via `trustedOrigins`; cross-domain cookies not documented | Docs | Partial |
| 16 | Expo client (SecureStore) | `@better-auth/expo` + `expoClient({ storage: SecureStore })`; guide written for Expo SDK 55 (the matrix pins 58) | Docs | Covered on paper; **not verified on SDK 58** |
| 17 | Non-cookie API clients | `bearer` plugin; completing 2FA still requires the `two_factor` cookie | Spike | Partial |
| 18 | Migrations through drizzle-kit (LES-008) | `auth generate` emits a Drizzle schema, then drizzle-kit generates migrations | Docs (spike used the built-in Kysely migrator) | Covered, not exercised |

## Options

| Option | Pros | Cons |
|---|---|---|
| A. Adopt Better Auth, add custom plugins for #10 and #11, accept the session model for #5 | Maintained library; organization, admin, 2FA, JWKS and clients out of the box; less code to own | Not "without losses": no refresh rotation/replay detection (server-side revocable sessions instead); two custom security plugins to own; Expo SDK 58 unverified; beta-level API churn risk |
| B. Extract our own model from `product-factory` (generalised, without products/licensing/impersonation) | Exactly the proven model (rotation, absolute TTL, step-up, role-mandated MFA); no external auth dependency | All security code owned and maintained by us; more work in 4.2; no organization/invitation UI flows for free |
| C. Hybrid: Better Auth for identity (sign-up, sessions, 2FA, organizations) behind our own token layer (access JWT + rotating refresh issued by Fastify) | Keeps rotation and step-up semantics; reuses Better Auth for the rest | Two session concepts to keep consistent; highest integration complexity |

## Assessment against the decision rule

Applied literally, the rule ("without losses") points to **B**: #5 is a structural loss, and #10 and
#11 need custom security code. A is defensible if the session model change is accepted
deliberately: Better Auth's database sessions are revocable immediately (verified), which addresses
the main reason for rotation, but replay detection of a stolen long-lived token is lost.

## Decision

**Option A**, decided by a human on 2026-10-19: adopt Better Auth and follow its standard session
model. The loss in #5 is accepted deliberately: there are no rotating refresh tokens or replay
detection; sessions are Better Auth's database sessions, revocable immediately (cookie cache off).
The decision rule ("without losses") is amended accordingly for this case.

- #10 (MFA mandatory for the privileged role) and #11 (step-up for sensitive actions) are built as
  custom Better Auth plugins/hooks owned by this repository.
- #6 uses `expiresIn` with `disableSessionRefresh` where an absolute TTL is required.
- #16 (Expo SDK 58) and #7 (token storage) must be verified during Phase 4.2.

## Consequences

- The spike code is not committed (scratch only); the evidence is recorded above.
- Whatever the choice, 4.2 keeps the invariants of the current model: authorization is enforced by
  the API, MFA never replaces authorization, the client never decides MFA, and no cross-tenant
  access (mandatory integration tests, plan Phase 4 exit criteria).
