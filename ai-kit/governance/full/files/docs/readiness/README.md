# Readiness gates

A readiness check is recorded here before each gate; the decision is **ready**, **ready with
reservations** or **not ready**, backed by evidence.

| Gate | When | Minimum evidence |
|---|---|---|
| Demo | Before showing a milestone | Acceptance criteria met; `check`, `typecheck`, `test`, `build` pass |
| Pilot | Before real users | Demo evidence + runtime smoke on the target, known risks documented |
| Deploy | Before each production release | Pilot evidence + environment configured, logs and error tracking reachable |

Name files `<YYYY-MM-DD>-<slug>.md` (`elyvan new readiness <title>` or the `/readiness` command
creates one). State the validation level actually reached.
