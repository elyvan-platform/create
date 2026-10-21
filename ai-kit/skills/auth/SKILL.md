---
name: auth
description: "Use when protecting routes or changing authentication, sessions, MFA and step-up, tenants, tenant permissions or the audit log in the Fastify API (Better Auth), or sign-in in the Next.js and Expo apps."
---

# Authentication and authorization

Execution guide for the auth layers (Better Auth). `AGENTS.md` keeps precedence. The layers present
are listed in `elyvan.json`: `auth`, then optionally `security`, `tenancy` and `permissions`.

## Invariants

- The API decides. Clients never decide roles, MFA, tenants or permissions; they follow responses.
- Two independent authorities: the platform role (`superuser` or `user`) and tenant membership
  with roles. Neither implies the other: a superuser is not a member of any tenant by default.
- MFA and step-up prove identity; they never replace authorization.
- Never trust a `userId`, `tenantId`, role or permission sent by the client when the session or
  the route determines it.

## Layout

- `src/auth/auth.ts` — Better Auth configuration; routes under `/api/auth/*`. Sessions live in the
  database and are checked on every request, so revocation is immediate (no cookie cache).
- `src/auth/features/` — what the other layers add to the configuration (plugins, tables).
- `src/db/schema/auth.ts` and siblings — Better Auth's tables; change them only together with the
  configuration, then `pnpm db:generate` (see the `database` skill).
- `src/plugins/auth.ts` (and `security.ts`, `tenancy.ts`, `permissions.ts`) — the guards.
- `pnpm auth:promote <email>` makes the first superuser.
- With the `email` block, sign-in needs a verified address: sign-up sends the link and returns no
  session. `AUTH_REQUIRE_EMAIL_VERIFICATION=false` turns that off. In integration tests,
  `signUp()` marks the address as verified.

## Protecting a route

Guards run in this order, in `preHandler`:

```ts
app.post("/:tenant/projects", {
  preHandler: [
    app.authenticate,                               // 401 without a valid session
    app.requireTenant,                              // 404 unless the caller is a member
    app.requirePermission({ project: ["write"] }),  // 403 unless a tenant role allows it
    app.requireStepUp(300),                         // 403 step_up_required (sensitive actions only)
  ],
}, handler);
```

- Platform-only routes use `app.requireSuperuser` instead of the tenant guards.
- Read the caller with `identityOf(request)` and the tenant with `tenantOf(request)`; filter every
  tenant query by `tenantOf(request).id`.
- Authorization comes before step-up, so a caller who is not allowed never sees `step_up_required`.
- Errors are `{ "error": "<code>" }`: `unauthorized`, `forbidden`, `tenant_not_found`,
  `mfa_enrollment_required`, `step_up_required`.

## Layers

- **security** — TOTP and backup codes (`/api/auth/two-factor/*`). Superusers must enrol: until
  then their session reaches only the enrolment routes. Trusted devices are off. `POST /step-up`
  with `{ code }` or `{ backupCode }` records a step-up for the session (15 minutes at most); five
  wrong codes revoke the session.
- **tenancy** — tenants are Better Auth organizations (`/api/auth/organization/*`); routes name the
  tenant by slug in a `:tenant` parameter. With `email`, invitation emails link to
  `INVITATION_URL/<id>` (default `http://localhost:3001/invitations`, web-auth's page).
- **permissions** — `src/auth/permissions.ts` declares resources, actions and roles; the
  organization API and `app.requirePermission` both use it. Add the app's resources there.

## Audit log (`audit`)

Record changes that matter for accountability (roles, members, permissions, money, deletions) in
the transaction of the change, so the event and the change succeed or fail together:

```ts
await app.db.transaction(async (tx) => {
  await tx.update(project).set({ name }).where(eq(project.id, id));
  await recordAudit(tx, actorOf(request), {
    action: "project.renamed",          // dot-separated, past tense
    entityType: "project",
    entityId: id,
    tenantId: tenantOf(request).id,     // always, for tenant data
    before: { name: previous.name },    // the changed fields, not whole records
    after: { name },
  });
});
```

- Jobs and scripts use `systemActor("jobs:<name>")`. Never catch an audit error to let the change
  through.
- Secrets, emails and IP addresses are dropped by `sanitize()`; still, pass only what an auditor
  needs. The client IP is stored as an HMAC.
- Better Auth actions are recorded on their own (`src/audit/auth-events.ts`): sign-ins and
  failures, second factors, sign-ups, sign-outs, password resets, admin actions and tenant
  membership changes. Add a route there to record it too; don't record them again in your code.
- Rows are never updated or deleted by the app. Superusers read them with
  `GET /admin/audit-events` (filters `tenantId`, `actorId`, `entityType`, `entityId`, `action`;
  `limit`, `cursor`).

## Clients

- **Next.js (`web-auth`)** — `src/app/api/auth/[...path]/route.ts` forwards `/api/auth/*` to
  `API_URL`, so the session cookie belongs to the web app. Server code calls the API on the user's
  behalf with `sessionHeaders()` from `src/auth/server.ts`; `getFeatures()` reads the API's
  `GET /auth/features` (`{ twoFactor }`) to decide what to offer; `getSession()`, `getIdentity()` and
  `requireIdentity()` read `GET /me` (`requireIdentity()` sends a superuser without a second factor
  to `/account/two-factor`). Browser code uses `src/auth/client.ts`. Pages: `/sign-in`,
  `/sign-in/two-factor` (TOTP or backup code), `/sign-up`, `/forgot-password`, `/reset-password`,
  `/account`, `/account/two-factor` (enrolment, with the `security` block) and
  `/invitations/<id>` (accept or decline a tenant invitation, with `tenancy`). Sign-in and sign-up
  continue to a `next` path on the same site (`nextPath()` refuses anything else).
- **Expo (`mobile-auth`)** — `src/auth/index.ts` exports `auth` (sign-in, `verifySecondFactor()`,
  sign-up, sign-out, `authHeaders()` for other API calls) and `useAuth()` for screens. The session
  token is sent as `Authorization: Bearer` and kept in SecureStore. Screens: `/sign-in`,
  `/two-factor`, `/sign-up`, `/account`. The second factor returns Better Auth's pending cookie in
  `X-Two-Factor-Cookie`, which the API accepts only on `/two-factor/verify-*`.
- **The API's configuration.** `AUTH_TRUSTED_ORIGINS` lists the web app's origins (default
  `http://localhost:3001`, the `next dev` port); set it in production. Requests, emailed links and
  redirects are checked against it. `AUTH_BASE_URL`
  is the URL emailed links point to.
- **Not in the clients yet.** Two-factor enrolment in the Expo app (enrol on the web), turning
  two-factor off and regenerating backup codes (they need a step-up), and password reset in the
  Expo app.

## Testing

Integration tests (`src/**/*.integration.ts`, `pnpm test:integration`) run against the database
from `DATABASE_URL` after `pnpm db:migrate`. Use the helpers in `src/testing/` (`testApp`,
`signUp`, `promote`, `enrol`, `createTenant`, `join`) and cover the refusals: no session, wrong
tenant, missing permission, missing step-up. Cross-tenant access must always be tested.
