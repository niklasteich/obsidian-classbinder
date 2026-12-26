/**
 * Results of an assessment from a CSV file: who is in which line, what value stands there and what it makes of the table.
 * Nothing is guessed: a line that does not clearly belong to one student waits for the teacher, a value already entered is never replaced
 * silently, and only the two columns that were chosen are ever read.
 */
import { formatNumber, type Entry } from "../../src/core/index.js";
import type { CsvTable } from "./csv.js";
import { resultOf } from "./marks.js";

/** The highest value an input allows, for the hint "the file has 58, at most 50 is allowed". */
const HIGHEST: Record<Entry["scale"], number> = { points: Infinity, percent: 100, mark: 15, grade: 6 };
export const EXCUSED = "excused";

export interface PlanStudent {
  studentId: string;
  /** Every way the name may be written in a file (nameKeys); empty without a key file. */
  names: readonly string[];
  allowsDecimals: boolean;
}

export interface Columns {
  who: number;
  value: number;
}

export interface ImportSetup {
  scale: Entry["scale"];
  max: number | undefined;
}

const key = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("de");

/** "Anna Beispiel", "Beispiel, Anna" and "Beispiel Anna", ready for comparing. */
export const nameKeys = (person: { firstName: string; lastName: string }): string[] =>
  [`${person.firstName} ${person.lastName}`, `${person.lastName}, ${person.firstName}`, `${person.lastName} ${person.firstName}`].map(key);

/** Header words of the files to read (data, not display texts); umlauts are written as escapes. */
const CODE_NAMES = ["k\u00fcrzel", "kuerzel", "kennung", "id", "studentid", "code"];
const NAME_NAMES = ["name", "nachname", "langname", "sch\u00fcler", "sch\u00fclerin", "schueler", "student"];
const VALUE_NAMES = ["wert", "ergebnis", "note", "punkte", "prozent", "value", "result", "grade", "points", "percent"];

/** The columns by their names (a code column wins over a name column); without a name that tells, the first two. */
export function guessColumns(header: readonly string[]): Columns {
  const at = (names: readonly string[]) => header.findIndex((h) => names.includes(key(h)));
  const found = at(CODE_NAMES) >= 0 ? at(CODE_NAMES) : at(NAME_NAMES);
  const who = found < 0 ? 0 : found;
  const value = at(VALUE_NAMES);
  return { who, value: value >= 0 ? value : who === 0 ? 1 : 0 };
}

export type Problem = "unknown" | "ambiguous" | "duplicate";

export interface Unmatched {
  line: number;
  who: string;
  raw: string;
  problem: Problem;
  /** Who it could be (several students with the same name). */
  candidates: string[];
}

export interface Invalid {
  line: number;
  studentId: string;
  raw: string;
  reason: { kind: "high"; limit: number } | { kind: "range" };
}

export interface ResultsPlan {
  /** What goes into the table: a typed value or "excused". */
  fill: Map<string, string>;
  /** Students whose value in the file is the one already entered. */
  same: string[];
  /** A value already entered that differs: it stays, unless the teacher takes the one of the file. */
  conflicts: { line: number; studentId: string; was: string; now: string }[];
  unmatched: Unmatched[];
  invalid: Invalid[];
  /** Students whose cell in the file is empty. */
  blank: string[];
  /** Students who do not appear in the file. */
  missing: string[];
  total: number;
  taken: number;
}

export interface PlanInput {
  table: CsvTable;
  columns: Columns;
  setup: ImportSetup;
  students: readonly PlanStudent[];
  /** What the table holds now (typed text or "excused"). */
  existing: ReadonlyMap<string, string>;
  /** Line → student the teacher chose, or null to leave the line out. */
  assignments: ReadonlyMap<number, string | null>;
}

type Target = { studentId: string } | { problem: "unknown" | "ambiguous"; candidates: string[] };

function targetOf(who: string, students: readonly PlanStudent[]): Target {
  const wanted = key(who);
  const byCode = students.find((s) => s.studentId.toLowerCase() === wanted);
  if (byCode) return { studentId: byCode.studentId };
  const named = students.filter((s) => s.names.includes(wanted));
  if (named.length === 1) return { studentId: named[0]!.studentId };
  return { problem: named.length === 0 ? "unknown" : "ambiguous", candidates: named.map((s) => s.studentId) };
}

/** What a typed cell means: "excused", the value as the input field shows it, or why it does not fit. */
function valueOf(raw: string, setup: ImportSetup, allowsDecimals: boolean): { text: string } | { reason: Invalid["reason"] } {
  const cell = raw.replace(/\s*%$/, "").trim();
  if (cell.toLowerCase() === "e") return { text: EXCUSED };
  const parsed = resultOf(cell, setup.scale, setup.max, allowsDecimals);
  if (parsed !== null) return { text: formatNumber(parsed) };
  const number = Number(cell.replace(",", "."));
  const limit = setup.scale === "points" ? (setup.max ?? Infinity) : HIGHEST[setup.scale];
  return { reason: Number.isFinite(number) && cell !== "" && number > limit ? { kind: "high", limit } : { kind: "range" } };
}

/** Whether two entered values are the same: both excused, or the same number. */
function isSame(a: string, b: string): boolean {
  if (a === EXCUSED || b === EXCUSED) return a === b;
  const [x, y] = [a, b].map((v) => Number(v.replace(",", ".")));
  return x === y;
}

interface Line {
  line: number;
  who: string;
  raw: string;
  target: Target;
  isChosen: boolean;
}

export function planResults(input: PlanInput): ResultsPlan {
  const { table, columns, setup, students, existing, assignments } = input;
  const plan: ResultsPlan = { fill: new Map(), same: [], conflicts: [], unmatched: [], invalid: [], blank: [], missing: [], total: students.length, taken: 0 };
  const lines: Line[] = [];
  table.rows.forEach((cells, i) => {
    const line = table.lines[i]!;
    const [who, raw] = [cells[columns.who] ?? "", cells[columns.value] ?? ""];
    const chosen = assignments.get(line);
    if (chosen === null) return;
    const target = chosen === undefined ? targetOf(who, students) : { studentId: chosen };
    lines.push({ line, who, raw, target, isChosen: chosen !== undefined });
  });
  const seen = new Map<string, number>();
  for (const l of lines) if ("studentId" in l.target) seen.set(l.target.studentId, (seen.get(l.target.studentId) ?? 0) + 1);
  const mentioned = new Set<string>();
  for (const l of lines) {
    if ("studentId" in l.target) mentioned.add(l.target.studentId);
    if (l.raw.trim() === "") {
      if ("studentId" in l.target) plan.blank.push(l.target.studentId);
      continue;
    }
    if (!("studentId" in l.target)) {
      plan.unmatched.push({ line: l.line, who: l.who, raw: l.raw, problem: l.target.problem, candidates: l.target.candidates });
      continue;
    }
    if (seen.get(l.target.studentId)! > 1) {
      plan.unmatched.push({ line: l.line, who: l.who, raw: l.raw, problem: "duplicate", candidates: [l.target.studentId] });
      continue;
    }
    place(plan, l, l.target.studentId, setup, students, existing);
  }
  plan.missing = students.filter((s) => !mentioned.has(s.studentId)).map((s) => s.studentId);
  plan.taken = plan.fill.size + plan.same.length;
  return plan;
}

/** One line that belongs to one student: into the table, into the differences or among the invalid ones. */
function place(plan: ResultsPlan, l: Line, studentId: string, setup: ImportSetup, students: readonly PlanStudent[], existing: ReadonlyMap<string, string>): void {
  const student = students.find((s) => s.studentId === studentId);
  const value = valueOf(l.raw, setup, student?.allowsDecimals ?? true);
  if ("reason" in value) return void plan.invalid.push({ line: l.line, studentId, raw: l.raw, reason: value.reason });
  const was = existing.get(studentId);
  if (was === undefined || was === "") plan.fill.set(studentId, value.text);
  else if (isSame(was, value.text)) plan.same.push(studentId);
  else plan.conflicts.push({ line: l.line, studentId, was, now: value.text });
}
