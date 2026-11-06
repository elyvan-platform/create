---
description: "Use when writing commit messages, preparing commits, branches or pull requests."
---

> Status: Current
> Last reviewed: 2026-10-17

# Commits, Branches and Pull Requests

## Commit format (Conventional Commits)

```text
<type>(<scope>): <subject>

[optional body]

[optional footer(s)]
```

| Type | When |
|---|---|
| `feat` | New feature or capability |
| `fix` | Bug fix |
| `refactor` | Code change without behaviour change |
| `perf` | Performance improvement |
| `test` | Adding or correcting tests |
| `docs` | Documentation only |
| `chore` | Tooling, dependencies, config |
| `ci` | CI/CD changes |
| `build` | Build system changes |

Scopes: `cli`, `create`, `engine`, `templates`, `blocks`, `ai-kit`, `versions`, `e2e`, `deps`,
`ci`, `docs`, `release`.

- Subject: lowercase, imperative, no trailing period, max 72 characters, English.
- Breaking changes: `!` after the scope and a `BREAKING CHANGE:` footer.
- One commit per completed task, made right after the task is validated (see `AGENTS.md` §6.2).
- No generic messages (`fix bug`, `update`, `wip`); no unrelated changes in one commit.

## Branches and pull requests

- `main` is protected. All work happens on branches and merges through pull requests.
- When the checkout is on `main`, create a new branch from up-to-date `main` before making any
  change, then apply the changes on that branch.
- Pull requests use [`.github/pull_request_template.md`](../pull_request_template.md).
- Never merge with required checks failing or still running.
- User-facing CLI changes include a Changeset.
