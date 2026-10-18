---
name: readiness-check
description: "Use before a demo, pilot, phase change or deploy to decide whether a release candidate is ready: ready, ready with reservations, or not ready."
---

# Readiness Check

Process guide. `AGENTS.md` keeps precedence.

## Goal

A pragmatic, evidence-based decision (template: `readiness`): **ready**, **ready with
reservations** or **not ready**.

## Inputs

Spec and plan, the milestone's acceptance criteria, the current state of the implementation,
the validation actually executed, and known blockers.

## Check

- acceptance criteria of the milestone met;
- `pnpm check`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass on the candidate;
- environment configured (`.env.example` matches what the target needs);
- runtime smoke: `/health`, `/ready`, `/version` answer on the target; mobile apps exported and
  tried on a device when relevant;
- logs and error tracking reachable; known risks documented.

## Rules

- State the validation level actually reached; never claim more than was observed.
- List every reservation and blocker explicitly, with an owner and next step.
