#!/usr/bin/env node
import { run } from "@elyvan-platform/cli";

// Thin wrapper: `pnpm create @elyvan-platform [args]` is `elyvan create [args]`.
process.exitCode = await run(["create", ...process.argv.slice(2)]);
