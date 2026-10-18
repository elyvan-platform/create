# Change reports

The auditable history of changes made by agents: for each change, the request the agent received
and what was actually done.

## Layout

```txt
docs/changes/<YYYY>/<YYYY-MM-DD>-<area>-<slug>/
  prompt.md
  report.md
```

- `<area>`: a short area name (`api`, `web`, `mobile`, `docs`, `ci`, …); `<slug>`: short and
  searchable, never `update` or `fix`.
- `pnpm changes:check` validates every folder and fails on any problem.

## `prompt.md`

The original request, verbatim. Never summarise or reconstruct it; redact only secrets, and say
where. Include the date, the source (chat, issue, …) and the agent, when known.

## `report.md`

The real execution. Required sections (checked by `pnpm changes:check`):

```md
# <Change title>

## Summary

## Changes

## Validation

- `pnpm check` — passed
- …

Validation level reached: V3

## Risks and follow-ups
```

Validation levels: V0 nothing executed · V1 unit tests · V2 installed · V3 check, typecheck, test
and build pass · V4 runtime smoke passed · V5 verified in the target environment. Never claim a
level that was not observed.

## Journal

Every report is linked from `journal.md`.
