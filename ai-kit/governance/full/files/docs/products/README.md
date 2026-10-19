# Products

One folder per product or major feature: `docs/products/<slug>/`, started from
[`_template/`](_template/).

| File | Purpose |
|---|---|
| `vision.md` | Problem, users, value and what is out (the framing) |
| `spec.md` | Scope, rules and acceptance criteria |
| `plan.md` | Phases in dependency order, each with exit criteria |
| `approval.md` | The approval state; implementation starts only when it is `approved` |

A material change of scope after approval sets `approval.md` back to `pending` until it is approved
again.
