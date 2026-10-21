---
"@elyvan-platform/cli": minor
---

`mobile-auth` supports sign-in with a second factor.

- **Signing in.** When the account has a second factor, `auth.signIn()` returns `two-factor`.
  The new `/two-factor` screen then completes the sign-in with a code from the authenticator app
  or a backup code.
- **API change (`auth` block).** The API accepts Better Auth's pending second-factor cookie in
  `X-Two-Factor-Cookie`, only on `/two-factor/verify-*`, so native apps can finish the sign-in.
