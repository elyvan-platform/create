import { defineConfig, devices } from "@playwright/test";

// Runs e2e/*.e2e.ts against the production build (`pnpm build` first); the server starts here.
const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
	testDir: "./e2e",
	testMatch: "**/*.e2e.ts",
	forbidOnly: process.env.CI !== undefined,
	reporter: "list",
	use: {
		baseURL,
		trace: "retain-on-failure",
	},
	projects: [
		{
			name: "chromium",
			use: devices["Desktop Chrome"],
		},
	],
	webServer: {
		command: "pnpm start",
		url: `${baseURL}/health`,
		env: {
			PORT: String(port),
			HOST: "127.0.0.1",
			HOSTNAME: "127.0.0.1",
		},
		reuseExistingServer: process.env.CI === undefined,
	},
});
