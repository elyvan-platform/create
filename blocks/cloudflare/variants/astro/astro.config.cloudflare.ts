import cloudflare from "@astrojs/cloudflare";
import type { AstroUserConfig } from "astro";
import base from "./astro.config.ts";

// The Cloudflare build (`pnpm cloudflare:build`), next to the Node one in astro.config.ts: pages are
// prerendered into static assets, served without running the Worker; only the operational
// endpoints run on it, so they answer at runtime and validate the environment.
const onDemand = new Set(["src/pages/health.ts", "src/pages/ready.ts", "src/pages/version.ts"]);

const config: AstroUserConfig = {
	...base,
	output: "static",
	adapter: cloudflare({ imageService: "passthrough", prerenderEnvironment: "node" }),
	session: false,
	outDir: "./dist/cloudflare",
	integrations: [
		...(base.integrations ?? []),
		{
			name: "cloudflare-on-demand-routes",
			hooks: {
				"astro:route:setup": ({ route }) => {
					if (onDemand.has(route.component)) {
						route.prerender = false;
					}
				},
			},
		},
	],
};

export default config;
