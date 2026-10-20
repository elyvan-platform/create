---
"@elyvan-platform/cli": minor
---

`web-auth` supports two-factor authentication for APIs with the `security` block:

- **Signing in.** When the account has a second factor, sign-in continues on
  `/sign-in/two-factor`, with a code from the authenticator app or a backup code.
- **Enrolment.** `/account/two-factor` sets up a second factor: it shows the authenticator link
  and key, and the backup codes.
- **Superusers.** Those who still need a second factor are sent there by `requireIdentity()`.
  `getSession()` tells that state apart.

The `auth` block answers `GET /auth/features` (`{ twoFactor }`), so `web-auth` offers
two-factor setup only when the API has `security`.
