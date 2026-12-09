# ADR 0032 — Grill first, then plan and implement in sub-agents

- **Status:** Proposed
- **Date:** 2026-12-09

## Context

The model workflow (Opus plans, Sonnet implements) let agents write plans from guesses, and
nothing said how open decisions reach the user. The `grill-me` and `grilling` skills from
`mattpocock/skills` (MIT) interview the user in rounds, each question with a recommended answer.

## Decision

1. Every project, and this repository, installs `grill-me` and `grilling` (base template skills).
2. Stage 1 starts with the grilling, in the main session, because only it can ask the user. Facts
   are looked up by the agent; only decisions go to the user. Trivial tasks and fully specified
   requests skip it.
3. After each round the agent stops and waits: no edits, plan, sub-agent or assumed answer (not
   even the recommended one) until the user has answered.
4. After the user confirms, a planning sub-agent (Opus / Astra) writes the plan and an
   implementation sub-agent (Sonnet / Sol) executes it. The confirmed answers travel in the
   sub-agent prompts. Without sub-agents the stages run in order in one session.
5. Agents cite `grilling`, not `grill-me`: `grill-me` disables model invocation upstream, so only
   the user can type it. The `spec`, `framing` and `plan` prompts point to `grilling` too.
6. In non-interactive mode, including autonomous mode (`AGENTS.md` §12), nobody can answer: the
   agent still writes the questions with their recommended answers in the plan's Log or a
   `Proposed` ADR, answers them itself (the recommendation, or its own answer when the evidence
   points elsewhere), records the reason and continues, stopping only for irreversible or
   out-of-scope answers.

## Consequences

- The skills are copied unchanged from upstream; update them by copying again.
- `AGENTS.md` here and its generated template stay in step (§6).
