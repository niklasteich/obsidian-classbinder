/** A list as CSV for a spreadsheet: semicolons, UTF-8 with a byte order mark (Excel), fields that look like formulas defused. */
import { messages } from "../../src/core/index.js";
import { hasRemarks, type Checklist } from "./lists.js";
import type { PrintPerson } from "./lists-html.js";

export interface CsvInput {
  list: Checklist;
  people: readonly PrintPerson[];
  /** Without names only the codes are written. */
  showNames: boolean;
  language: "de" | "en" | string;
}

/** A field that starts with = + - @ (or a tab or a return) would be run as a formula; a leading apostrophe makes it text. */
const FORMULA = /^[=+\-@\t\r]/;

function field(value: string): string {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function listCsv(input: CsvInput): string {
  const t = messages.plugin.lists.csv;
  const { list } = input;
  const remarks = hasRemarks(list);
  const priced = list.columns.filter((c) => c.amountCents !== undefined);
  const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", input.language === "de" ? "," : ".");
  const head = [...(input.showNames ? [t.name] : []), t.code, ...list.columns.map((c) => c.name), ...priced.map((c) => t.amount(c.name)), ...(remarks ? [t.remark] : [])];
  const rows = input.people.map((p) => {
    const ticked = (id: string) => list.done[p.studentId]?.includes(id) ?? false;
    return [
      ...(input.showNames ? [p.label] : []),
      p.studentId,
      ...list.columns.map((c) => (ticked(c.id) ? t.yes : t.no)),
      ...priced.map((c) => (ticked(c.id) ? euros(c.amountCents!) : "")),
      ...(remarks ? [list.remarks[p.studentId] ?? ""] : []),
    ];
  });
  return `\uFEFF${[head, ...rows].map((r) => r.map(field).join(";")).join("\r\n")}\r\n`;
}
