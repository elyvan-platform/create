import { describe, expect, it } from "vitest";
import { formatJson, formatTsValue } from "./format.js";

describe("formatJson", () => {
	it("expands objects and keeps short primitive arrays inline", () => {
		expect(formatJson({ a: { b: ["x", "y"] }, c: {}, d: [] })).toBe(
			'{\n\t"a": {\n\t\t"b": ["x", "y"]\n\t},\n\t"c": {},\n\t"d": []\n}\n',
		);
	});

	it("expands arrays that do not fit in 100 columns", () => {
		const long = Array.from({ length: 12 }, (_, index) => `item-${index}`);
		expect(formatJson({ list: long })).toBe(
			`{\n\t"list": [\n${long.map((item) => `\t\t"${item}"`).join(",\n")}\n\t]\n}\n`,
		);
	});

	it("expands arrays of objects", () => {
		expect(formatJson({ plugins: [{ name: "next" }] })).toBe(
			'{\n\t"plugins": [\n\t\t{\n\t\t\t"name": "next"\n\t\t}\n\t]\n}\n',
		);
	});

	it("drops undefined fields", () => {
		expect(formatJson({ a: 1, b: undefined })).toBe('{\n\t"a": 1\n}\n');
	});
});

describe("formatTsValue", () => {
	it("uses bare keys and trailing commas", () => {
		expect(formatTsValue({ kind: "port", "not-bare": true }, 1, 0)).toBe(
			'{\n\t\tkind: "port",\n\t\t"not-bare": true,\n\t}',
		);
	});
});
