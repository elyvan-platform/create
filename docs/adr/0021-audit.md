# ADR 0021 — Audit log written in the transaction of the change

- **Status:** Proposed
- **Date:** 2026-10-20

## Context

With tenants, roles and permissions (ADR 0015), projects need to answer who changed what, and
when. `product-factory` writes "canonical audit" events (`services/canonical-audit.ts`) through
the transaction that owns the change. It sanitises values (no secrets, emails, IP addresses or
SQL) and keeps a hash of the IP. That code also covers impersonation (actor versus subject) and
product slugs, which are excluded here (discovery §2.5).

## Decision

1. **`audit` block** (Fastify, capability, requires `auth`).
   - **Table.** `src/db/schema/audit.ts` defines the `audit_event` table. Its migration is
     generated with `db:generate` (`afterInstall`; LES-008).
   - **Columns.** Actor type and id, action, entity type and id, tenant id, request id, IP hash,
     and `metadata`, `before` and `after` (`jsonb`).
   - **Indexes.** Time, tenant, entity and actor.
   - **Timestamps.** Millisecond precision, so page cursors compare exactly with JavaScript
     dates.
2. **Writing.** `recordAudit(writer, actor, event)` in `src/audit/audit.ts`.
   - **In the change's transaction.** It inserts through the writer it is given, normally the
     transaction of the change: a rolled-back change leaves no event, and an event that cannot
     be written fails the change.
   - **No catch.** There is no catch and no separate transaction. This is the
     `product-factory` rule.
   - **Explicit, not ambient.** Events are written explicitly by the code that makes the change,
     never by hooks that guess what happened.
3. **Actors.**
   - **`actorOf(request)`** returns the signed-in user after `app.authenticate`, otherwise
     `anonymous`. It also records the request id and an HMAC-SHA256 of the client IP, keyed with
     `AUTH_SECRET` and prefixed `audit-ip:`.
   - **`systemActor(name)`** is for jobs and scripts.
   - **No implicit context.** An `AsyncLocalStorage` actor context was not carried over. It
     existed in `product-factory` for impersonation, which is excluded here, so actors are passed
     explicitly.
4. **Sanitising.** `sanitize()` drops:
   - keys that name secrets (`password`, `token`, `secret`, `authorization`, `cookie`, API keys,
     OTP and backup codes);
   - keys that name personal data (`email`, `phone`, `ip`);
   - strings that look like an email or an IPv4 address.

   It also caps depth (8 levels), array length (100) and string length (2000).
5. **Reading.** `GET /admin/audit-events` returns events newest first.
   - **Access.** It needs `authenticate` and `requireSuperuser`.
   - **Filters.** `tenantId`, `actorId`, `entityType`, `entityId` and `action`.
   - **Pages.** `limit` is at most 100. An opaque `cursor` encodes the time and id of the last
     event of the previous page; an invalid cursor answers 400.
6. **Append-only by convention.** The app never updates or deletes rows. A database trigger that
   enforces this would need hand-written SQL in a migration, which LES-008 forbids, so it is left
   to the project.

7. **Auth events** (amended 2026-10-21). `src/plugins/audit-auth.ts` records the Better Auth
   routes listed in `src/audit/auth-events.ts`:
   - sign-in (and failed sign-ins), second factors (and failed codes), sign-up, sign-out and
     password reset;
   - admin role changes, bans, session revocations, password changes and removals;
   - tenant creation and deletion, invitations, accepted invitations, member role changes and
     removals.

   How each event is written:
   - **Actor.** It is the session's user before the call, which a `preHandler` reads before
     Better Auth ends a session. A successful sign-in or sign-up is recorded as made by its own
     user. Failures record the status and Better Auth's code, never the email.
   - **Outside the change's transaction.** Better Auth commits these changes itself, so the event
     is written in `onSend`, after its answer. A failure to write is logged as an error and does
     not change the answer, because the change cannot be undone. This is the one exception to
     decision 2.
   - **Tenant events** carry the tenant id. Their test lives in `with/tenancy`.

## Consequences

- **Auth events validation** (2026-10-21). Four more integration tests (three in the block, one
  with `tenancy`):
  - a sign-in by its user, and a failed one with no email in the event;
  - a sign-out by the session's user;
  - a role change by the superuser who made it;
  - an invitation, its acceptance and a role change, recorded in the tenant.

  All 71 integration tests of `fastify-auth` pass with them.
- **Validation.** Six integration tests against PostgreSQL 18.6 (2026-10-20):
  - the actor, request id and IP hash of a request, with no raw IP stored;
  - anonymous callers;
  - rollback together with the change;
  - a failed event failing the change;
  - sanitising;
  - superuser-only reading, filters and pagination.

  E2E: `fastify-auth` (create) and `add-auth-to-monorepo` (`add audit`).
- **Not covered yet.**
  - **Auth events for routes not in the table** (e.g. email changes, organization settings).
  - **A tenant-scoped read route** for tenant admins, which needs an `audit` resource in
    `src/auth/permissions.ts`.
  - **Retention.**
- **Data protection.** The `before` and `after` values keep what the code passes, minus what
  `sanitize()` drops. Names and other personal data a project passes stay in the log, so projects
  choose what to record.
