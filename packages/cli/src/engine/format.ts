// Serialises values the way Biome formats them in generated projects (tabs, line width 100):
// non-empty objects are always expanded (Biome preserves expanded objects), arrays of primitives
// stay on one line when they fit, everything else is expanded.

const lineWidth = 100;
// Biome measures a tab as `indentWidth` columns, 2 by default.
const tabWidth = 2;

type Style = {
	readonly key: (key: string) => string;
	readonly trailingComma: boolean;
};

/** A TypeScript expression printed as is by `formatTsValue` (e.g. `db.env.DATABASE_URL`). */
export class TsExpression {
	constructor(readonly code: string) {}
}

const jsonStyle: Style = { key: (key) => JSON.stringify(key), trailingComma: false };

const tsStyle: Style = {
	key: (key) => (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)),
	trailingComma: true,
};

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return (
		typeof value === "object" &&
		value !== null &&
		!Array.isArray(value) &&
		!(value instanceof TsExpression)
	);
}

function primitive(value: unknown): string {
	if (value instanceof TsExpression) {
		return value.code;
	}
	if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
		return JSON.stringify(value);
	}
	throw new Error(`Cannot serialise ${String(value)}.`);
}

function items(
	entries: readonly (readonly [string, unknown])[],
	level: number,
	style: Style,
): string[] {
	const indent = "\t".repeat(level + 1);
	return entries.map(([prefix, value], index) => {
		const last = index === entries.length - 1;
		const suffix = last && !style.trailingComma ? "" : ",";
		return `${indent}${prefix}${serialise(value, level + 1, prefix.length, suffix.length, style)}${suffix}`;
	});
}

/**
 * @param column width already used on the line before the value, excluding indentation
 * @param suffix width of what follows the value on its line (a comma, usually)
 */
function serialise(
	value: unknown,
	level: number,
	column: number,
	suffix: number,
	style: Style,
): string {
	const closing = "\t".repeat(level);
	if (Array.isArray(value)) {
		if (value.length === 0) {
			return "[]";
		}
		if (value.every((item) => !Array.isArray(item) && !isRecord(item))) {
			const inline = `[${value.map(primitive).join(", ")}]`;
			if (level * tabWidth + column + inline.length + suffix <= lineWidth) {
				return inline;
			}
		}
		const lines = items(
			value.map((item): [string, unknown] => ["", item]),
			level,
			style,
		);
		return `[\n${lines.join("\n")}\n${closing}]`;
	}
	if (isRecord(value)) {
		const entries = Object.entries(value).filter(([, item]) => item !== undefined);
		if (entries.length === 0) {
			return "{}";
		}
		const lines = items(
			entries.map(([key, item]): [string, unknown] => [`${style.key(key)}: `, item]),
			level,
			style,
		);
		return `{\n${lines.join("\n")}\n${closing}}`;
	}
	return primitive(value);
}

/** JSON document text, with a final newline. */
export function formatJson(value: unknown): string {
	return `${serialise(value, 0, 0, 0, jsonStyle)}\n`;
}

/** A TypeScript expression for `value`, starting at `level` tabs of indentation. */
export function formatTsValue(value: unknown, level: number, column: number): string {
	return serialise(value, level, column, 1, tsStyle);
}
