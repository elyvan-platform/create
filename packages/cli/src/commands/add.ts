import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type Command, writeJson } from "../command.js";
import { planAddition } from "../engine/add.js";
import { writeFiles } from "../engine/apply.js";
import { genericPackageBlock, type ProjectSpec } from "../engine/plan.js";
import {
	afterInstallSteps,
	describeStep,
	readProjectManifest,
	writeProjectManifest,
} from "../engine/project.js";
import { kebabCase } from "../engine/schema.js";
import { CliError } from "../errors.js";
import { runProcess } from "../run-process.js";
import { cliVersion } from "../version.js";
import { loadCatalogue, projectDir } from "./shared.js";

const usage =
	"elyvan add app <name> --template <id> | elyvan add package <name> | elyvan add <block> [--app <name>]";

export const addCommand: Command = {
	name: "add",
	summary: "Add an app, a package or a capability to an existing project",
	usage,
	help: `Options:
  --template <id>   Template of a new app (add app)
  --app <name>      Add a capability to one app only (default: every app that supports it)
  --dir <path>      Project directory (default: current directory)
  --no-install      Do not install dependencies afterwards
  --dry-run         Print the planned changes without writing anything

New files are created, package.json and the pnpm catalog get the entries they need, and
elyvan.json is updated. Other existing files are never edited; they are listed for review.
`,
	options: {
		template: { type: "string" },
		app: { type: "string" },
		dir: { type: "string" },
		install: { type: "boolean" },
		"dry-run": { type: "boolean" },
	},
	run: async ({ io, json, args, values }) => {
		const dir = projectDir(io, values);
		const manifest = readProjectManifest(dir);
		const catalogue = loadCatalogue();
		const [what, name, ...rest] = args;
		if (what === undefined || rest.length > 0) {
			throw new CliError("Say what to add.", { hint: `Usage: ${usage}` });
		}

		let change: (spec: ProjectSpec) => ProjectSpec;
		let description: string;
		if (what === "app") {
			const template = values.template;
			if (name === undefined || typeof template !== "string") {
				throw new CliError("add app needs a name and --template.", { hint: `Usage: ${usage}` });
			}
			if (!kebabCase.test(name)) {
				throw new CliError(`App name "${name}" must be kebab-case.`);
			}
			if (manifest.shape !== "monorepo") {
				throw new CliError("A single-app project has exactly one app.", {
					hint: "Apps can be added to monorepos only.",
				});
			}
			change = (spec) => ({ ...spec, apps: [...spec.apps, { name, template }] });
			description = `app ${name} (${template})`;
		} else if (what === "package") {
			if (manifest.shape !== "monorepo") {
				throw new CliError("A single-app project has no packages.", {
					hint: "Packages can be added to monorepos only.",
				});
			}
			if (name === undefined) {
				const blocks = [...catalogue.units.blocks.values()]
					.filter((unit) => unit.kind === "package" && unit.id !== genericPackageBlock)
					.map((unit) => unit.id);
				throw new CliError("Name the package to add.", {
					hint: `Package blocks: ${blocks.join(", ")}. Any other kebab-case name creates an empty package.`,
				});
			}
			// A package block by its name; otherwise an empty package with that name (ADR 0031).
			const isBlock =
				name !== genericPackageBlock && catalogue.units.blocks.get(name)?.kind === "package";
			change = isBlock
				? (spec) => ({ ...spec, blocks: [...spec.blocks, name] })
				: (spec) => ({ ...spec, packages: [...(spec.packages ?? []), name] });
			description = `package ${name}`;
		} else {
			if (name !== undefined) {
				throw new CliError(`Unexpected argument: ${name}`, { hint: `Usage: ${usage}` });
			}
			const block = catalogue.units.blocks.get(what);
			if (block === undefined || block.kind === "package") {
				throw new CliError(`Unknown capability: ${what}.`, { hint: "Run `elyvan list blocks`." });
			}
			const app = values.app;
			if (typeof app === "string") {
				if (!manifest.apps.some((entry) => entry.name === app)) {
					throw new CliError(`Unknown app: ${app}.`, {
						hint: `Apps: ${manifest.apps.map((entry) => entry.name).join(", ")}.`,
					});
				}
				change = (spec) => ({
					...spec,
					apps: spec.apps.map((entry) =>
						entry.name === app ? { ...entry, blocks: [...(entry.blocks ?? []), what] } : entry,
					),
				});
				description = `${what} to ${app}`;
			} else {
				change = (spec) => ({ ...spec, blocks: [...spec.blocks, what] });
				description = what;
			}
		}

		const addition = planAddition(dir, manifest, change, {
			...catalogue,
			cliVersion: cliVersion(),
		});
		const dryRun = values["dry-run"] === true;
		const install = values.install !== false;
		const steps = afterInstallSteps(addition.manifest, catalogue.units, manifest);
		if (!dryRun) {
			writeFiles(dir, addition.create);
			for (const file of addition.update) {
				mkdirSync(dirname(join(dir, file.path)), { recursive: true });
				writeFileSync(join(dir, file.path), file.content);
			}
			writeProjectManifest(dir, { ...addition.manifest, generator: { cli: cliVersion() } });
			const written = `The changes were written to ${dir}.`;
			if (install) {
				io.stderr("Installing dependencies with pnpm…\n");
				runProcess(
					"pnpm",
					// The manifests changed on purpose; with CI=true pnpm would freeze the lockfile.
					["install", "--no-frozen-lockfile"],
					dir,
					`${written} Fix the problem above and run \`pnpm install\`.`,
				);
				for (const app of addition.envExample) {
					runProcess(
						"pnpm",
						["env:example"],
						join(dir, app),
						`${written} Run \`pnpm env:example\` in ${app}.`,
					);
				}
				for (const step of steps) {
					runProcess(
						"pnpm",
						[step.script],
						join(dir, step.path),
						`${written} Run \`${describeStep(step)}\`.`,
					);
				}
			}
		}

		const created = addition.create.map((file) => file.path);
		const updated = [...addition.update.map((file) => file.path), "elyvan.json"];
		const pending = install
			? []
			: [
					...addition.envExample.map((app) => `run \`pnpm env:example\` in ${app}`),
					...steps.map((step) => `run \`${describeStep(step)}\``),
				];
		if (json) {
			writeJson(io, {
				added: description,
				dryRun,
				created,
				updated,
				skipped: addition.skipped,
				pending,
				manifest: addition.manifest,
			});
			return;
		}
		io.stdout(
			[
				`${dryRun ? "Would add" : "Added"} ${description}: ${created.length} files created, ${updated.length} updated.`,
				...created.map((path) => `  + ${path}`),
				...updated.map((path) => `  ~ ${path}`),
				...(addition.skipped.length === 0
					? []
					: [
							"",
							"Not edited (they would change; review them by hand):",
							...addition.skipped.map((path) => `  ! ${path}`),
						]),
				...(pending.length === 0
					? []
					: ["", "Next:", "  pnpm install", ...pending.map((step) => `  ${step}`)]),
				"",
			].join("\n"),
		);
	},
};
