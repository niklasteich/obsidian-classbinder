/**
 * Tick lists of a class ("Zettel abgegeben", "Geld eingesammelt"): columns to tick for every student.
 * One file per list in the store (lists/<id>.json), codes only, never names. Pure functions; the files are read and written elsewhere.
 * A list with an amount is a tally, not a till: whole cents per tick, no part payments, no dates, no receipts.
 */
import { z } from "zod";
import { studentId } from "../../src/core/index.js";

export const LISTS_FOLDER = "lists";
export const listPath = (root: string, id: string) => `${root}/${LISTS_FOLDER}/${id}.json`;
/** A file of a development build that stood in the lists folder; it is no checklist and is passed over without a message. */
export const MAKEUP_FILE = "makeup.json";
export const REMARK_MAX = 200;
export const COLUMNS_MAX = 8;
export const NAME_MAX = 80;
const MAX_CENTS = 10_000_000;

const columnSchema = z.strictObject({
  id: z.string().regex(/^c[a-z0-9]{1,10}$/),
  name: z.string().trim().min(1).max(60),
  /** What every student owes for this column, in cents. */
  amountCents: z.number().int().min(1).max(MAX_CENTS).optional(),
});

export const checklistSchema = z.strictObject({
  version: z.literal(1),
  id: z.string().regex(/^l[a-z0-9]{4,24}$/),
  name: z.string().trim().min(1).max(NAME_MAX),
  className: z.string().min(1),
  /** Written by version 1.6.0 development builds only; read and ignored, dropped when the list is saved again. */
  year: z.string().min(1).optional(),
  /** Whether the list has a remark per person; without a choice, a list that holds remarks counts as on. */
  hasRemarks: z.boolean().optional(),
  /** Day the list is due, "2027-01-15"; optional. */
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  isArchived: z.boolean().optional(),
  columns: z.array(columnSchema).min(1).max(COLUMNS_MAX),
  /** Students of the class who are not on the list; everybody else is, also those who join later. */
  excluded: z.array(studentId),
  /** Student → the columns ticked. */
  done: z.record(z.string(), z.array(z.string())),
  remarks: z.record(z.string(), z.string().max(REMARK_MAX)),
});

export type Checklist = z.infer<typeof checklistSchema>;
export type ChecklistColumn = Checklist["columns"][number];

/** A fresh id from the time and a random number; both come from the caller, so a test can pass fixed ones. */
export const newListId = (now: number, random: number): string => `l${now.toString(36)}${Math.floor(random * 36 ** 3).toString(36)}`;

export const nextColumnId = (columns: readonly { id: string }[]): string => {
  const used = new Set(columns.map((c) => c.id));
  for (let n = 1; ; n++) if (!used.has(`c${n}`)) return `c${n}`;
};

export function newChecklist(input: { id: string; name: string; className: string; hasRemarks?: boolean; due?: string | undefined; columns: ChecklistColumn[]; excluded?: string[] }): Checklist {
  return { version: 1, id: input.id, name: input.name, className: input.className, ...(input.due ? { due: input.due } : {}), ...(input.hasRemarks === undefined ? {} : { hasRemarks: input.hasRemarks }), columns: input.columns, excluded: input.excluded ?? [], done: {}, remarks: {} };
}

export interface Member {
  studentId: string;
  from: string;
  to?: string;
}

export interface Participant {
  studentId: string;
  /** In the class today; false for a student who left but has something entered. */
  isCurrent: boolean;
}

const hasContent = (list: Checklist, id: string) => (list.done[id]?.length ?? 0) > 0 || (list.remarks[id] ?? "") !== "";

/** Who is on the list today: the class without the excluded; later joiners at once; a leaver only while something is entered for them. */
export function participantsOf(list: Checklist, members: readonly Member[], today: string): Participant[] {
  const excluded = new Set(list.excluded);
  const current = new Set(members.filter((m) => m.from <= today && (m.to === undefined || m.to >= today)).map((m) => m.studentId));
  const once = new Set(members.filter((m) => m.from <= today).map((m) => m.studentId));
  const people: Participant[] = [];
  for (const id of once) {
    if (excluded.has(id)) continue;
    if (current.has(id)) people.push({ studentId: id, isCurrent: true });
    else if (hasContent(list, id)) people.push({ studentId: id, isCurrent: false });
  }
  return people;
}

/** Whether every column is ticked for the student. */
export const isDone = (list: Checklist, id: string): boolean => list.columns.every((c) => list.done[id]?.includes(c.id));

export interface Progress {
  total: number;
  done: number;
  open: number;
  /** Money ticked and money to collect, in cents; null without an amount. Counts the students now in the class. */
  cents: { done: number; total: number } | null;
}

export function progressOf(list: Checklist, people: readonly Participant[]): Progress {
  const current = people.filter((p) => p.isCurrent);
  const done = current.filter((p) => isDone(list, p.studentId)).length;
  const priced = list.columns.filter((c) => c.amountCents !== undefined);
  const cents =
    priced.length === 0
      ? null
      : {
          done: current.reduce((sum, p) => sum + priced.reduce((s, c) => s + (list.done[p.studentId]?.includes(c.id) ? c.amountCents! : 0), 0), 0),
          total: current.length * priced.reduce((s, c) => s + c.amountCents!, 0),
        };
  return { total: current.length, done, open: current.length - done, cents };
}

const without = <T extends Record<string, unknown>>(record: T, key: string): T => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key)) as T;

export function toggleDone(list: Checklist, id: string, columnId: string): Checklist {
  const ticked = list.done[id] ?? [];
  const next = ticked.includes(columnId) ? ticked.filter((c) => c !== columnId) : [...ticked, columnId];
  return { ...list, done: next.length === 0 ? without(list.done, id) : { ...list.done, [id]: next } };
}

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

export interface DueState {
  kind: "none" | "later" | "today" | "overdue";
  /** Days until (later) or since (overdue) the due date. */
  days: number;
}

/** Only a list with something open that is not archived can be due; a finished list is never overdue. `today` is the local day of the device. */
export function dueState(due: string | undefined, open: number, archived: boolean, today: string): DueState {
  if (due === undefined || open === 0 || archived) return { kind: "none", days: 0 };
  const days = dayNumber(due) - dayNumber(today);
  return days < 0 ? { kind: "overdue", days: -days } : days === 0 ? { kind: "today", days: 0 } : { kind: "later", days };
}

/** Overview order: overdue (longest first), then by due date, then without a date (newest first), finished lists last. */
export function sortForOverview<T extends { list: Checklist; open: number }>(items: readonly T[], today: string): T[] {
  const rank = (i: T): number => {
    if (i.open === 0) return 3;
    if (i.list.due === undefined) return 2;
    return dueState(i.list.due, i.open, false, today).kind === "overdue" ? 0 : 1;
  };
  return [...items].sort((a, b) => rank(a) - rank(b) || (a.list.due !== undefined && b.list.due !== undefined ? a.list.due.localeCompare(b.list.due) : 0) || b.list.id.localeCompare(a.list.id));
}

/** Ticks every column of a person, or clears the row. */
export function setRowDone(list: Checklist, id: string, on: boolean): Checklist {
  return { ...list, done: on ? { ...list.done, [id]: list.columns.map((c) => c.id) } : without(list.done, id) };
}

export function setRemark(list: Checklist, id: string, text: string): Checklist {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, REMARK_MAX).trim();
  return { ...list, remarks: clean === "" ? without(list.remarks, id) : { ...list.remarks, [id]: clean } };
}

export interface ChecklistEdit {
  name: string;
  /** Empty: no due date. */
  due?: string | undefined;
  hasRemarks: boolean;
  columns: ChecklistColumn[];
  excluded: string[];
}

/** What editing takes away: per removed column that has ticks, its name and how many ticks. */
export function removedTicks(list: Checklist, edit: ChecklistEdit): { name: string; count: number }[] {
  const kept = new Set(edit.columns.map((c) => c.id));
  return list.columns
    .filter((c) => !kept.has(c.id))
    .map((c) => ({ name: c.name, count: Object.values(list.done).filter((ids) => ids.includes(c.id)).length }))
    .filter((r) => r.count > 0);
}

export function editChecklist(list: Checklist, edit: ChecklistEdit): Checklist {
  const kept = new Set(edit.columns.map((c) => c.id));
  const done: Record<string, string[]> = {};
  for (const [id, ids] of Object.entries(list.done)) {
    const left = ids.filter((c) => kept.has(c));
    if (left.length > 0) done[id] = left;
  }
  const { year: _year, due: _due, ...rest } = list;
  return { ...rest, ...(edit.due ? { due: edit.due } : {}), name: edit.name, hasRemarks: edit.hasRemarks, columns: edit.columns, excluded: edit.excluded, done };
}

/** Takes a person off the list; the ticks stay saved, so putting the person back (Edit) brings them back. */
export const excludePerson = (list: Checklist, id: string): Checklist => (list.excluded.includes(id) ? list : { ...list, excluded: [...list.excluded, id] });

export const hasRemarks = (list: Checklist): boolean => list.hasRemarks ?? Object.keys(list.remarks).length > 0;

export interface ColumnTotal {
  columnId: string;
  done: number;
  total: number;
  /** Money ticked and money to collect for this column, in cents; null without an amount. */
  cents: { done: number; total: number } | null;
}

/** Per column over the people now in the class, whatever the filter shows. */
export function columnTotals(list: Checklist, people: readonly Participant[]): ColumnTotal[] {
  const current = people.filter((p) => p.isCurrent);
  return list.columns.map((c) => {
    const done = current.filter((p) => list.done[p.studentId]?.includes(c.id)).length;
    return { columnId: c.id, done, total: current.length, cents: c.amountCents === undefined ? null : { done: done * c.amountCents, total: current.length * c.amountCents } };
  });
}

/** "12,50", "12.5" or "15" as whole cents; empty, zero, negative or more than two decimals is null. */
export function parseAmount(text: string): number | null {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 && cents <= MAX_CENTS ? cents : null;
}

/** "270 €" for a whole amount, "12,50 €" otherwise, in the language of the interface. */
export function formatAmount(cents: number, locale: string): string {
  const digits = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100);
}

/** The amount as typed in the form: "12,50", without a currency sign. */
export const typedAmount = (cents: number, decimalSeparator: string): string => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", decimalSeparator));
