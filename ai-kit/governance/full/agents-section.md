
## 7. Governance (full)

- **Change reports.** Every change made by an agent creates
  `docs/changes/<YYYY>/<YYYY-MM-DD>-<area>-<slug>/` with `prompt.md` (the original request,
  verbatim) and `report.md` (what was actually done and validated), following
  `docs/changes/README.md`. Trivial documentation-only changes may skip it if the journal says
  why.
- **Journal.** Add one line per change to `journal.md`, newest first, linking the report.
- **Products.** New products or major features start in `docs/products/<slug>/` (copy
  `docs/products/_template/`). Implementation starts only when `approval.md` says
  `status: approved`; a material scope change needs a new approval.
- **Readiness gates.** Before a demo, pilot or deploy, record a readiness check in
  `docs/readiness/` (see `docs/readiness/README.md`).
- Run `pnpm changes:check` before finishing; it validates every change folder and the journal.
