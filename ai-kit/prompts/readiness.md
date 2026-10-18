---
id: readiness
title: Readiness check
description: Decide whether a milestone or release candidate is ready — with evidence, reservations and blockers.
argument: milestone or release
output: docs/readiness/{{date}}-{{slug}}.md
---

Write a readiness check for: {{input}}

- Gather evidence first: acceptance criteria, validation actually executed, runtime smoke
  results, known issues. Run what is missing or record it as not executed.
- Decide: ready, ready with reservations, or not ready. Never claim more than was observed.
- Use the `readiness-check` skill when it is installed.

<!-- template -->
# Readiness — {{title}}

- **Date:** {{date}}
- **Milestone / release:**

## Evidence

- [ ] Acceptance criteria met
- [ ] `pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass
- [ ] Environment configured for the target
- [ ] Runtime smoke (`/health`, `/ready`, `/version`; device check for mobile apps)
- [ ] Known risks documented

## Validation level reached

## Decision

Ready / Ready with reservations / Not ready

## Reservations and blockers

## Next steps
