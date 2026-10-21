---
"@elyvan-platform/cli": minor
---

The `audit` block now records Better Auth actions automatically:

- **Sign-in and accounts.** Sign-ins and failed sign-ins, second factors, sign-ups, sign-outs and
  password resets.
- **Admin actions.** Role changes, bans, session revocations, password changes and removals.
- **Tenants.** Tenant creation, invitations, accepted invitations, role changes and removals,
  with the tenant id.

The actor is the user of the session that made the change, and failed attempts never store the
email.
