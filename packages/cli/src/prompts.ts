import { createInterface, type Interface } from "node:readline/promises";

export type Choice<T extends string> = {
	readonly value: T;
	readonly label: string;
};

export type Prompter = {
	readonly text: (question: string, defaultValue: string) => Promise<string>;
	readonly select: <T extends string>(
		question: string,
		choices: readonly Choice<T>[],
		defaultValue: T,
	) => Promise<T>;
	readonly confirm: (question: string, defaultValue: boolean) => Promise<boolean>;
	readonly close: () => void;
};

/** Line-based prompts on a terminal. Questions go to `output` (stderr), never to stdout. */
export function readlinePrompter(
	input: NodeJS.ReadableStream,
	output: NodeJS.WritableStream,
): Prompter {
	let lines: Interface | undefined;
	const ask = async (question: string): Promise<string> => {
		lines ??= createInterface({ input, output });
		return (await lines.question(question)).trim();
	};
	return {
		text: async (question, defaultValue) => {
			const answer = await ask(`${question} (${defaultValue}): `);
			return answer === "" ? defaultValue : answer;
		},
		select: async (question, choices, defaultValue) => {
			const defaultIndex = Math.max(
				0,
				choices.findIndex((choice) => choice.value === defaultValue),
			);
			output.write(`${question}\n`);
			choices.forEach((choice, index) => {
				output.write(`  ${index + 1}) ${choice.label}\n`);
			});
			for (;;) {
				const answer = await ask(`Choose 1-${choices.length} (${defaultIndex + 1}): `);
				const byNumber = choices[Number(answer) - 1];
				const chosen =
					answer === ""
						? choices[defaultIndex]
						: (byNumber ?? choices.find((choice) => choice.value === answer));
				if (chosen !== undefined) {
					return chosen.value;
				}
				output.write("Please choose one of the listed options.\n");
			}
		},
		confirm: async (question, defaultValue) => {
			for (;;) {
				const answer = (await ask(`${question} (${defaultValue ? "Y/n" : "y/N"}): `)).toLowerCase();
				if (answer === "") {
					return defaultValue;
				}
				if (answer === "y" || answer === "yes") {
					return true;
				}
				if (answer === "n" || answer === "no") {
					return false;
				}
				output.write("Please answer y or n.\n");
			}
		},
		close: () => {
			lines?.close();
		},
	};
}
