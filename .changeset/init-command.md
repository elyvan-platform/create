---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

New `elyvan init --shape single|monorepo` sets up an existing, empty repository in place: `elyvan.json`, the base of the shape, the AI kit with the `elyvan-cli` skill and supporting docs. A monorepo may now have no apps (add them with `elyvan add app`). It never overwrites files, does not install and does not touch git (ADR 0027). Projects also get `docs/plans/README.md` and `docs/adr/README.md`.
