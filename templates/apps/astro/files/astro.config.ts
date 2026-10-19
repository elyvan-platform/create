import node from "@astrojs/node";
import { defineConfig } from "astro/config";

// Server output so the operational endpoints answer at runtime; `pnpm start` runs the build.
export default defineConfig({
	output: "server",
	adapter: node({ mode: "standalone" }),
});
