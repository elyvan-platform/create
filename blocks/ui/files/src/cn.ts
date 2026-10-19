/** Joins class names, skipping empty values. */
export function cn(...classes: readonly (string | false | null | undefined)[]): string {
	return classes.filter(Boolean).join(" ");
}
