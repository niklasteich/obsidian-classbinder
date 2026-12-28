import type { FormField } from "../../plugin/src/form-modal.js";

/** The options of a select or checklist, for the given values of the other fields. */
export const choices = (field: FormField, value: (key: string) => string = () => ""): readonly (readonly [string, string])[] => (typeof field.options === "function" ? field.options(value) : (field.options ?? []));
