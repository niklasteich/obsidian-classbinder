/** What a talk shows about the grades: all subjects of a person today, and the remarks since the last talk. */
import { GradingError, shownDecimal, type Course, type Courses, type CourseStudentResult } from "../../src/core/index.js";
import type { FileAccess } from "./file-access.js";
import { currentTerm, termOfDate, termsOf } from "./grade-book.js";
import { loadCourse, StoreError, type AdminClass, type CourseData, type StoreData } from "./store.js";
import type { SubjectGrade, TalkGrades } from "./talks.js";

export interface TalkCourses {
  studentId: string;
  /** The term of today, or of the day of a past talk; its courses give the grades. */
  term: string;
  courses: CourseData[];
  /** Subjects that could not be read. */
  unreadable: string[];
}

export interface TalkRemark {
  date: string;
  subject: string;
  note: string;
}

/** The courses of a person's classes: those of the term of the day, and since the last talk also the earlier ones, for their remarks. */
export function coursesFor(courses: Courses, classes: readonly AdminClass[], studentId: string, today: string, since: string | null): { term: string; courses: Course[] } {
  const own = new Set(classes.filter((c) => c.members.some((m) => m.studentId === studentId)).map((c) => c.name));
  const ofPerson = courses.courses.filter((c) => own.has(c.className));
  const term = currentTerm(termsOf({ ...courses, courses: ofPerson }), today);
  const from = since === null ? term : termOfDate(since);
  return { term, courses: ofPerson.filter((c) => c.term === term || (c.term >= from && c.term < term)).sort((a, b) => a.subject.localeCompare(b.subject, "de")) };
}

export async function loadTalkCourses(files: FileAccess, store: StoreData, classes: readonly AdminClass[], studentId: string, today: string, since: string | null): Promise<TalkCourses> {
  const { term, courses } = coursesFor(store.courses, classes, studentId, today, since);
  const unreadable: string[] = [];
  const loaded = await Promise.all(
    courses.map(async (course) => {
      try {
        return await loadCourse(files, store, course.id);
      } catch (error) {
        if (!(error instanceof StoreError) && !(error instanceof GradingError)) throw error;
        unreadable.push(course.subject);
        return null;
      }
    }),
  );
  // A support course has a list of its own: only the courses the person is in count.
  const isIn = (data: CourseData | null): data is CourseData => data !== null && data.result.students.some((s) => s.studentId === studentId);
  return { studentId, term, courses: loaded.filter(isIn), unreadable };
}

function gradeOf(subject: string, student: CourseStudentResult): SubjectGrade {
  const isPercent = student.basis === "percent";
  const exact = student.total === null || student.decimalGrade === null ? null : isPercent ? student.total.truncate(1).toDecimal(1).replace(/\.0$/, "") : student.decimalGrade;
  return { subject, final: student.finalGrade, exact, ...(isPercent ? { isPercent } : {}) };
}

/** Every subject of the person in the term of today, also those without a grade yet. */
export const gradesNow = ({ studentId, term, courses }: TalkCourses): { course: Course; grade: SubjectGrade }[] =>
  courses.filter((c) => c.course.term === term).map((c) => ({ course: c.course, grade: gradeOf(c.course.subject, c.result.students.find((s) => s.studentId === studentId)!) }));

/** The grades to note with a talk; null while there are none. */
export function gradesToNote(courses: TalkCourses, today: string): TalkGrades | null {
  const subjects = gradesNow(courses).map(({ grade }) => grade).filter((g) => g.final !== null || g.exact !== null);
  return subjects.length === 0 ? null : { on: today, subjects };
}

export const shownExact = (grade: SubjectGrade): string | null => (grade.exact === null ? null : `${shownDecimal(grade.exact)}${grade.isPercent ? " %" : ""}`);

/** The remarks since the day of the last talk, that day included; without one those of the term. A past talk ends them with its own day. Newest first. */
export function remarksSince({ studentId, term, courses }: TalkCourses, since: string | null, until: string | null = null): TalkRemark[] {
  return courses
    .filter((c) => since !== null || c.course.term === term)
    .flatMap((c) => c.remarks.filter((r) => r.studentId === studentId && r.courseId === c.course.id && (since === null || r.date >= since) && (until === null || r.date <= until)).map((r) => ({ date: r.date, subject: c.course.subject, note: r.note })))
    .sort((a, b) => b.date.localeCompare(a.date) || a.subject.localeCompare(b.subject, "de"));
}
