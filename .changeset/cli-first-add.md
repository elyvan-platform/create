---
"@elyvan-platform/cli": patch
"@elyvan-platform/create": patch
---

Generated `AGENTS.md` and the `project-conventions` skill now tell agents to always add apps, packages and blocks with `elyvan add`, never by hand. A new `elyvan-cli` skill (installed in every project) maps each task to its command. Plans with several phases are now written to disk with per-phase status.
