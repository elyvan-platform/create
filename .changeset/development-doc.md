---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Generated projects get a `docs/development.md` with:
- the first-run commands, including starting the development services, migrating and creating the
  storage bucket;
- what each service is for;
- what every script added by a block does.

`elyvan add` keeps the file up to date, and recreates it in projects made by an older version.
