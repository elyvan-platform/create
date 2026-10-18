import { z } from "zod";

/** Declarative description of one environment variable; `envVar` turns it into a Zod schema. */
export type EnvVarDeclaration = {
	readonly kind: "string" | "url" | "port" | "int" | "boolean" | "enum";
	readonly description: string;
	/** Allowed values, for `kind: "enum"`. */
	readonly values?: readonly [string, ...string[]];
	/** Value used when the variable is unset, written as it would appear in `.env`. */
	readonly default?: string;
	/** Value shown in `.env.example` when there is no default. */
	readonly example?: string;
	/** Without a default: whether the app refuses to start while the variable is unset. */
	readonly required?: boolean;
};

type Output<D extends EnvVarDeclaration> = D["kind"] extends "port" | "int"
	? number
	: D["kind"] extends "boolean"
		? boolean
		: D extends { readonly kind: "enum"; readonly values: readonly (infer V)[] }
			? V
			: string;

type AlwaysSet<D extends EnvVarDeclaration> = D extends { readonly default: string }
	? true
	: D extends { readonly required: true }
		? true
		: false;

export type EnvVarSchema<D extends EnvVarDeclaration> = z.ZodType<
	AlwaysSet<D> extends true ? Output<D> : Output<D> | undefined
>;

function baseSchema(declaration: EnvVarDeclaration): z.ZodType {
	switch (declaration.kind) {
		case "string":
			return z.string().min(1);
		case "url":
			return z.url();
		case "port":
			return z.coerce.number().int().min(1).max(65535);
		case "int":
			return z.coerce.number().int();
		case "boolean":
			return z.stringbool();
		case "enum":
			if (declaration.values === undefined) {
				throw new Error('Environment variables of kind "enum" need "values".');
			}
			return z.enum(declaration.values);
	}
}

/**
 * Builds the Zod schema of one variable. The description and example are kept as metadata, so
 * `scripts/env-example.ts` can generate `.env.example` from the schema alone.
 */
export function envVar<const D extends EnvVarDeclaration>(declaration: D): EnvVarSchema<D>;
export function envVar(declaration: EnvVarDeclaration): z.ZodType {
	const base = baseSchema(declaration);
	const schema =
		declaration.default !== undefined
			? base.default(base.parse(declaration.default))
			: declaration.required === true
				? base
				: base.optional();
	return schema.meta({
		description: declaration.description,
		...(declaration.example === undefined ? {} : { examples: [declaration.example] }),
	});
}
