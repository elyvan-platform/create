import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit reads the same `.env` as the app. `generate` works without a database; `studio` and
// `migrate` need DATABASE_URL.
if (existsSync(".env")) {
	process.loadEnvFile(".env");
}

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/db/schema.ts",
	out: "./drizzle",
	dbCredentials: {
		url: process.env.DATABASE_URL ?? "",
	},
});
