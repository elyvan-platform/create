---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds `elyvan sync`, which regenerates the files elyvan owns, such as `docker-compose.yml`, the CI
workflow and `docs/development.md`, after you upgrade elyvan:
- missing files are created;
- files that differ are rewritten after confirmation (`--yes` skips it);
- nothing else is touched.

`elyvan doctor` now points to it.
