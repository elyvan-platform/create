import { basename, relative, resolve } from "node:path";
import { z } from "zod";
import { type Command, type CommandValues, writeJson } from "../command.js";
import { writeFiles } from "../engine/apply.js";
import { planInit } from "../engine/init.js";
import type { ProjectSpec } from "../engine/plan.js";
import { afterInstallSteps, describeStep } from "../engine/project.js";
import {
	type AiLevel,
	agents,
	aiLevels,
	kebabCase,
	type Shape,
	scopePattern,
	shapes,
} from "../engine/schema.js";
import { CliError } from "../errors.js";
import { cliVersion } from "../version.js";
import { loadCatalogue } from "./shared.js";

// `elyvan init` (ADR 0027): turns an existing, empty or near-empty repository into an elyvan project.

const usage = "elyvan init [--shape <single|monorepo>] [--template <id>] [options]";

const help = `Prepare the current repository so that agents can use the CLI from then on: elyvan.json, the base
of the shape, the AI kit (AGENTS.md, adapters, skills, lessons) and supporting docs.

Options:
  --shape <single|monorepo>  Project shape (asked when omitted; --yes assumes monorepo)
  --template <id>            App template; required for a single-app project (--yes assumes fastify)
  --name <name>              Project name (default: the directory name)
  --scope <@scope>           Internal package scope of a monorepo (default: @<name>)
  --ai <none|standard|full>  AI development kit (default: standard)
  --agent <id>               claude-code, codex or copilot; repeatable (default: all three)
  --dir <path>               Repository directory (default: current directory)
  -y, --yes                  Accept defaults instead of asking
  --dry-run                  Print the planned files without writing anything

A monorepo starts with no apps: add them with \`elyvan add app <name> --template <id>\`. Existing files
are never overwritten: if a planned file exists, nothing is written and the conflicts are listed.
Dependencies are not installed and git is not touched; run \`pnpm install\` afterwards.
`;

const flagsSchema = z.strictObject({
	shape: z.enum(shapes).optional(),
	template: z.string().optional(),
	name: z.string().optional(),
	scope: z.string().regex(scopePattern, "must look like @acme").optional(),
	ai: z.enum(aiLevels).optional(),
	agent: z.array(z.enum(agents)).optional(),
	dir: z.string().min(1).optional(),
	yes: z.boolean().optional(),
	"dry-run": z.boolean().optional(),
});
type Flags = z.infer<typeof flagsSchema>;

function parseFlags(values: CommandValues): Flags {
	const result = flagsSchema.safeParse(values);
	if (!result.success) {
		const issue = result.error.issues[0];
		const option = issue?.path[0] === undefined ? "" : `--${String(issue.path[0])}: `;
		throw new CliError(`Invalid option ${option}${issue?.message ?? "unknown error"}`, {
			hint: `Usage: ${usage}`,
		});
	}
	return result.data;
}

export const initCommand: Command = {
	name: "init",
	summary: "Set up elyvan, the AI kit and supporting docs in an existing repository",
	usage,
	help,
	options: {
		shape: { type: "string" },
		template: { type: "string" },
		name: { type: "string" },
		scope: { type: "string" },
		ai: { type: "string" },
		agent: { type: "string", multiple: true },
		dir: { type: "string" },
		yes: { type: "boolean", short: "y" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		const flags = parseFlags(values);
		if (args.length > 0) {
			throw new CliError(`Unexpected argument: ${args[0]}`, { hint: `Usage: ${usage}` });
		}
		const catalogue = loadCatalogue();
		const { units } = catalogue;
		const dir = resolve(io.cwd, flags.dir ?? ".");
		const name =
			flags.name ??
			basename(dir)
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-+|-+$/g, "");
		if (!kebabCase.test(name)) {
			throw new CliError(`Project name "${name}" must be kebab-case.`, {
				hint: "Pass --name <name> (lowercase letters, digits and dashes).",
			});
		}
		const prompter = flags.yes === true ? null : io.prompter;
		let spec: ProjectSpec;
		try {
			let shape: Shape | undefined = flags.shape;
			if (shape === undefined) {
				if (prompter !== null) {
					shape =
						(await prompter.select(
							"Project shape",
							[
								{
									value: "monorepo",
									label: "Monorepo (pnpm workspace + Turborepo), apps added later",
								},
								{ value: "single", label: "Single app at the root of the repository" },
							],
							"monorepo",
						)) === "single"
							? "single"
							: "monorepo";
				} else if (flags.yes === true) {
					shape = "monorepo";
				} else {
					throw new CliError("The project shape is required.", {
						hint: "Pass --shape single|monorepo (or --yes for a monorepo).",
					});
				}
			}
			if (shape === "monorepo" && flags.template !== undefined) {
				throw new CliError(
					"--template is for single-app projects; add monorepo apps with `elyvan add app`.",
				);
			}
			if (shape === "single" && flags.scope !== undefined) {
				throw new CliError("--scope is only for monorepos.");
			}
			let template = flags.template;
			if (shape === "single" && template === undefined) {
				if (prompter !== null) {
					template = await prompter.select(
						"App template",
						[...units.apps.values()].map((unit) => ({
							value: unit.id,
							label: `${unit.title} — ${unit.description}`,
						})),
						"fastify",
					);
				} else if (flags.yes === true) {
					template = "fastify";
				} else {
					throw new CliError("A single-app project needs a template.", {
						hint: "Pass --template <id>; run `elyvan list templates` to see them.",
					});
				}
			}
			const ai: AiLevel =
				flags.ai ??
				((prompter === null
					? "standard"
					: await prompter.select(
							"AI development kit",
							[
								{
									value: "standard",
									label: "Standard — AGENTS.md, adapters, instructions, skills, lessons",
								},
								{
									value: "full",
									label: "Full — standard + journal, change reports, readiness gates",
								},
								{ value: "none", label: "None" },
							],
							"standard",
						)) as AiLevel);
			spec = {
				name,
				shape,
				scope: shape === "monorepo" ? (flags.scope ?? `@${name}`) : null,
				apps: shape === "single" && template !== undefined ? [{ name, template }] : [],
				blocks: [],
				ai: { level: ai, agents: flags.agent ?? [...agents], extraSkills: [] },
			};
		} finally {
			prompter?.close();
		}

		const result = planInit(dir, spec, { ...catalogue, cliVersion: cliVersion() });
		if (result.initialised) {
			throw new CliError(`${dir} is already an elyvan project (elyvan.json exists).`, {
				hint: "Use `elyvan sync` and `elyvan ai sync` to bring it up to date.",
			});
		}
		if (result.conflicts.length > 0) {
			throw new CliError(`These files already exist: ${result.conflicts.join(", ")}.`, {
				hint: "Nothing was written. Move or remove them, then run `elyvan init` again.",
			});
		}
		const { plan } = result;
		const dryRun = flags["dry-run"] === true;
		const pending = afterInstallSteps(plan.manifest, units).map(describeStep);
		const addApp = plan.manifest.apps.length === 0;
		const path = relative(io.cwd, dir) || ".";
		const steps = [
			...(path === "." ? [] : [`cd ${path}`]),
			"pnpm install",
			...pending,
			addApp ? "elyvan add app <name> --template <id>   # elyvan list templates" : "pnpm dev",
		];
		if (json) {
			writeJson(io, {
				name,
				directory: dir,
				dryRun,
				manifest: plan.manifest,
				files: plan.files.map((file) => file.path),
				next: steps,
			});
		} else if (dryRun) {
			io.stdout(
				`Would initialise ${name} (${spec.shape}) in ${dir}:\n${plan.files.map((file) => `  ${file.path}\n`).join("")}`,
			);
		}
		if (dryRun) {
			return;
		}
		writeFiles(dir, result.create);
		if (!json) {
			io.stdout(
				[
					`Initialised ${name} (${spec.shape}) in ${dir} — ${plan.files.length} files.`,
					"",
					"Next steps:",
					...steps.map((step) => `  ${step}`),
					"",
				].join("\n"),
			);
		} else {
			io.stderr(`Wrote ${plan.files.length} files to ${dir}\n`);
		}
	},
};
