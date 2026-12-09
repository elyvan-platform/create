# GitHub Copilot Instructions

> Status: Current
> Last reviewed: 2026-10-17

Thin adapter for GitHub Copilot. `AGENTS.md` is the canonical source of rules and wins on conflict.

## Mandatory reading order

1. [`AGENTS.md`](../AGENTS.md)
2. [`lessons.md`](../lessons.md) — entries for the area being touched
3. The ADRs in [`docs/adr/`](../docs/adr/) relevant to the change
4. Applicable area rules in [`.github/instructions/`](instructions/)

## Quick rules

- Do not duplicate or reinterpret global rules outside `AGENTS.md`.
- Generated projects must stay independent of this repository and of private packages.
- Dependency versions live only in `versions/`.
- Report the validation level actually reached; never claim more than was observed.
- Model workflow and per-task commits: `AGENTS.md` §6.1–6.2 (grill the user with `grilling` first, then a planning sub-agent on Astra and an implementation sub-agent on Sol; latest versions); open plans are offered for resuming at session start (§6.3).
