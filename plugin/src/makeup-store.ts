/** Reads what the make-up list needs from the store: the entries and class lists of the open courses, and what fell away. */
import { entriesSchema, resolveProfile, type ClassMember } from "../../src/core/index.js";
import type { FileAccess } from "./file-access.js";
import { LISTS_FOLDER, MAKEUP_FILE } from "./lists.js";
import { dismissedSchema, type Dismissed, type MakeupCourse } from "./makeup.js";
import { coursePaths, membersOf, type StoreData } from "./store.js";

export const makeupPath = (root: string) => `${root}/${LISTS_FOLDER}/${MAKEUP_FILE}`;
const NOTHING: Dismissed = { version: 1, dismissed: [] };

/** What fell away; a missing or unreadable file means nothing fell away (the list then shows more, never less). */
export async function loadDismissed(files: FileAccess, root: string): Promise<Dismissed> {
  try {
    const parsed = dismissedSchema.safeParse(JSON.parse(((await files.read(makeupPath(root))) ?? "null").replace(/^\uFEFF/, "")));
    return parsed.success ? parsed.data : NOTHING;
  } catch {
    return NOTHING;
  }
}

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
