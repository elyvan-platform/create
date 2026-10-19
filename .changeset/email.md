---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the `email` block for Fastify apps: `app.email.send()` through Resend in production and SMTP
to a local Mailpit inbox in development, with integration tests. With the auth layers it also
sends password reset, email verification and tenant invitation emails.
