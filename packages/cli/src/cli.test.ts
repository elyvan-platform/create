import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "./cli.js";
import type { Io } from "./io.js";
import { cliVersion } from "./version.js";

function capture(cwd = process.cwd()): { io: Io; out: () => string; err: () => string } {
	let out = "";
	let err = "";
	return {
		io: {
			stdout: (text) => {
				out += text;
			},
			stderr: (text) => {
				err += text;
			},
			cwd,
		},
		out: () => out,
		err: () => err,
	};
}

describe("elyvan", () => {
	it("prints help and exits 0 with --help", async () => {
		const { io, out } = capture();
		expect(await run(["--help"], io)).toBe(0);
		expect(out()).toContain("Usage: elyvan <command>");
		expect(out()).toContain("info");
		expect(out()).toContain("list");
	});

	it("prints help and exits 1 without a command", async () => {
		const { io, out } = capture();
		expect(await run([], io)).toBe(1);
		expect(out()).toContain("Usage: elyvan <command>");
	});

	it("prints the version", async () => {
		const { io, out } = capture();
		expect(await run(["--version"], io)).toBe(0);
		expect(out()).toBe(`${cliVersion()}\n`);
	});

	it("fails with a hint on an unknown command", async () => {
		const { io, err } = capture();
		expect(await run(["nope"], io)).toBe(1);
		expect(err()).toContain("error: Unknown command: nope");
		expect(err()).toContain("hint:");
	});

	it("fails on an unknown option, as JSON on stdout with --json", async () => {
		const { io, out } = capture();
		expect(await run(["info", "--json", "--nope"], io)).toBe(1);
		expect(JSON.parse(out())).toMatchObject({
			error: { message: expect.stringContaining("--nope") },
		});
	});

	it("shows command help", async () => {
		const { io, out } = capture();
		expect(await run(["create", "--help"], io)).toBe(0);
		expect(out()).toContain("Usage: elyvan create");
	});

	it("does not pretend to create a project yet", async () => {
		const { io, err } = capture();
		expect(await run(["create", "acme"], io)).toBe(1);
		expect(err()).toContain("not available");
	});
});

describe("elyvan info", () => {
	it("reports runtime information as JSON", async () => {
		const { io, out } = capture(mkdtempSync(join(tmpdir(), "elyvan-info-")));
		expect(await run(["info", "--json"], io)).toBe(0);
		const info: unknown = JSON.parse(out());
		expect(info).toMatchObject({
			cli: cliVersion(),
			node: process.versions.node,
			platform: process.platform,
			manifest: null,
		});
	});

	it("detects elyvan.json in the current directory", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "elyvan-info-"));
		writeFileSync(join(cwd, "elyvan.json"), "{}\n");
		const { io, out } = capture(cwd);
		expect(await run(["info", "--json"], io)).toBe(0);
		expect(JSON.parse(out())).toMatchObject({ manifest: join(cwd, "elyvan.json") });
	});

	it("prints a human summary", async () => {
		const { io, out } = capture(mkdtempSync(join(tmpdir(), "elyvan-info-")));
		expect(await run(["info"], io)).toBe(0);
		expect(out()).toContain(`elyvan   ${cliVersion()}`);
		expect(out()).toContain("no elyvan.json");
	});
});

describe("elyvan list", () => {
	it("lists templates and blocks as JSON", async () => {
		const { io, out } = capture();
		expect(await run(["list", "--json"], io)).toBe(0);
		expect(JSON.parse(out())).toEqual({ templates: [], blocks: [] });
	});

	it("filters by section", async () => {
		const { io, out } = capture();
		expect(await run(["list", "blocks", "--json"], io)).toBe(0);
		expect(JSON.parse(out())).toEqual({ blocks: [] });
	});

	it("says explicitly when nothing is available", async () => {
		const { io, out } = capture();
		expect(await run(["list"], io)).toBe(0);
		expect(out()).toContain("(none available in this version)");
	});

	it("rejects an unknown section", async () => {
		const { io, err } = capture();
		expect(await run(["list", "apps"], io)).toBe(1);
		expect(err()).toContain("Unexpected argument: apps");
	});
});
