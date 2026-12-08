import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assetsRoot } from "../assets.js";
import { CliError } from "../errors.js";
import { specFromManifest } from "./add.js";
import { writeFiles } from "./apply.js";
import { EngineError } from "./errors.js";
import { loadKit } from "./kit.js";
import { type PlanContext, type ProjectSpec, planProject } from "./plan.js";
import { afterInstallSteps } from "./project.js";
import { agents } from "./schema.js";
import { loadUnits, loadVersionMatrix } from "./units.js";

function contextFor(root: string): PlanContext {
	const units = loadUnits(root);
	return {
		units,
		versions: loadVersionMatrix(root),
		kit: loadKit(root, units),
		cliVersion: "0.0.0-test",
	};
}

const context = contextFor(assetsRoot());
const biome = join(assetsRoot(), "node_modules", ".bin", "biome");

const variants: Record<string, ProjectSpec> = {
	"fastify-single": {
		name: "acme",
		shape: "single",
		scope: null,
		apps: [{ name: "acme", template: "fastify" }],
		blocks: ["vitest", "database", "ci", "sentry"],
		ai: { level: "standard", agents: [...agents], extraSkills: [] },
	},
	"fastify-auth": {
		name: "acme",
		shape: "single",
		scope: null,
		apps: [{ name: "acme", template: "fastify" }],
		blocks: ["security", "permissions", "ci", "mcp", "audit"],
	},
	"nextjs-single-minimal": {
		name: "acme",
		shape: "single",
		scope: null,
		apps: [{ name: "acme", template: "nextjs" }],
		blocks: [],
	},
	"astro-single": {
		name: "acme",
		shape: "single",
		scope: null,
		apps: [{ name: "acme", template: "astro" }],
		blocks: ["vitest"],
	},
	"expo-single": {
		name: "acme",
		shape: "single",
		scope: null,
		apps: [{ name: "acme", template: "expo" }],
		blocks: [],
	},
	monorepo: {
		name: "acme",
		shape: "monorepo",
		scope: "@acme",
		apps: [
			{ name: "api", template: "fastify" },
			{ name: "web", template: "nextjs" },
			{ name: "site", template: "astro" },
			{ name: "mobile", template: "expo" },
		],
		blocks: ["vitest", "domain", "api-client", "ui", "mobile-ui", "docker", "database", "railway"],
		ai: { level: "full", agents: [...agents], extraSkills: [] },
	},
	cloudflare: {
		name: "acme",
		shape: "monorepo",
		scope: "@acme",
		apps: [
			{ name: "api", template: "fastify" },
			{ name: "web", template: "nextjs" },
			{ name: "site", template: "astro" },
		],
		blocks: ["cloudflare", "ci"],
	},
	"client-data": {
		name: "acme",
		shape: "monorepo",
		scope: "@acme",
		apps: [
			{ name: "api", template: "fastify" },
			{ name: "web", template: "nextjs" },
			{ name: "mobile", template: "expo" },
		],
		blocks: ["vitest", "query", "forms"],
	},
	worker: {
		name: "acme",
		shape: "monorepo",
		scope: "@acme",
		apps: [
			{ name: "api", template: "fastify" },
			{ name: "worker", template: "worker" },
		],
		blocks: ["jobs", "vitest", "docker"],
		packages: ["shared"],
		ai: { level: "standard", agents: [...agents], extraSkills: [] },
	},
	"auth-clients": {
		name: "acme",
		shape: "monorepo",
		scope: "@acme",
		apps: [
			{ name: "api", template: "fastify" },
			{ name: "web", template: "nextjs" },
			{ name: "mobile", template: "expo" },
		],
		blocks: ["auth", "email", "web-auth", "mobile-auth"],
	},
};

const keyFiles =
	/(^|\/)(package\.json|pnpm-workspace\.yaml|elyvan\.json|\.env\.example|tsconfig\.json|AGENTS\.md|CLAUDE\.md|ci\.yml|docker-compose(\.prod)?\.yml|Dockerfile|services\.ts|instrument\.ts|providers\.tsx|spec\.md|app-(api|worker)\.instructions\.md)$|\/env\/(index|fastify|public)\.ts$/;

describe.each(Object.entries(variants))("plan %s", (_id, spec) => {
	const plan = planProject(spec, context);

	it("matches the file list snapshot", () => {
		expect(plan.files.map((file) => file.path)).toMatchSnapshot();
	});

	it("matches the key file snapshots", () => {
		const files = plan.files.filter((file) => keyFiles.test(file.path));
		const contents = files.map((file) => [
			file.path,
			"target" in file ? `-> ${file.target}` : file.content,
		]);
		expect(Object.fromEntries(contents)).toMatchSnapshot();
	});

	it("never references private packages", () => {
		const leaks = plan.files.filter((file) => "content" in file && /@elyvan/.test(file.content));
		expect(leaks.map((file) => file.path)).toEqual([]);
	});

	it("is formatted exactly as Biome formats it", () => {
		const dir = mkdtempSync(join(tmpdir(), "elyvan-plan-"));
		writeFiles(dir, plan.files);
		const result = spawnSync(biome, ["check", "--vcs-enabled=false", "."], {
			cwd: dir,
			encoding: "utf8",
		});
		expect(result.stdout + result.stderr).toContain("No fixes applied");
		expect(result.status).toBe(0);
	});
});

describe("block selection", () => {
	it("applies a requested app block only to the apps that support it", () => {
		const plan = planProject(variants.monorepo as ProjectSpec, context);
		expect(plan.manifest.blocks).toContainEqual({ id: "vitest", target: "app", app: "api" });
		expect(plan.manifest.blocks).not.toContainEqual({ id: "vitest", target: "app", app: "mobile" });
		expect(plan.manifest.packages.map((entry) => entry.name)).toEqual([
			"api-client",
			"config",
			"domain",
			"mobile-ui",
			"ui",
		]);
	});

	it("adds the blocks an auth layer requires", () => {
		const plan = planProject(variants["fastify-auth"] as ProjectSpec, context);
		expect(plan.manifest.blocks.map((block) => block.id)).toEqual(
			expect.arrayContaining(["database", "auth", "security", "tenancy", "permissions"]),
		);
	});

	it("adds a block's with/<block> files only together with that block", () => {
		const spec = variants["fastify-auth"] as ProjectSpec;
		const paths = (blocks: readonly string[]) =>
			planProject({ ...spec, blocks }, context).files.map((file) => file.path);
		expect(paths(["email"])).not.toContain("src/auth/features/email.ts");
		expect(paths(["email", "auth"])).toContain("src/auth/features/email.ts");
		expect(paths(["email", "auth"])).not.toContain("src/auth/invitation-email.integration.ts");
		expect(paths(["email", "tenancy"])).toContain("src/auth/invitation-email.integration.ts");
	});

	it.each([
		[
			{ apps: [{ name: "acme", template: "nextjs" }], blocks: ["security"] },
			"Block security does not support nextjs.",
		],
		[{ apps: [{ name: "acme", template: "expo" }] }, "Block vitest does not support expo."],
		[{ blocks: ["nope"] }, "Unknown block: nope."],
		[{ blocks: ["config"] }, "does not support single projects"],
		[{ apps: [{ name: "acme", template: "vite" }] }, "Unknown template: vite."],
		[{ scope: "@acme" }, "only allowed there"],
	])("rejects %j", (change, message) => {
		const spec = { ...(variants["fastify-single"] as ProjectSpec), ...change };
		expect(() => planProject(spec, context)).toThrow(CliError);
		expect(() => planProject(spec, context)).toThrow(message);
	});
});

describe("after-install steps", () => {
	const spec = variants["fastify-auth"] as ProjectSpec;
	const planWith = (blocks: readonly string[]) =>
		planProject({ ...spec, blocks }, context).manifest;

	it("runs each script once per app", () => {
		expect(afterInstallSteps(planWith(spec.blocks), context.units)).toEqual([
			{ app: "acme", path: ".", script: "db:generate" },
		]);
	});

	it("runs only the scripts of the blocks an addition brings", () => {
		const before = planWith(["auth"]);
		expect(afterInstallSteps(planWith(["auth", "security"]), context.units, before)).toEqual([
			{ app: "acme", path: ".", script: "db:generate" },
		]);
		const tenancy = planWith(["tenancy"]);
		expect(afterInstallSteps(planWith(["permissions"]), context.units, tenancy)).toEqual([]);
	});

	it("names the app folder in a monorepo", () => {
		const manifest = planProject(
			{
				...(variants.monorepo as ProjectSpec),
				apps: [{ name: "api", template: "fastify", blocks: ["auth"] }],
				blocks: [],
			},
			context,
		).manifest;
		expect(afterInstallSteps(manifest, context.units)).toEqual([
			{ app: "api", path: "apps/api", script: "db:generate" },
		]);
	});
});

describe("development doc", () => {
	const doc = (spec: ProjectSpec) =>
		planProject(spec, context).files.find((file) => file.path === "docs/development.md");

	it("lists the services, the first run and the block scripts", () => {
		const content = doc({
			...(variants["fastify-single"] as ProjectSpec),
			blocks: ["database", "storage"],
		});
		expect(content && "content" in content ? content.content : "").toContain(
			"docker compose up -d --wait\npnpm db:migrate\npnpm storage:setup\npnpm dev",
		);
	});

	it("runs the setup of each app from the root in a monorepo", () => {
		const content = doc({
			...(variants.monorepo as ProjectSpec),
			apps: [{ name: "api", template: "fastify", blocks: ["database"] }],
			blocks: [],
		});
		const text = content && "content" in content ? content.content : "";
		expect(text).toContain("cp apps/api/.env.example apps/api/.env");
		expect(text).toContain("pnpm -C apps/api db:migrate");
		expect(text).toContain("### api (`apps/api`)");
	});
});

describe("production compose", () => {
	const fileOf = (spec: ProjectSpec, path: string) => {
		const file = planProject(spec, context).files.find((entry) => entry.path === path);
		return file && "content" in file ? file.content : undefined;
	};

	it("is generated only for apps with a Dockerfile", () => {
		const spec = variants["fastify-single"] as ProjectSpec;
		expect(fileOf(spec, "docker-compose.prod.yml")).toBeUndefined();
		const compose = fileOf({ ...spec, blocks: ["docker"] }, "docker-compose.prod.yml") ?? "";
		expect(compose).toContain("name: acme-prod");
		expect(compose).not.toContain("postgres:");
	});

	it("runs the migrations before each app that uses the database", () => {
		const spec = variants.monorepo as ProjectSpec;
		const compose = fileOf(spec, "docker-compose.prod.yml") ?? "";
		expect(compose).toContain("  api-migrate:");
		expect(compose).toContain(
			"      api-migrate:\n        condition: service_completed_successfully",
		);
		expect(compose).not.toContain("web-migrate:");
		expect(compose).toContain("@postgres:5432/api");
		// biome-ignore lint/suspicious/noTemplateCurlyInString: Compose interpolation, not a template.
		expect(compose).toContain('      - "${WEB_PORT:-3001}:3000"');
		const doc = fileOf(spec, "docs/development.md") ?? "";
		expect(doc).toContain("## Self-hosting");
		expect(doc).toContain("cp apps/api/.env.example apps/api/.env.production");
		expect(doc).toContain("POSTGRES_PASSWORD");
	});
});

describe("production compose names", () => {
	it("gives each app its own database and refuses names of generated services", () => {
		const spec: ProjectSpec = {
			name: "acme",
			shape: "monorepo",
			scope: "@acme",
			apps: [
				{ name: "api", template: "fastify" },
				{ name: "admin", template: "fastify" },
			],
			blocks: ["docker", "database"],
		};
		const file = planProject(spec, context).files.find(
			(entry) => entry.path === "docker-compose.prod.yml",
		);
		const compose = file && "content" in file ? file.content : "";
		expect(compose).toContain("@postgres:5432/api");
		expect(compose).toContain("@postgres:5432/admin");
		expect(compose).toContain("for db in api admin;");
		expect(() =>
			planProject({ ...spec, apps: [{ name: "postgres", template: "fastify" }] }, context),
		).toThrow("App postgres has the name of a service docker-compose.prod.yml generates");
	});
});

describe("engine guards", () => {
	function fixture(edit: (root: string) => void): PlanContext {
		const root = mkdtempSync(join(tmpdir(), "elyvan-assets-"));
		for (const dir of ["templates", "blocks", "versions", "ai-kit"]) {
			cpSync(join(assetsRoot(), dir), join(root, dir), { recursive: true });
		}
		edit(root);
		return contextFor(root);
	}

	function editJson(file: string, change: (value: Record<string, unknown>) => void): void {
		const value: Record<string, unknown> = JSON.parse(readFileSync(file, "utf8"));
		change(value);
		writeFileSync(file, JSON.stringify(value));
	}

	const spec = variants["fastify-single"] as ProjectSpec;

	it("rejects an unknown placeholder", () => {
		const guarded = fixture((root) => {
			writeFileSync(join(root, "templates/base/files/NOTES.md.tmpl"), "{{unknown}}\n");
		});
		expect(() => planProject(spec, guarded)).toThrow("Unknown placeholder {{unknown}}");
	});

	it("rejects a block redefining a script", () => {
		const guarded = fixture((root) => {
			editJson(join(root, "blocks/vitest/block.json"), (block) => {
				block.scripts = { build: "vitest build" };
				block.scriptDescriptions = { build: "Build with Vitest" };
			});
		});
		expect(() => planProject(spec, guarded)).toThrow('redefines the "build" script');
	});

	it("lets several blocks ship the same file when it is identical", () => {
		const plan = planProject({ ...spec, blocks: ["openrouter", "telegram", "github"] }, context);
		const helpers = plan.files.filter((file) => file.path === "src/testing/fake-server.ts");
		expect(helpers).toHaveLength(1);
	});

	it("rejects two units writing the same file", () => {
		const guarded = fixture((root) => {
			mkdirSync(join(root, "blocks/vitest/files"));
			writeFileSync(join(root, "blocks/vitest/files/README.md"), "# duplicate\n");
			writeFileSync(join(root, "templates/apps/fastify/files/README.md"), "# readme\n");
		});
		expect(() => planProject(spec, guarded)).toThrow(EngineError);
	});

	it("rejects a dependency missing from the version matrix", () => {
		const guarded = fixture((root) => {
			editJson(join(root, "blocks/vitest/block.json"), (block) => {
				block.devDependencies = ["vitest", "left-pad"];
			});
		});
		expect(() => planProject(spec, guarded)).toThrow(
			"left-pad (used in package.json) has no version",
		);
	});

	it("rejects an after-install script no required block defines", () => {
		expect(() =>
			fixture((root) => {
				editJson(join(root, "blocks/vitest/block.json"), (block) => {
					block.afterInstall = ["db:generate"];
				});
			}),
		).toThrow('vitest: afterInstall "db:generate" is not a script');
	});

	it("requires the public prefix on the variables of an Expo app", () => {
		const guarded = fixture((root) => {
			editJson(join(root, "blocks/mobile-auth/block.json"), (block) => {
				block.env = [{ name: "API_URL", kind: "url", description: "API.", default: "http://x" }];
			});
		});
		const expo = variants["expo-single"] as ProjectSpec;
		expect(() => planProject({ ...expo, blocks: ["mobile-auth"] }, guarded)).toThrow(
			"mobile-auth: API_URL must start with EXPO_PUBLIC_ in acme (expo).",
		);
	});

	it("rejects a setup script no required block defines", () => {
		expect(() =>
			fixture((root) => {
				editJson(join(root, "blocks/vitest/block.json"), (block) => {
					block.setup = ["db:migrate"];
				});
			}),
		).toThrow('vitest: setup "db:migrate" is not a script');
	});

	it("rejects a block script without a description", () => {
		expect(() =>
			fixture((root) => {
				editJson(join(root, "blocks/vitest/block.json"), (block) => {
					block.scriptDescriptions = {};
				});
			}),
		).toThrow('script "test" needs a scriptDescriptions entry');
	});

	it("rejects a with/ folder that names no block", () => {
		expect(() =>
			fixture((root) => {
				mkdirSync(join(root, "blocks/vitest/with/nope"), { recursive: true });
			}),
		).toThrow("vitest: with/nope does not name another block");
	});

	it("rejects unknown manifest fields", () => {
		expect(() =>
			fixture((root) => {
				editJson(join(root, "blocks/vitest/block.json"), (block) => {
					block.extra = true;
				});
			}),
		).toThrow(/Invalid .*block\.json/);
	});

	it("rejects version ranges in the matrix", () => {
		expect(() =>
			fixture((root) => {
				editJson(join(root, "versions/matrix.json"), (matrix) => {
					matrix.packages = { ...(matrix.packages as object), zod: "^4.0.0" };
				});
			}),
		).toThrow("must be an exact stable version");
	});
});

describe("providers index and required packages", () => {
	function fixture(edit: (root: string) => void): PlanContext {
		const root = mkdtempSync(join(tmpdir(), "elyvan-assets-"));
		for (const dir of ["templates", "blocks", "versions", "ai-kit"]) {
			cpSync(join(assetsRoot(), dir), join(root, dir), { recursive: true });
		}
		edit(root);
		return contextFor(root);
	}

	const web: ProjectSpec = {
		name: "acme",
		shape: "monorepo",
		scope: "@acme",
		apps: [
			{ name: "api", template: "fastify" },
			{ name: "web", template: "nextjs" },
		],
		blocks: [],
	};

	const provider = (root: string, name: string) => {
		const dir = join(root, "templates/apps/nextjs/files/src/providers");
		mkdirSync(dir, { recursive: true });
		writeFileSync(
			join(dir, `${name}.tsx`),
			`import type { ReactNode } from "react";

export function Provider({ children }: { readonly children: ReactNode }): ReactNode {
	return children;
}
`,
		);
	};

	function requireDomain(root: string, shapes: readonly string[]): void {
		const file = join(root, "blocks/tailwind/block.json");
		const block = JSON.parse(readFileSync(file, "utf8"));
		block.requires = [...(block.requires ?? []), "domain"];
		block.supports.shapes = shapes;
		writeFileSync(file, JSON.stringify(block));
	}

	it("nests the providers in file order, formatted as Biome formats them", () => {
		const nested = fixture((root) => {
			for (const name of ["zeta", "alpha-one", "middle"]) {
				provider(root, name);
			}
		});
		const plan = planProject(web, nested);
		const index = plan.files.find((file) => file.path === "apps/web/src/providers.tsx");
		expect(index !== undefined && "content" in index ? index.content : "").toContain(
			`		<AlphaOneProvider>
			<MiddleProvider>
				<ZetaProvider>{children}</ZetaProvider>
			</MiddleProvider>
		</AlphaOneProvider>`,
		);
		const dir = mkdtempSync(join(tmpdir(), "elyvan-plan-"));
		writeFiles(dir, plan.files);
		const result = spawnSync(biome, ["check", "--vcs-enabled=false", "."], {
			cwd: dir,
			encoding: "utf8",
		});
		expect(result.stdout + result.stderr).toContain("No fixes applied");
	});

	it("rejects a provider module that is not kebab-case", () => {
		const guarded = fixture((root) => provider(root, "Theme"));
		expect(() => planProject(web, guarded)).toThrow("must have a kebab-case name");
	});

	it("makes only the block's apps depend on the package it requires", () => {
		const wired = fixture((root) => requireDomain(root, ["monorepo"]));
		const plan = planProject({ ...web, blocks: ["tailwind"] }, wired);
		const dependencies = (app: string) => {
			const file = plan.files.find((entry) => entry.path === `apps/${app}/package.json`);
			return file !== undefined && "content" in file ? JSON.parse(file.content).dependencies : {};
		};
		expect(dependencies("web")["@acme/domain"]).toBe("workspace:*");
		expect(dependencies("api")["@acme/domain"]).toBeUndefined();
	});

	it("rejects a single-app block that requires a package", () => {
		expect(() => fixture((root) => requireDomain(root, ["single", "monorepo"]))).toThrow(
			"tailwind requires the domain package, so it supports monorepos only.",
		);
	});
});

describe("worker template", () => {
	const spec = variants.worker as ProjectSpec;
	const plan = planProject(spec, context);
	const content = (path: string) => {
		const file = plan.files.find((entry) => entry.path === path);
		return file !== undefined && "content" in file ? file.content : undefined;
	};

	it("reuses the Fastify files, scripts and block variants", () => {
		expect(content("apps/worker/src/app.ts")).toBe(content("apps/api/src/app.ts"));
		expect(content("apps/worker/src/plugins/jobs.ts")).toBeDefined();
		const scripts = (app: string) =>
			JSON.parse(content(`apps/${app}/package.json`) ?? "{}").scripts;
		expect(scripts("worker")).toEqual(scripts("api"));
	});

	it("replans a generic package from the manifest", () => {
		const again = planProject(specFromManifest(plan.manifest), context);
		expect(again.manifest.packages).toEqual(plan.manifest.packages);
		expect(again.files.map((file) => file.path)).toEqual(plan.files.map((file) => file.path));
	});

	it.each([
		["an unknown template", { extends: "nope" }, "must name an app template"],
		["a template that extends another", { extends: "worker" }, "must name an app template"],
		["inherited fields", { scripts: { dev: "node ." } }, '"scripts" is inherited'],
	])("rejects a template extending with %s", (_case, change, message) => {
		const root = mkdtempSync(join(tmpdir(), "elyvan-assets-"));
		for (const dir of ["templates", "blocks", "versions", "ai-kit"]) {
			cpSync(join(assetsRoot(), dir), join(root, dir), { recursive: true });
		}
		const manifest = JSON.parse(
			readFileSync(join(root, "templates/apps/worker/template.json"), "utf8"),
		);
		mkdirSync(join(root, "templates/apps/other"));
		writeFileSync(
			join(root, "templates/apps/other/template.json"),
			JSON.stringify({ ...manifest, id: "other", ...change }),
		);
		expect(() => contextFor(root)).toThrow(message);
	});

	it.each(["auth", "mcp", "rate-limit", "telegram", "github"])("refuses %s", (block) => {
		const refused = { ...spec, apps: [{ name: "worker", template: "worker" }], blocks: [block] };
		expect(() => planProject(refused, context)).toThrow("does not support worker");
	});
});

describe("cloudflare block", () => {
	const content = (spec: ProjectSpec, path: string): string => {
		const file = planProject(spec, context).files.find((entry) => entry.path === path);
		if (file === undefined || !("content" in file)) {
			throw new Error(`${path} is not planned`);
		}
		return file.content;
	};
	const spec = variants.cloudflare as ProjectSpec;

	it("adds each template's own tooling, and leaves unsupported apps alone", () => {
		const web = JSON.parse(content(spec, "apps/web/package.json"));
		const site = JSON.parse(content(spec, "apps/site/package.json"));
		expect(web.devDependencies).toHaveProperty("@opennextjs/cloudflare");
		expect(web.devDependencies).not.toHaveProperty("@astrojs/cloudflare");
		expect(web.scripts["cloudflare:build"]).toBe("opennextjs-cloudflare build");
		expect(site.devDependencies).toHaveProperty("@astrojs/cloudflare");
		expect(site.scripts["cloudflare:preview"]).toBe("wrangler dev");
		expect(content(spec, "apps/api/package.json")).not.toContain("cloudflare");
	});

	it("names each Worker after the project, and the app in a monorepo", () => {
		expect(content(spec, "apps/web/wrangler.jsonc")).toContain('"name": "acme-web"');
		const single: ProjectSpec = {
			name: "acme",
			shape: "single",
			scope: null,
			apps: [{ name: "acme", template: "astro" }],
			blocks: ["cloudflare"],
		};
		expect(content(single, "wrangler.jsonc")).toContain('"name": "acme"');
	});

	it("refuses an app that also has a conflicting block", () => {
		const conflicting: ProjectSpec = {
			...spec,
			blocks: ["auth", "email", "web-auth", "cloudflare"],
		};
		expect(() => planProject(conflicting, context)).toThrow(CliError);
		expect(() => planProject(conflicting, context)).toThrow(/cannot be used with web-auth/);
	});
});
