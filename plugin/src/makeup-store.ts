/** Reads what the make-up list needs from the store: the entries and class lists of the open courses. */
import { entriesSchema, resolveProfile, type ClassMember } from "../../src/core/index.js";
import type { FileAccess } from "./file-access.js";
import type { MakeupCourse } from "./makeup.js";
import { coursePaths, membersOf, type StoreData } from "./store.js";

/** The courses of terms that are not closed and of classes that are not archived. */
export async function loadMakeupCourses(files: FileAccess, store: StoreData, closedTerms: ReadonlySet<string>, archived: ReadonlySet<string>): Promise<MakeupCourse[]> {
  const open = store.courses.courses.filter((c) => !closedTerms.has(c.term) && !archived.has(c.className));
  return Promise.all(
    open.map(async (course): Promise<MakeupCourse> => {
      const raw = await files.read(coursePaths(store.root, course.id).entries);
      const entries = raw === null ? [] : entriesSchema.parse(JSON.parse(raw.replace(/^\uFEFF/, ""))).entries;
      const members = ((await membersOf(files, store.root, course)) ?? []) as readonly (ClassMember & { courseId?: string })[];
      const categories = resolveProfile(store.settings, course, "", store.gradeKeys).profile.categories.map((c) => ({ id: c.id, name: c.name }));
      return { course, categories, entries, members };
    }),
  );
}
