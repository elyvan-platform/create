---
"@elyvan-platform/cli": minor
---

Tenant invitations can be accepted from the web app.

- **The email.** With `email`, the invitation email links to `INVITATION_URL/<id>`.
  `INVITATION_URL` is a new `tenancy` variable, defaulting to
  `http://localhost:3001/invitations`.
- **The page.** `web-auth`'s `/invitations/<id>` shows the invitation to its recipient, who can
  accept or decline it.
- **Signing in first.** Sign-in, sign-up, two-factor and email verification return to the page
  afterwards (a `next` path, restricted to the same site).
- **`GET /auth/features`** also reports `tenancy`.
