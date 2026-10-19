# BLOCKED — Phase 4.1 authentication outcome needs a human decision

> Written by the autonomous agent on 2026-10-19 (AGENTS.md §12: "decisions reserved for a human
> (e.g. the Phase 4.1 auth outcome)"). Delete this file once decided; work resumes from
> `docs/plan/progress.md`.

## What

Phase 4.1 (Better Auth spike) is complete: [ADR 0014](docs/adr/0014-authentication-better-auth-spike.md)
holds the coverage matrix of Better Auth 1.7.11 against the current `product-factory` model, backed
by the official docs and an executable spike. Phase 4.2 (auth → security → tenancy → permissions)
cannot start until the outcome is chosen.

## Why it is blocked

The plan reserves this decision for a human. The decision rule (discovery §2.7) is "adopt Better Auth
if it covers everything we have without losses; otherwise extract our own model". The spike found:

- **Structural loss:** no rotating refresh tokens / replay detection — Better Auth uses long-lived,
  immediately revocable database sessions (revocation verified in the spike).
- **Buildable gaps:** MFA mandatory for the privileged role only, and a step-up token for sensitive
  actions — both need custom plugins.
- **Unverified:** the Expo client on SDK 58 (its guide targets SDK 55); cross-domain cookies.
- **Covered:** email/password, short-lived JWT + JWKS, TOTP + backup codes with no session before
  the second factor (verified), session revocation, organizations/memberships, roles and custom
  permissions, admin session management, Fastify mounting, Drizzle schema generation.

## What is needed

1. Choose **A** (adopt Better Auth + custom plugins, accept the session model), **B** (extract our own
   model), or **C** (hybrid), as described in ADR 0014 — or amend the decision rule.
2. If A or C: confirm that losing refresh-token rotation is acceptable.
3. Record the outcome by setting ADR 0014's status (Accepted/Rejected with the chosen option).

## Evidence

- ADR 0014 (matrix, options, assessment).
- Spike (2026-10-19, scratch, not committed): Better Auth 1.7.11 handler on PostgreSQL 18.6 with
  `bearer`, `jwt` and `twoFactor` — results listed in ADR 0014 "Evidence gathered".

## Also awaiting review (not blocking)

Proposed ADRs 0002–0013 — see `docs/plan/progress.md`.
