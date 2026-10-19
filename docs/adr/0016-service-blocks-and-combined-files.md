# ADR 0016 — Service blocks and files for combined blocks (Phase 5)

- **Status:** Proposed
- **Date:** 2026-10-19

## Context

Phase 5 adds service capabilities (`email`, `storage`) and integrations. A service has a production
provider and a local development stand-in in compose (discovery §2.6 named Mailpit and MinIO). Services
also make other blocks better: with `email`, the auth layers can send password resets,
verification links and tenant invitations. Blocks are additive and never edit existing files, so
that wiring cannot be written by either block alone.

## Decision

1. **`with/<block>/` folders.**
   - **What they hold.** A block may contain `with/<other>/files/` and
     `with/<other>/variants/<template>/`.
   - **When they apply.** Their files are applied only to apps where `<other>` is applied too, or
     when `<other>` is a project block.
   - **Through `add`.** Because `elyvan add` replans the project (ADR 0011), the files appear
     whichever of the two blocks is added second.
   - **Validation.** `<other>` must name another block, checked when the units load.
2. **`email` block** (Fastify, service).
   - **Mailer.** `src/email/mailer.ts` `createMailer(env)` returns `{ send(message) }`, and
     `app.email` exposes it. It uses Resend (`EMAIL_TRANSPORT=resend`, `RESEND_API_KEY`) in
     production and SMTP (`SMTP_URL`, nodemailer) in development and tests, against a Mailpit
     compose and CI service.
   - **Failures.** Sending fails loudly; it never reports success for a message it could not hand
     over.
   - **Integration tests.** The tests read the message back from Mailpit's API (`MAILPIT_URL`).
   - **Auth wiring.** With `auth`, `with/auth` adds an auth feature with
     `emailSender: (env) => SendEmail`. The `AuthFeature` contract (ADR 0015) gains this optional
     field. L1 then configures password reset and email verification, and the tenancy feature
     configures invitation emails.
   - **Tests of the wiring.** `with/auth` and `with/tenancy` ship integration tests: reset through
     the emailed link, refusal of an untrusted `redirectTo`, verification, and an invitation
     accepted only by its invitee.
3. **`storage` block** (Fastify, service).
   - **Client.** `src/storage/storage.ts` `createStorage(env)` (AWS SDK v3) returns `put`, `get`
     (`null` for a missing key), `delete`, `signedUploadUrl`, `signedDownloadUrl`, `check` and
     `ensureBucket`, and `app.storage` exposes it. `/ready` waits for the bucket.
   - **Providers.** It works with any S3-compatible service: `S3_ENDPOINT`, `S3_REGION` (default
     `auto`), `S3_BUCKET`, the key pair, and `S3_FORCE_PATH_STYLE` (default `true`).
   - **Bucket setup.** `pnpm storage:setup` creates the bucket in development and CI (a CI
     `setup` step, and a harness step after the services start).
   - **Development service: RustFS instead of MinIO.** The discovery named MinIO, but
     `minio/minio` no longer has tags on Docker Hub (checked 2026-10-19). RustFS 1.0.3 is
     S3-compatible, Apache-2.0 licensed, has a `/health` endpoint and takes its root credentials
     from the environment, so it replaces MinIO.
   - **Integration tests.** Round trip, missing key, signed upload and download, a tampered
     signature refused, and readiness.
4. **Versions.** Image tags may start with `v` (`axllent/mailpit: v1.31.6`). nodemailer 10 ships
   its own types, so `@types/nodemailer` is not used.
5. **E2E harness.** The compose override now writes one `ports: !override` per service, so
   services with several ports (Mailpit: SMTP and UI) get free host ports.

## Consequences

- Any pair of blocks can be integrated without editing files and without conditional code.
- **Not yet configurable.**
  - Email verification is offered but not required at sign-in (`requireEmailVerification` stays
    off).
  - The texts are plain and in English.
  - Invitation emails carry the invitation id for the web app to accept.
- **Not exercised.** Resend's production path is type-checked but not exercised (no API key in CI).
