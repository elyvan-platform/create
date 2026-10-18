/** One generated project: the `elyvan create` flags after the name, and whether CI runs it on every push. */
export type Variant = {
	readonly id: string;
	readonly args: readonly string[];
	readonly pr: boolean;
};

// The PR subset covers every template and both shapes; the rest runs nightly, on versions/
// changes and on demand (ADR 0005).
export const variants: readonly Variant[] = [
	{ id: "fastify-single", args: ["--template", "fastify", "--with", "vitest"], pr: true },
	{ id: "nextjs-single", args: ["--template", "nextjs", "--with", "vitest"], pr: true },
	{
		id: "monorepo-fastify-nextjs",
		args: ["--app", "api:fastify", "--app", "web:nextjs", "--with", "vitest"],
		pr: true,
	},
	{ id: "fastify-single-minimal", args: ["--template", "fastify"], pr: false },
	{ id: "nextjs-single-minimal", args: ["--template", "nextjs"], pr: false },
	{ id: "monorepo-minimal", args: ["--app", "api:fastify", "--app", "web:nextjs"], pr: false },
];

/** App templates that run a server and must answer the operational endpoints. */
export const serverTemplates: ReadonlySet<string> = new Set(["fastify", "nextjs"]);
