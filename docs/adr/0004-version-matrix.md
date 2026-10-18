# ADR 0004 — Version matrix

- **Status:** Proposed
- **Date:** 2026-10-18

## Context

Generated projects use the latest stable versions, pinned per CLI release and validated by E2E
(ADR 0001, decision 5). Versions must have a single source (LES-007) and coherent families
(React, Expo SDK, Sentry) must move together.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| A. One JSON file `versions/matrix.json`, exact versions, families declared | Single source, trivially validated, bundled with the CLI | Large file over time |
| B. Versions inside each template/block manifest | Local to the unit | Duplicates shared packages (`zod`, `typescript`); drift |
| C. Resolve `latest` from the registry at generation time | Always fresh | Not reproducible, not E2E-validated |

## Decision

Option A.

```jsonc
{
  "schemaVersion": 1,
  "runtime": { "node": "24", "pnpm": "12.14.0" },
  "packages": {
    "typescript": "7.0.2",
    "zod": "…"
  },
  "families": {
    "react": ["react", "react-dom", "@types/react", "@types/react-dom"]
  }
}
```

- Exact versions only; stable releases only (no `-beta`, `-rc`, `-canary`, `-next`).
- Templates and blocks reference packages **by name**; a name missing from the matrix is an engine
  error (P4 guard). A repository test fails if any template or block file declares a version.
- Generated projects always use **pnpm catalogs**: the engine writes the versions of the packages
  actually used into the `catalog` of the generated `pnpm-workspace.yaml`, and every
  `package.json` references them as `catalog:`. This holds for single apps too, so both shapes use
  one mechanism.
- Families are bumped together; the bump tooling (cross-cutting, plan §4) refuses partial family
  bumps.
- The matrix is shipped inside the CLI package, so a given CLI release always generates the
  versions it was validated with.

## Consequences

- Positive: one place to bump; reproducible generation; no versions scattered in templates.
- Negative: catalogs in single-app projects are less common; if a framework tool (e.g. Expo
  version checks) does not understand `catalog:`, this ADR is revisited for that template.
- Follow-ups: version-detection script and bump PR workflow; repository test for stray versions.
