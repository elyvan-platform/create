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

- `auth` ignores the cookies of requests that carry a bearer token, so a native app's cookie jar
  does not trigger Better Auth's browser checks.
- `src/env/public.ts` is now generated in Expo apps; `elyvan sync` updates existing ones.
- `next dev` runs on port 3001, so it no longer collides with an API on 3000.
