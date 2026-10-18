/**
 * A defect in the CLI's own templates, blocks or version matrix: the user cannot fix it, so it is
 * reported as a bug rather than as a `CliError`.
 */
export class EngineError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "EngineError";
	}
}
