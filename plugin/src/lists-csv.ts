/** A list as CSV for a spreadsheet: semicolons, UTF-8 with a byte order mark (Excel), fields that look like formulas defused. */
import { messages } from "../../src/core/index.js";
import { type Checklist } from "./lists.js";
import type { PrintPerson } from "./lists-html.js";

export type CsvPersons = "both" | "name" | "code";
export type CsvRows = "all" | "open" | "done";

/** The choice for the remark among the column ids; no column id has this form. */
export const REMARK = "@remark";

export interface CsvInput {
  list: Checklist;
  /** Each with the name to write where names are available, else the code as label. */
  people: readonly PrintPerson[];
  /** Whether the labels are names; without names only the codes can be written. */
  hasNames: boolean;
  persons: CsvPersons;
  /** The ids of the columns to write, and REMARK for the remark. */
  columns: readonly string[];
  rows: CsvRows;
  language: string;
}

/** The name proposed in the save dialog: the list and the day ("2026-12-26"), so an earlier file is not replaced by mistake. */
export const csvFileName = (listName: string, day: string): string => messages.plugin.lists.csv.fileName(`${listName} ${day}`.replace(/[\\/:*?"<>|]/g, "-"));

/** A field that starts with = + - @ (or a tab or a return) would be run as a formula; a leading apostrophe makes it text. */
const FORMULA = /^[=+\-@\t\r]/;

function field(value: string): string {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Without names there is no name column, whatever was asked for. */
const personsOf = (input: Pick<CsvInput, "hasNames" | "persons">): CsvPersons => (input.hasNames ? input.persons : "code");

/** Open: in the class and at least one of the chosen columns without a tick (somebody who left is never open, as on the list); done: all of them ticked (with no column chosen, everybody is done). */
export function csvPeople(input: Pick<CsvInput, "list" | "people" | "columns" | "rows">): readonly PrintPerson[] {
  const chosen = input.list.columns.filter((c) => input.columns.includes(c.id));
  const done = (p: PrintPerson) => chosen.every((c) => input.list.done[p.studentId]?.includes(c.id));
  return input.rows === "all" ? input.people : input.people.filter((p) => (input.rows === "done" ? done(p) : p.isCurrent && !done(p)));
}

export function listCsv(input: CsvInput): string {
  const t = messages.plugin.lists.csv;
  const { list } = input;
  const persons = personsOf(input);
  const chosen = list.columns.filter((c) => input.columns.includes(c.id));
  const remarks = input.columns.includes(REMARK);
  const priced = chosen.filter((c) => c.amountCents !== undefined);
  const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", input.language === "de" ? "," : ".");
  const head = [...(persons !== "code" ? [t.name] : []), ...(persons !== "name" ? [t.code] : []), ...chosen.map((c) => c.name), ...priced.map((c) => t.amount(c.name)), ...(remarks ? [t.remark] : [])];
  const rows = csvPeople(input).map((p) => {
    const ticked = (id: string) => list.done[p.studentId]?.includes(id) ?? false;
    return [
      ...(persons !== "code" ? [p.label] : []),
      ...(persons !== "name" ? [p.studentId] : []),
      ...chosen.map((c) => (ticked(c.id) ? t.yes : t.no)),
      ...priced.map((c) => (ticked(c.id) ? euros(c.amountCents!) : "")),
      ...(remarks ? [list.remarks[p.studentId] ?? ""] : []),
    ];
  });
  return `\uFEFF${[head, ...rows].map((r) => r.map(field).join(";")).join("\r\n")}\r\n`;
}

