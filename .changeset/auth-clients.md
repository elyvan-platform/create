---
"@elyvan-platform/cli": minor
---

Next.js and Expo apps can now sign users in to an API with the `auth` block:

- **`web-auth` (Next.js).** Adds sign-in, sign-up, password reset and account pages. A
  same-origin proxy forwards `/api/auth/*` to `API_URL`, so the session cookie belongs to the web
  app. `getIdentity()`, `requireIdentity()` and `sessionHeaders()` are available to server code.
- **`mobile-auth` (Expo).** Adds sign-in, sign-up and account screens, plus `useAuth()`. The
  session token is sent as `Authorization: Bearer` and kept in SecureStore.

Other changes:

- `auth` ignores cookies on requests that cannot come from a browser page: those with a bearer
  token, and state-changing requests without `Origin` or `Referer`. A native app's cookie jar
  therefore no longer triggers Better Auth's browser checks.
- `AUTH_TRUSTED_ORIGINS` defaults to `http://localhost:3001`, the web app's development origin.
- `src/env/public.ts` is now generated in Expo apps; `elyvan sync` updates existing ones.
- `next dev` runs on port 3001, so it no longer collides with an API on 3000.
