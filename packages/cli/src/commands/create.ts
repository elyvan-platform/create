import { join, relative, resolve } from "node:path";
import { z } from "zod";
import { type Command, type CommandValues, writeJson } from "../command.js";
import { ensureEmptyDirectory, writeFiles } from "../engine/apply.js";
import { type AppSpec, type Plan, type ProjectSpec, planProject } from "../engine/plan.js";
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
import type { Units } from "../engine/units.js";
import { CliError } from "../errors.js";
import type { Io } from "../io.js";
import type { Prompter } from "../prompts.js";
import { runProcess } from "../run-process.js";
import { cliVersion } from "../version.js";
import { loadCatalogue } from "./shared.js";

const usage = "elyvan create [name] [options]";

const help = `Options:
  --shape <single|monorepo>  Project shape (default: single)
  --template <id>            App template of a single-app project (default: fastify)
  --app <name>:<template>    App of a monorepo; repeat for several (default: api:fastify)
  --scope <@scope>           Internal package scope of a monorepo (default: @<name>)
  --with <block>             Add a block to every app that supports it; repeatable
  --ai <none|standard|full>  AI development kit for Claude Code, Codex and Copilot (default: standard)
  --dir <path>               Target directory (default: ./<name>)
  --no-git                   Do not initialise a git repository
  --no-install               Do not install dependencies
  -y, --yes                  Accept defaults instead of asking
  --dry-run                  Print the planned files without writing anything

Without a terminal, or with --yes, nothing is asked and defaults apply. Run \`elyvan list\` to see
the templates and blocks.
`;

const flagsSchema = z.strictObject({
	shape: z.enum(shapes).optional(),
	template: z.string().optional(),
	app: z.array(z.string()).optional(),
	scope: z.string().regex(scopePattern, "must look like @acme").optional(),
	with: z.array(z.string()).optional(),
	ai: z.enum(aiLevels).optional(),
	dir: z.string().min(1).optional(),
	git: z.boolean().optional(),
	install: z.boolean().optional(),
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

function requireName(kind: string, name: string): string {
	if (!kebabCase.test(name)) {
		throw new CliError(
			`${kind} name "${name}" must be kebab-case (lowercase letters, digits and dashes).`,
		);
	}
	return name;
}

async function askName(prompter: Prompter, kind: string, defaultValue: string): Promise<string> {
	return requireName(kind, await prompter.text(`${kind} name`, defaultValue));
}

function parseApp(value: string): AppSpec {
	const [name, template, ...rest] = value.split(":");
	if (name === undefined || template === undefined || rest.length > 0) {
		throw new CliError(`Invalid --app ${value}.`, {
			hint: "Use --app <name>:<template>, e.g. --app api:fastify.",
		});
	}
	return { name: requireName("App", name), template };
}

function defaultAppName(units: Units, template: string, taken: readonly AppSpec[]): string {
	const base = units.apps.get(template)?.defaultAppName ?? template;
	let name = base;
	for (let index = 2; taken.some((app) => app.name === name); index += 1) {
		name = `${base}-${index}`;
	}
	return name;
}

type Answers = {
	readonly spec: ProjectSpec;
	readonly git: boolean;
	readonly install: boolean;
};

const defaultTemplate = "fastify";

/** Fills the specification from flags, then from prompts (when interactive), then from defaults. */
async function resolveAnswers(
	nameArg: string | undefined,
	flags: Flags,
	units: Units,
	prompter: Prompter | null,
): Promise<Answers> {
	const templateChoices = [...units.apps.values()].map((unit) => ({
		value: unit.id,
		label: `${unit.title} — ${unit.description}`,
	}));

	let name: string;
	if (nameArg !== undefined) {
		name = requireName("Project", nameArg);
	} else if (prompter !== null) {
		name = await askName(prompter, "Project", "my-app");
	} else if (flags.yes === true) {
		name = "my-app";
	} else {
		throw new CliError("A project name is required.", { hint: `Usage: ${usage} (or pass --yes)` });
	}

	if (flags.template !== undefined && flags.app !== undefined) {
		throw new CliError("--template is for single-app projects and --app for monorepos; use one.");
	}
	const inferred: Shape | undefined =
		flags.app !== undefined ? "monorepo" : flags.template !== undefined ? "single" : undefined;
	if (flags.shape !== undefined && inferred !== undefined && flags.shape !== inferred) {
		throw new CliError(
			inferred === "monorepo"
				? "--app is for monorepos; use --template for a single-app project."
				: "--template is for single-app projects; use --app <name>:<template> in a monorepo.",
		);
	}
	const shape: Shape =
		flags.shape ??
		inferred ??
		(prompter === null
			? "single"
			: await prompter.select(
					"Project shape",
					[
						{ value: "single", label: "Single app" },
						{ value: "monorepo", label: "Monorepo (pnpm workspace + Turborepo)" },
					],
					"single",
				));

	let scope: string | null = null;
	let apps: AppSpec[];
	if (shape === "single") {
		const template =
			flags.template ??
			(prompter === null
				? defaultTemplate
				: await prompter.select("App template", templateChoices, defaultTemplate));
		apps = [{ name, template }];
	} else {
		if (flags.scope !== undefined) {
			scope = flags.scope;
		} else if (prompter !== null) {
			scope = await prompter.text("Package scope", `@${name}`);
			if (!scopePattern.test(scope)) {
				throw new CliError(`Package scope "${scope}" must look like @acme.`);
			}
		} else {
			scope = `@${name}`;
		}
		apps = (flags.app ?? []).map(parseApp);
		if (apps.length === 0 && prompter !== null) {
			do {
				const template = await prompter.select(
					`Template of app ${apps.length + 1}`,
					templateChoices,
					apps.length === 0 ? defaultTemplate : "nextjs",
				);
				const appName = await askName(prompter, "App", defaultAppName(units, template, apps));
				apps.push({ name: appName, template });
			} while (await prompter.confirm("Add another app?", false));
		} else if (apps.length === 0) {
			apps = [{ name: defaultAppName(units, defaultTemplate, []), template: defaultTemplate }];
		}
	}

	let blocks = [...new Set(flags.with ?? [])];
	if (flags.with === undefined && prompter !== null) {
		const required = new Set([
			...(units.shapes.get(shape)?.requires ?? []),
			...apps.flatMap((app) => units.apps.get(app.template)?.requires ?? []),
		]);
		blocks = [];
		for (const block of units.blocks.values()) {
			const offered =
				block.target !== "package" &&
				!required.has(block.id) &&
				block.supports?.shapes.includes(shape) === true &&
				apps.some((app) => block.supports?.templates.includes(app.template));
			if (offered && (await prompter.confirm(`Add ${block.title}? ${block.description}`, false))) {
				blocks.push(block.id);
			}
		}
	}

	const ai: AiLevel =
		flags.ai ??
		(prompter === null
			? "standard"
			: await prompter.select(
					"AI development kit",
					[
						{
							value: "standard",
							label: "Standard — AGENTS.md, adapters, instructions, stack skills, lessons",
						},
						{
							value: "full",
							label: "Full — standard + journal, change reports, product approval, readiness gates",
						},
						{ value: "none", label: "None" },
					],
					"standard",
				));

	const git =
		flags.git ??
		(prompter === null ? true : await prompter.confirm("Initialise a git repository?", true));
	const install =
		flags.install ??
		(prompter === null ? true : await prompter.confirm("Install dependencies with pnpm?", true));

	return {
		spec: {
			name,
			shape,
			scope,
			apps,
			blocks,
			ai: { level: ai, agents: [...agents], extraSkills: [] },
		},
		git,
		install,
	};
}

function describe(plan: Plan): string {
	const apps = plan.manifest.apps.map((app) => `${app.name} (${app.template})`).join(", ");
	return `${plan.manifest.shape === "single" ? "single app" : "monorepo"}: ${apps}`;
}

function report(
	io: Io,
	json: boolean,
	result: {
		plan: Plan;
		dir: string;
		dryRun: boolean;
		git: boolean;
		installed: boolean;
		pending: readonly string[];
	},
): void {
	const { plan, dir, dryRun, git, installed, pending } = result;
	if (json) {
		writeJson(io, {
			name: plan.manifest.name,
			directory: dir,
			dryRun,
			manifest: plan.manifest,
			files: plan.files.map((file) => file.path),
			git,
			installed,
			pending,
		});
		return;
	}
	if (dryRun) {
		io.stdout(
			`Would create ${plan.manifest.name} (${describe(plan)}) in ${dir}:\n${plan.files
				.map((file) => `  ${file.path}\n`)
				.join("")}`,
		);
		return;
	}
	const path = relative(io.cwd, dir) || ".";
	const steps = [
		...(path === "." ? [] : [`cd ${path}`]),
		...(installed ? [] : ["pnpm install", ...pending]),
		"pnpm dev",
	];
	io.stdout(
		[
			`Created ${plan.manifest.name} (${describe(plan)}) in ${dir} — ${plan.files.length} files.`,
			"",
			"Next steps:",
			...steps.map((step) => `  ${step}`),
			"",
		].join("\n"),
	);
}

export const createCommand: Command = {
	name: "create",
	summary: "Create a new project",
	usage,
	help,
	options: {
		shape: { type: "string" },
		template: { type: "string" },
		app: { type: "string", multiple: true },
		scope: { type: "string" },
		with: { type: "string", multiple: true },
		ai: { type: "string" },
		dir: { type: "string" },
		git: { type: "boolean" },
		install: { type: "boolean" },
		yes: { type: "boolean", short: "y" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		const flags = parseFlags(values);
		if (args.length > 1) {
			throw new CliError(`Unexpected argument: ${args[1]}`, { hint: `Usage: ${usage}` });
		}
		const catalogue = loadCatalogue();
		const { units } = catalogue;
		const prompter = flags.yes === true ? null : io.prompter;
		let answers: Answers;
		try {
			answers = await resolveAnswers(args[0], flags, units, prompter);
		} finally {
			prompter?.close();
		}
		const plan = planProject(answers.spec, { ...catalogue, cliVersion: cliVersion() });
		const dir = resolve(io.cwd, flags.dir ?? answers.spec.name);
		const dryRun = flags["dry-run"] === true;
		const steps = afterInstallSteps(plan.manifest, units);
		if (dryRun) {
			report(io, json, { plan, dir, dryRun, git: false, installed: false, pending: [] });
			return;
		}

		ensureEmptyDirectory(dir);
		writeFiles(dir, plan.files);
		io.stderr(`Wrote ${plan.files.length} files to ${dir}\n`);
		const written = `The project files were written to ${dir}.`;
		if (answers.git) {
			runProcess("git", ["init", "--quiet"], dir, `${written} Run \`git init\` there yourself.`);
		}
		if (answers.install) {
			io.stderr("Installing dependencies with pnpm…\n");
			runProcess(
				"pnpm",
				// No lockfile yet; with CI=true pnpm would otherwise require a frozen one.
				["install", "--no-frozen-lockfile"],
				dir,
				`${written} Fix the problem above and run \`pnpm install\` there.`,
			);
			for (const step of steps) {
				runProcess(
					"pnpm",
					[step.script],
					join(dir, step.path),
					`${written} Run \`${describeStep(step)}\` there.`,
				);
			}
		}
		report(io, json, {
			plan,
			dir,
			dryRun,
			git: answers.git,
			installed: answers.install,
			pending: answers.install ? [] : steps.map(describeStep),
		});
	},
};
