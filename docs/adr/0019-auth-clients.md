# ADR 0019 — Sign-in clients for Next.js and Expo

- **Status:** Proposed
- **Date:** 2026-10-20

## Context

The auth layers (ADR 0015) run in the Fastify API, but no generated app could sign a user in:
Next.js and Expo apps had no client, so a login worked only through `curl`. ADR 0014 listed both
clients as partial (#15, web) and unverified (#16, Expo SDK 58).

Constraints:
- **Additive blocks.** A block adds files and never edits existing ones. The blocks also cannot
  change another app of the monorepo, because a block applies to one app.
- **The API decides.** Clients follow its answers (ADR 0015).
- **Better Auth's checks** (1.7.11, read in `origin-check.mjs` and exercised on 2026-10-20). A
  state-changing request that carries a cookie, or Fetch Metadata headers (`sec-fetch-*`), must
  send a trusted `Origin`, or it gets 403 `MISSING_OR_NULL_ORIGIN`. A request with neither is not
  checked.

## Decision

1. **`web-auth` (Next.js, capability).**
   - **Same-origin proxy.** `src/app/api/auth/[...path]/route.ts` forwards `/api/auth/*` to
     `API_URL`:
     - it keeps the request's headers (minus hop-by-hop ones) and redirects (`redirect: "manual"`);
     - it returns every `Set-Cookie` of the API's answer.

     The session cookie therefore belongs to the web app's origin. Cross-site cookies, which
     browsers increasingly block and which Better Auth does not document, are not needed. The
     route reads `API_URL` when a request comes in, so the same build runs in every environment.
     Next.js `rewrites` were rejected: their target is fixed when the app is built.
   - **Server helpers.** `src/auth/server.ts` forwards the Better Auth cookies to the API.
     `getIdentity()` reads `GET /me` and returns `null` on a 401; other refusals throw, so a
     failure never looks like "signed out" (LES-006). `requireIdentity()` redirects to `/sign-in`.
   - **Pages.** `/sign-in`, `/sign-up` (it says to check the inbox when verification is
     required), `/forgot-password`, `/reset-password` (from the emailed link) and `/account`
     (with sign-out). They are plain forms, with no styling or UI library.
   - **No dependency.** The pages call Better Auth's HTTP API with `fetch`; `better-auth/react` is
     not needed for these flows.
   - **Tests.** The proxy is tested against a stand-in API in `src/auth/proxy.integration.ts`
     (`pnpm test:integration`, which works with or without the `vitest` block). The CI step is
     the one the `auth` block contributes.
2. **`mobile-auth` (Expo, capability).**
   - **The session.** `src/auth/session.ts` (no React Native imports, tested with `node --test`)
     sends the session token as `Authorization: Bearer`, with `credentials: "omit"`. The `bearer`
     plugin of L1 returns that token in `set-auth-token`. The token is stored through a
     `TokenStorage`; `src/auth/secure-storage.ts` stores it in `expo-secure-store` (58.0.2, the
     SDK 58 version). The client needs no `Origin` and no change to the API.
   - **State.** `restore()` checks the stored token with `GET /me`:
     - a 401 clears the token;
     - a network failure gives the explicit `error` state and keeps the token.

     `signOut()` revokes the session on the API before it forgets the token. When revoking
     fails, it throws and the app stays signed in.
   - **Screens.** `useAuth()` (`useSyncExternalStore`, no provider, so `_layout.tsx` is not
     edited) and the screens `/sign-in`, `/sign-up` and `/account`.
   - **`@better-auth/expo` was rejected.** It needs its server plugin in the API, which a block
     on the Expo app cannot add. It also needs extra native packages (`expo-network`,
     `expo-web-browser`), and its authorization-proxy endpoint redirects to any `https` URL. Its
     benefit is OAuth and deep-link flows, which the auth layers do not offer.
3. **Requests that cannot come from a browser page drop cookies (L1 `auth`).** In
   `src/plugins/auth.ts`, these requests to `/api/auth/*` reach Better Auth without their
   `Cookie` header:
   - requests with `Authorization: Bearer`;
   - state-changing requests (not `GET`) with neither `Origin` nor `Referer`.

   The details:
   - **Why.** React Native's HTTP stack may keep `Set-Cookie` despite `credentials: "omit"`.
     The cookie would then make Better Auth ask a native app for an `Origin` it does not have.
     That covers signed-in calls, and also signing in again after a session ended while its
     cookie stayed in the jar.
   - **Why it is safe.** Browsers never attach a bearer token by themselves, and they send
     `Origin` on every state-changing request. A request without cookies carries no ambient
     credentials, so no cross-site request gains anything.
   - **Tests.** Two integration tests fail without the change (403) and pass with it:
     - a bearer sign-out with a cookie and no `Origin`;
     - a sign-in with a kept cookie and no `Origin`.
4. **`publicEnvPrefix` in `template.json` (schema change).**
   - Expo inlines a variable only where it is read literally, so `src/env/public.ts` had to list
     every variable by hand (ADR 0009). The `expo` template now declares
     `"publicEnvPrefix": "EXPO_PUBLIC_"`.
   - The engine generates `src/env/public.ts` from the app's variables (engine-owned, so `add`
     and `sync` keep it current). It refuses a variable without the prefix in such an app.
5. **Next.js development port.** `next dev --port 3001`, so `pnpm dev` in a monorepo with an API
   on 3000 does not collide. `next start` keeps `PORT`.
6. **`AUTH_TRUSTED_ORIGINS` defaults to `http://localhost:3001`**, the web app's development
   origin. Without it, the web pages would be refused with 403 `INVALID_ORIGIN` until the variable
   was set. Production sets it to the real web origins.

7. **Two-factor in `web-auth`** (amended 2026-10-20).
   - **Sign-in.** When sign-in answers `twoFactorRedirect`, `signIn()` returns `two-factor` and
     the page moves to `/sign-in/two-factor`. That page takes a TOTP code or a backup code and
     calls `verify-totp` or `verify-backup-code`.
   - **Why this works through the proxy.** Better Auth's pending `two_factor` cookie belongs to the
     web origin, like the session cookie, so the second factor completes there.
   - **Enrolment.** `getSession()` tells `mfa_enrollment_required` apart, and
     `requireIdentity()` redirects it to `/account/two-factor`. That page:
     - confirms the password (`two-factor/enable`);
     - shows the `otpauth://` link, the key and the backup codes;
     - turns two-factor on with the first code.
   - **Only when offered.** The web app cannot know the API's blocks, so the `auth` block now
     answers `GET /auth/features` with `{ twoFactor }`, read from the configured Better Auth
     plugins. The pages offer enrolment only when it is true. An API without the route (older
     projects) offers none (review of PR #16).
   - **No QR code.** It would need a dependency; authenticator apps accept the link or the key.
   - **Left out.** Turning two-factor off and regenerating backup codes need a step-up (ADR 0015),
     and stay out.
   - **Expo.** The second factor would need the `two_factor` cookie, which the API drops from
     native requests (decision 3), so the Expo client still refuses it explicitly.

8. **Tenant invitations in `web-auth`** (amended 2026-10-21).
   - **The email.** It links to `INVITATION_URL/<id>`. `INVITATION_URL` is a `tenancy` variable,
     defaulting to `http://localhost:3001/invitations`. The email keeps the id for other clients.
   - **The page.** `/invitations/<id>` sends a visitor without a session to sign in, and comes back
     afterwards. It reads `get-invitation` with the session, so only the recipient sees the tenant,
     the inviter and the role, then accepts or declines.
   - **Unavailable invitations.** An expired, answered or foreign invitation shows Better Auth's
     reason.
   - **Coming back.** Sign-in, sign-up, the second-factor step, enrolment and the emailed
     verification link carry a `next` path.
   - **No open redirect** (review of PR #19). `nextPath()` refuses control characters and
     backslashes. It then parses the value against a fixed origin, the way the browser will, and
     keeps it only when the origin is unchanged. A prefix check alone let `/<tab>/evil.example`
     through: the URL parser drops the tab.
   - **Only when offered.** `GET /auth/features` gains `tenancy`. Without it, the page says
     invitations are not offered.

9. **Two-factor in `mobile-auth`** (amended 2026-10-21).
   - **The obstacle.** Better Auth completes a second factor only with the pending `two_factor`
     cookie it sets at sign-in, and the API drops cookies from native requests (decision 3).
   - **The header.** A native client returns that cookie in `X-Two-Factor-Cookie`. The `auth`
     block accepts it only:
     - on `/two-factor/verify-*`;
     - when it has the shape of that cookie (`<prefix>.two_factor=<value>`).

     It then makes it the request's only cookie, with the API's own origin.
   - **Why it is safe.** Browsers cannot send a custom header to another site without CORS, so no
     other page can use this. The cookie value stays the secret, and the API forwards a malformed
     header to no one.
   - **The app.** `signIn()` returns `two-factor` and keeps the pending cookie in memory. React
     Native exposes `Set-Cookie` to JavaScript; `@better-auth/expo` relies on the same. The
     `/two-factor` screen calls `verifySecondFactor(code, "totp" | "backup")`.
   - **Left out.** Enrolment on mobile: a superuser who must enrol is told by `/me`
     (`mfa_enrollment_required`) and sets it up on the web.

## Consequences

- **Validation** (2026-10-20, a generated monorepo with api + `auth` + `email`, web + `web-auth`
  and mobile + `mobile-auth`, against PostgreSQL and Mailpit). Through the web proxy, as a
  browser sends them:
  - sign-up starts no session, and sign-in is refused before verification (403);
  - the emailed link verifies the address and redirects to `/sign-in?verified=1`;
  - sign-in sets the first-party cookie, `/account` renders the user, and after sign-out
    `/account` redirects;
  - a foreign `Origin` is refused (403 `INVALID_ORIGIN`);
  - password reset works through the emailed link.

  The mobile session ran in Node against the same API, with a `fetch` that sends only the app's
  headers and keeps cookies like a native jar. It covered:
  - a wrong password (401) and sign-in;
  - restore after a restart, and sign-out with the jar's cookie;
  - sign-up with verification, and the network-error state.
- **Not validated.** The Expo screens on a device or simulator (AGENTS.md §7); `expo export`
  proves only that they bundle. Whether React Native sends Fetch Metadata headers was not
  observed; the client does not depend on it, except that sign-in would then need an `Origin`.
- **Two-factor validation** (decision 7, 2026-10-20). Through the web proxy, with the `security`
  block:
  - a promoted superuser is redirected to enrolment, enrols and confirms with a TOTP code;
  - the next sign-in asks for the second factor;
  - a wrong code is refused, and a backup code signs in.

  `auth-clients` E2E now includes `security`.
- **Mobile two-factor validation** (decision 9, 2026-10-21).
  - **Security integration tests (2).** A native sign-in (no `Origin`, a kept cookie) completes
    through `X-Two-Factor-Cookie`, and a header naming another cookie is refused.
  - **Mobile unit tests.** The pending cookie is sent back, and there is no second factor without
    a pending sign-in.
  - **Against the real API**, with React Native-like networking (a cookie jar, `Set-Cookie`
    comma-joined):
    - sign-in returned `two-factor`, and a wrong code was refused (401);
    - the TOTP code signed in;
    - after sign-out, a backup code signed in.
  - **Not validated on a device**, like the rest of the Expo client.
- **Invitation validation** (decision 8, 2026-10-21). Through the web proxy, with email
  verification on:
  - an owner created a tenant and invited an address without an account;
  - the emailed link sent the invitee to `/sign-in?next=/invitations/<id>`;
  - they signed up, and the verification link returned to sign-in with the same `next`;
  - after sign-in the page showed the invitation, and accepting made them a member;
  - another signed-in user saw "You are not the recipient of the invitation" with no buttons.

  `auth-clients` E2E now includes `tenancy`.
- **Not covered yet.**
  - **Two-factor enrolment in the Expo app** (sign-in with a second factor works, decision 9).
  - **Password reset in the Expo app.**
  - **An Astro client.**
  - **Inviting from the web** (the API's organization routes do it).
- **Configuration.** `AUTH_TRUSTED_ORIGINS` must list the web origin in production (development
  works with the default, checked with the generated `.env.example` files). `AUTH_BASE_URL` stays the
  API's URL; emailed links verify there and redirect to the web app.
- **Existing projects.**
  - **Expo apps.** `src/env/public.ts` becomes generated: `elyvan doctor` reports it and
    `elyvan sync` rewrites it.
  - **Fastify apps with `auth`.** They keep their `src/plugins/auth.ts` without the cookie change,
    because `add` does not rewrite a block's files.
