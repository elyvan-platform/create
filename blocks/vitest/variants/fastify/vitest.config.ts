import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Tests read the same `.env` as `pnpm dev`, when there is one; CI sets the variables instead.
if (existsSync(".env")) {
	process.loadEnvFile(".env");
}

export default defineConfig({});
