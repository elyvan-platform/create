# ADR 0015 — Authentication layers on Better Auth (Phase 4.2)

- **Status:** Proposed
- **Date:** 2026-10-19

## Context

ADR 0014 (Accepted, option A) adopts Better Auth with its standard session model. Phase 4.2 turns
it into four additive blocks, L1 `auth` → L2 `security` → L3 `tenancy` → L4 `permissions`, which
keep the invariants of the `product-factory` model:
- authorization is enforced by the API;
- MFA never replaces authorization;
- the client never decides MFA;
- there is no cross-tenant access.

The blocks must work through both `create` and `add` without editing existing files
(blocks instructions), and the plan's exit criterion is mandatory integration and authorization
tests.

## Decision

1. **Blocks.** Four `capability` blocks for the Fastify template (both shapes), each requiring the
   previous one: `auth` requires `database`, `security` and `tenancy` require `auth`, and
   `permissions` requires `tenancy`. Better Auth 1.7.11 is pinned in `versions/matrix.json`. One
   `auth` skill documents all four layers.
2. **Composition without edits.**
   - **Better Auth configuration.** `src/auth/auth.ts` (L1) builds it. The other layers add modules
     to `src/auth/features/`, each exporting `feature: { schema?, plugins?, accessControl? }`.
     These modules are loaded in file-name order, the same way `src/plugins/` is.
   - **Guards.** Each layer adds a Fastify plugin, wrapped with `fastify-plugin` and declaring its
     `dependencies`. `buildApp()` in the Fastify template now registers a plugin after the
     plugins it depends on. Otherwise the order stays file-name order (`auth` must load after
     `database`).
   - **Policies.** L1 exposes `app.authPolicies`, which run after the session is resolved, and
     `app.authRouteGuards`, which run on `/api/auth/*` before Better Auth sees the request. L2
     uses both. Better Auth `before` hooks were rejected: they do not see the session of a
     `Bearer` request, because the `bearer` plugin rewrites only its own hook's context
     (observed 2026-10-19).
3. **Database.**
   - **Schema folder.** The `database` block's schema moves from `src/db/schema.ts` to the folder
     `src/db/schema/` (`index.ts` for the app's tables). drizzle-kit reads the whole folder, and
     each layer adds its own file (`auth.ts`, `two-factor.ts`, `organization.ts`).
   - **Reserved columns.** Better Auth plugins add columns to `user` and `session`. L1 therefore
     declares the columns that L2 and L3 use (`two_factor_enabled`, `active_organization_id`),
     so adding those layers never changes L1's file.
   - **Migrations.** They stay drizzle-kit generated (LES-008).
   - **`afterInstall`.** The new `block.json` field lists scripts that `create` and `add` run in
     each app the block is added to, after installing. It may name a script of the block or of a
     block it requires, and is checked when the units load. `auth`, `security` and `tenancy`
     declare `db:generate`, so a new project or addition comes with its migration. With
     `--no-install`, the steps are printed (and listed as `pending` in `--json`).
   - **Biome.** The base `biome.json` ignores `drizzle/`, because drizzle-kit's JSON is not
     formatted the way Biome formats it.
4. **L1 `auth`.**
   - **Sign-in and routes.** Email and password, with Better Auth under `/api/auth/*`.
   - **Sessions.** Cookies for browsers and `Authorization: Bearer` for other clients (the
     `bearer` plugin). Sessions are read from the database on every request (cookie cache off),
     so revocation is immediate.
   - **Platform roles.** The `admin` plugin provides `superuser` and `user`, mapped fail-closed:
     anything other than `superuser` is `user`. Impersonation paths are disabled (discovery §2.5).
   - **Guards.** `app.authenticate` and `app.requireSuperuser`, plus `identityOf(request)` and
     `GET /me`.
   - **First superuser.** Created with `pnpm auth:promote <email>`.
   - **Environment.** `AUTH_SECRET` (at least 32 characters), `AUTH_BASE_URL` and
     `AUTH_TRUSTED_ORIGINS`.
5. **L2 `security`.**
   - **Second factor.** TOTP with backup codes (`twoFactor` plugin).
   - **Superusers.** They must enrol: until they do, `app.authenticate` answers 403
     `mfa_enrollment_required`, and the admin API is closed. Once enrolled, a password alone
     issues no session.
   - **Trusted devices.** Refused, so the second factor is never skipped.
   - **Step-up.**
     - `POST /step-up` (`{ code }` or `{ backupCode }`) verifies through Better Auth.
     - It records the time against the session in Better Auth's `verification` table, valid for
       15 minutes. The step-up is bound to the session, which is stricter than binding it to the
       user.
     - Five wrong codes revoke the session.
     - `app.requireStepUp(maxAgeSeconds)` runs after the authorization guards, so a caller who is
       not allowed never sees `step_up_required`.
     - Turning MFA off or regenerating backup codes needs a step-up at most 120 seconds old.
   - **Dropped.** The named sensitive-action catalogue of `product-factory` is not carried over;
     routes pass their maximum age directly.
6. **L3 `tenancy`.**
   - **Tenants.** A tenant is a Better Auth organization, with members, invitations and the
     organization API.
   - **Resolving the tenant.** Routes name the tenant by slug in a `:tenant` parameter.
     `app.requireTenant` resolves it from the database together with the caller's membership. It
     answers 404 `tenant_not_found` both for a missing tenant and for a non-member, so tenants
     cannot be enumerated.
   - **Using the tenant.** `tenantOf(request).id` filters every query, and tenant ids sent by the
     client are ignored. The platform role grants no membership, including for superusers.
   - **Active organization.** Better Auth's "active organization" in the session is not used for
     authorization.
7. **L4 `permissions`.**
   - **Where roles live.** `src/auth/permissions.ts` declares resources, actions and the `owner`,
     `admin` and `member` roles, extending Better Auth's organization statements with an example
     `project` resource. The organization plugin uses the same definitions.
   - **Guard.** `app.requirePermission({ resource: [actions] })` allows a request when any of the
     member's roles allows it. Unknown roles grant nothing.
8. **Tests.**
   - **Where they live.** Each layer ships integration tests (`src/**/*.integration.ts`, run with
     `node --test`, so they work with or without the `vitest` block) and helpers in
     `src/testing/`. The build excludes both.
   - **How they run.** `pnpm test:integration` runs them against `DATABASE_URL`. The `auth`
     block's CI contribution adds that step after the build, with an `AUTH_SECRET`.
   - **Isolation.** L1, L3 and L4 tests switch off the policies of other layers
     (`testApp(…, { policies: false })`); L2 tests the policies.
   - **Engine guard.** Environment variable descriptions are limited to 80 characters, because
     the engine's env renderer does not wrap long strings.

## Consequences

- **Validation.** The four layers were checked against PostgreSQL 18.6 (2026-10-19): 40
  integration tests, covering:
  - sessions and revocation, origin checks, platform roles and the admin API;
  - enrolment, the sign-in gate, step-up binding, maximum age and lockout;
  - cross-tenant refusals and ignored client tenant ids;
  - per-tenant roles and the organization API.

  The E2E variants are `fastify-auth` (create, PR subset) and `add-auth-to-monorepo`, which adds
  the four layers one by one to a monorepo and builds Docker images.
- **Not covered.**
  - Web (Next.js) and Expo client integration (since added by ADR 0019; the Expo client is not
    validated on a device).
  - Email verification and invitation emails, which need the `email` block (Phase 5).
  - Rate limiting is Better Auth's default, active only in production.
- **Known limitations.**
  - The reserved columns in L1 exist even when L2 and L3 are absent.
  - `AUTH_SECRET`'s example value passes validation, so `.env.example` must not be deployed as
    is.
