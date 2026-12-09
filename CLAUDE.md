# CLAUDE.md

> Status: Current
> Last reviewed: 2026-10-17

Thin adapter for Claude Code. `AGENTS.md` is the canonical source of rules and wins on conflict.

## Mandatory reading order

1. [`AGENTS.md`](AGENTS.md)
2. [`lessons.md`](lessons.md) — entries for the area being touched
3. The ADRs in [`docs/adr/`](docs/adr/) relevant to the change
4. Applicable area rules in [`.github/instructions/`](.github/instructions/)

## Notes

- Skills live in `.agents/skills/`; `.claude/skills` is a link to that folder. Skills are
  execution guides, not global rules.
- Model workflow and per-task commits: `AGENTS.md` §6.1–6.2 (grill the user with `grilling` first, then a planning sub-agent on Opus and an implementation sub-agent on Sonnet; latest versions); open plans are offered for resuming at session start (§6.3).
- Do not use this file as an architectural source of truth.
