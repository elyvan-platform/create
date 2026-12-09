import { zodResolver } from "@hookform/resolvers/zod";
import { type FieldValues, type UseFormProps, type UseFormReturn, useForm } from "react-hook-form";
import type { z } from "zod";

type FormSchema = z.ZodType<FieldValues, FieldValues>;

type Options<Schema extends FormSchema> = Omit<
	UseFormProps<z.input<Schema>, unknown, z.output<Schema>>,
	"resolver"
>;

/**
 * A form validated by `schema`, usually one of the domain package, so the form checks what the API
 * checks. Fields hold the schema's input; `handleSubmit` receives its parsed output.
 */
export function useZodForm<Schema extends FormSchema>(
	schema: Schema,
	options: Options<Schema> = {},
): UseFormReturn<z.input<Schema>, unknown, z.output<Schema>> {
	return useForm<z.input<Schema>, unknown, z.output<Schema>>({
		...options,
		resolver: zodResolver(schema),
	});
}
