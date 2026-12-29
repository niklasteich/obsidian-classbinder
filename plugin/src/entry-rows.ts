import type { Membership } from "../../src/core/index.js";
import { sortRows, type Row, type Table } from "./table-model.js";
import type { GradesView } from "./view.js";

/** Whether a student had left the class by that day and not come back; who joins later has not left. */
export function hasLeft(memberships: readonly Membership[] | undefined, studentId: string, day: string): boolean {
  const own = (memberships ?? []).filter((m) => m.studentId === studentId);
  return own.length > 0 && own.every((m) => m.to !== undefined && m.to < day);
}

/** The students to grade on a day, by name. Who has left is not offered any more, unless something is entered already. */
export const entryRows = (view: GradesView, table: Table, day: string, hasEntry: (studentId: string) => boolean): Row[] =>
  sortRows(table.rows, { column: "name", ascending: true }).filter((r) => hasEntry(r.studentId) || !hasLeft(view.data!.run.memberships, r.studentId, day));
