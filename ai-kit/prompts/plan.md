---
id: plan
title: Implementation plan
description: Plan the implementation of a spec — phases in dependency order, each with exit criteria and validation.
argument: spec or feature
output: docs/plans/{{slug}}.md
---

Write an implementation plan for: {{input}}

- Base it on the approved spec; link to it.
- Order phases by dependency; keep each phase small enough to validate on its own.
- Give every phase exit criteria and the exact validation that proves them (commands, smoke
  checks).
- Write it to disk; a plan with several phases must be usable by other agents or models without
  the conversation. Keep the status table, the checkboxes and "Next step" up to date as work
  proceeds, in the same commit as the work, so what is done and what is missing is always clear.
- Name the main risks and where the plan addresses them.
- Finish by reviewing it with the `plan-review` skill when it is installed.

<!-- template -->
# Plan — {{title}}

- **Date:** {{date}}
- **Status:** Draft
- **Spec:**
- **Next step:**

## Approach

## Status

| Phase | Status | Commit | Notes |
|---|---|---|---|
| 1 — | Pending | — | |

Statuses: `Pending`, `Next`, `In progress`, `Done`, `Blocked`. `Done` only when every exit
criterion is validated.

## Phases

### Phase 1 —

- Work:
- Exit criteria:
  - [ ]
- Validation:

## Risks

## Out of scope
