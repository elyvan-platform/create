---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

With the `auth` and `email` blocks, the verification email is now sent at sign-up, and an
unverified address cannot sign in. Set `AUTH_REQUIRE_EMAIL_VERIFICATION=false` to allow it.
