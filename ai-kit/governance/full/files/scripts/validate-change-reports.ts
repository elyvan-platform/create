import { existsSync, readdirSync, readFileSync } from "node:fs";

// Validates docs/changes (see docs/changes/README.md): folder names, prompt.md and report.md,
// required report sections, the validation level, and a journal entry for every report.

const root = new URL("../", import.meta.url);
const changes = new URL("docs/changes/", root);
const folderName = /^(\d{4})-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)+$/;
const sections = ["## Summary", "## Changes", "## Validation", "## Risks and follow-ups"];
const level = /^Validation level reached: V[0-5]\b/m;

const journalFile = new URL("journal.md", root);
const journal = existsSync(journalFile) ? readFileSync(journalFile, "utf8") : "";
const findings: string[] = [];
let checked = 0;

function directories(url: URL): string[] {
	if (!existsSync(url)) {
		return [];
	}
	return readdirSync(url, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();
}

for (const year of directories(changes)) {
	for (const name of directories(new URL(`${year}/`, changes))) {
		const path = `docs/changes/${year}/${name}`;
		checked += 1;
		const match = folderName.exec(name);
		if (match === null) {
			findings.push(`${path}: name must be <YYYY-MM-DD>-<area>-<slug>`);
		} else if (match[1] !== year) {
			findings.push(`${path}: date does not match the year folder ${year}`);
		}
		const folder = new URL(`${year}/${name}/`, changes);
		if (!existsSync(new URL("prompt.md", folder))) {
			findings.push(`${path}: missing prompt.md`);
		}
		const reportFile = new URL("report.md", folder);
		if (!existsSync(reportFile)) {
			findings.push(`${path}: missing report.md`);
			continue;
		}
		const report = readFileSync(reportFile, "utf8");
		for (const section of sections) {
			if (!report.split("\n").includes(section)) {
				findings.push(`${path}/report.md: missing section "${section}"`);
			}
		}
		if (!level.test(report)) {
			findings.push(`${path}/report.md: missing "Validation level reached: V0–V5"`);
		}
		if (!journal.includes(`${path}/report.md`)) {
			findings.push(`${path}: not linked from journal.md`);
		}
	}
}

if (findings.length > 0) {
	console.error(findings.map((finding) => `✗ ${finding}`).join("\n"));
	process.exitCode = 1;
} else {
	console.log(`Change reports OK (${checked} checked).`);
}
