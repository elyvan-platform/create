#!/usr/bin/env bash
cd "$CLAUDE_PROJECT_DIR" || exit 0
if [ -f DONE.md ] || [ -f BLOCKED.md ] || [ -f STOP ]; then exit 0; fi
echo '{"decision":"block","reason":"Plan not finished. Continue with the next step in docs/plan/progress.md following AGENTS.md §12."}'