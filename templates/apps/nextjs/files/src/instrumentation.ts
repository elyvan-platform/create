/** Validates the environment when the server starts, so a bad configuration fails fast. */
export async function register(): Promise<void> {
	if (process.env.NEXT_RUNTIME === "nodejs") {
		const { loadEnv } = await import("./env/load.ts");
		loadEnv();
	}
}
