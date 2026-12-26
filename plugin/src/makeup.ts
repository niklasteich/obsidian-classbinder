/**
 * The make-up list: students who were excused from a written or partial assessment and have no result for it.
 * It is worked out from the entries, so nobody keeps it up to date; only "falls away" is stored (lists/makeup.json), as keys.
 * The grade is not touched by either: the calculation sees the entries only.
 */
import { z } from "zod";
import type { Course, Entry } from "../../src/core/index.js";
import { occasionKey, detailLabel } from "./table-model.js";
import { PARTICIPATION } from "./grade-book.js";
import type { Member } from "./lists.js";

export interface MakeupCourse {
  course: Pick<Course, "id" | "className" | "subject" | "term">;
  /** The categories of the course's profile, with the names the table shows. */
  categories: readonly { id: string; name: string }[];
  entries: readonly Entry[];
  members: readonly Member[];
}

export interface MakeupRow {
  /** Course, student, category and assessment: what the file of "falls away" stores. */
  key: string;
  courseId: string;
  className: string;
  subject: string;
  term: string;
  categoryId: string;
  studentId: string;
  /** "SL 2": the column head of the assessment. */
  label: string;
  /** The date key of the assessment; null for an entry without a date. */
  date: string | null;
  occasion: string;
}

const isCurrent = (members: readonly Member[], id: string, today: string) => members.some((m) => m.studentId === id && m.from <= today && (m.to === undefined || m.to >= today));
const keyOf = (courseId: string, student: string, categoryId: string, occasion: string) => [courseId, student, categoryId, occasion].join("|");

function rowsOf(c: MakeupCourse, today: string): MakeupRow[] {
  const rows: MakeupRow[] = [];
  for (const category of c.categories.filter((x) => x.id !== PARTICIPATION)) {
    const own = c.entries.filter((e) => e.courseId === c.course.id && e.categoryId === category.id);
    const occasions = [...new Set(own.map(occasionKey))].sort();
    for (const e of own.filter((x) => x.status === "excused" && x.value === undefined)) {
      const occasion = occasionKey(e);
      const hasResult = own.some((x) => x.studentId === e.studentId && occasionKey(x) === occasion && x.value !== undefined);
      if (hasResult || !isCurrent(c.members, e.studentId, today)) continue;
      rows.push({
        key: keyOf(c.course.id, e.studentId, category.id, occasion),
        courseId: c.course.id,
        className: c.course.className,
        subject: c.course.subject,
        term: c.course.term,
        categoryId: category.id,
        studentId: e.studentId,
        label: detailLabel(category.name, occasions.indexOf(occasion) + 1),
        date: e.date ?? null,
        occasion,
      });
    }
  }
  return rows;
}

const collator = new Intl.Collator("de");

/** Every open make-up, in terms that are not closed: by class, subject, date, student. */
export function makeupRows(courses: readonly MakeupCourse[], closedTerms: ReadonlySet<string>, today: string): MakeupRow[] {
  return courses
    .filter((c) => !closedTerms.has(c.course.term))
    .flatMap((c) => rowsOf(c, today))
    .sort((a, b) => collator.compare(a.className, b.className) || collator.compare(a.subject, b.subject) || (a.date ?? "").localeCompare(b.date ?? "") || a.studentId.localeCompare(b.studentId));
}

export const dismissedSchema = z.strictObject({ version: z.literal(1), dismissed: z.array(z.string().min(1)) });
export type Dismissed = z.infer<typeof dismissedSchema>;

export function setDismissed(file: Dismissed, key: string, on: boolean): Dismissed {
  const rest = file.dismissed.filter((k) => k !== key);
  return { ...file, dismissed: on ? [...rest, key].sort() : rest };
}
