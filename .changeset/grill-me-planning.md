---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Every project now gets the `grill-me` and `grilling` skills (from `mattpocock/skills`, MIT). The
generated `AGENTS.md` makes stage 1 of the model workflow start by grilling the user on open
decisions; the agent stops after each round and waits for the answers (in non-interactive mode it
still writes the questions, answers them itself and records both), then runs planning (Opus)
and implementation (Sonnet) in sub-agents. `elyvan new plan`, `framing` and `spec` guidance point
to `grilling` too.
