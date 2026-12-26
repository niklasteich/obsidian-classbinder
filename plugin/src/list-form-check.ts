/** What the form of a list makes of its fields: the edit to apply, or the sentence that says what is wrong. */
import { messages } from "../../src/core/index.js";
import { COLUMNS_MAX, nextColumnId, parseAmount, type Checklist, type ChecklistColumn, type ChecklistEdit } from "./lists.js";

export interface FormColumn {
  /** Set for a column that exists already, so its ticks stay with it. */
  id?: string;
  name: string;
  /** As typed: euros, empty for none. */
  amount: string;
}

export interface ListFormInput {
  name: string;
  hasRemarks: boolean;
  /** As typed: an ISO day, or empty for none. */
  due: string;
  columns: FormColumn[];
  /** The people ticked in the form, and everybody the form shows. */
  chosen: string[];
  everybody: string[];
}

export function checkListForm(input: ListFormInput, old: Checklist | null): ChecklistEdit | { problem: string } {
  const t = messages.plugin.lists.form;
  const name = input.name.trim();
  if (name === "") return { problem: t.nameEmpty };
  const due = input.due.trim();
  if (due !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { problem: t.dueInvalid };
  if (input.columns.length === 0 || input.columns.some((c) => c.name.trim() === "")) return { problem: t.columnEmpty };
  if (input.columns.length > COLUMNS_MAX) return { problem: t.tooManyColumns(COLUMNS_MAX) };
  const columns: ChecklistColumn[] = [];
  const taken: { id: string }[] = [...(old?.columns ?? []).filter((c) => input.columns.some((f) => f.id === c.id))];
  for (const field of input.columns) {
    const columnName = field.name.trim();
    const cents = field.amount.trim() === "" ? undefined : parseAmount(field.amount);
    if (cents === null) return { problem: t.amountInvalid(columnName) };
    const id = field.id ?? nextColumnId([...taken, ...(old?.columns ?? [])]);
    taken.push({ id });
    columns.push({ id, name: columnName, ...(cents === undefined ? {} : { amountCents: cents }) });
  }
  const shown = new Set(input.everybody);
  const chosen = new Set(input.chosen);
  const kept = (old?.excluded ?? []).filter((id) => !shown.has(id));
  return { name, ...(due === "" ? {} : { due }), hasRemarks: input.hasRemarks, columns, excluded: [...input.everybody.filter((id) => !chosen.has(id)), ...kept] };
}
