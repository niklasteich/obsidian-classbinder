/**
 * Removing one student for good: which files of the store hold the code, and what each of them is without it. Pure but for reading.
 * The register of the codes ever given out keeps the code (without a name), so nobody else gets it and an old backup cannot be mixed up.
 */
import { STUDENT_ID_PATTERN } from "../../src/core/index.js";
import { REGISTER_PATH } from "./store.js";
import { storeFilesOf } from "./backup.js";
import type { FileChange } from "./changes.js";
import type { FileAccess } from "./file-access.js";
import { json } from "./view-helpers.js";

type Data = Record<string, unknown>;
const isData = (value: unknown): value is Data => typeof value === "object" && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export interface CourseShare {
  courseId: string;
  entries: number;
  remarks: number;
}

/** What there is of the student, for the question before. */
export interface ErasedCounts {
  courses: CourseShare[];
  setGrades: number;
  talks: number;
  lists: number;
  groups: number;
  rules: number;
  classes: string[];
}

export interface ErasePlan {
  /** Everything but the class lists. */
  first: FileChange[];
  /** The class lists come last: while one names the student, the row is there to delete again after a failure. */
  last: FileChange[];
  counts: ErasedCounts;
  /** Files that name the code but cannot be read: nothing is deleted then. */
  unreadable: string[];
}

const withoutId = (ids: unknown, id: string): unknown[] => listOf(ids).filter((x) => x !== id);
const withoutRows = (rows: unknown, id: string): unknown[] => listOf(rows).filter((row) => !isData(row) || row.studentId !== id);
const mapValues = (value: unknown, change: (inner: unknown, key: string) => unknown): Data => (isData(value) ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, change(inner, key)])) : {});

function withoutKey(value: unknown, id: string): Data {
  const { [id]: _gone, ...rest } = isData(value) ? value : {};
  return rest;
}

/** The changed fields only where the file has them: an older file gets no new fields. */
const changed = (data: Data, changes: Record<string, (value: unknown) => unknown>): Data => mapValues(data, (value, key) => (key in changes ? changes[key]!(value) : value));

const listWithout = (list: Data, id: string): Data => changed(list, { excluded: (v) => withoutId(v, id), done: (v) => withoutKey(v, id), remarks: (v) => withoutKey(v, id) });

const groupsWithout = (set: Data, id: string): Data =>
  changed(set, {
    groups: (groups) => listOf(groups).map((g) => (isData(g) ? { ...g, members: withoutId(g.members, id) } : g)),
    before: (groups) => listOf(groups).map((g) => withoutId(g, id)),
    topicOf: (v) => withoutKey(v, id),
    roles: (v) => withoutKey(v, id),
    byHand: (v) => withoutId(v, id),
  });

const MIN_PEOPLE = 2;
/** A rule about fewer than two people says nothing any more. */
const ruleWithout = (rule: unknown, id: string): unknown[] => (listOf(rule).includes(id) ? [withoutId(rule, id)].filter((r) => r.length >= MIN_PEOPLE) : [rule]);
const rulesWithout = (rules: Data, id: string): Data => changed(rules, { classes: (classes) => mapValues(classes, (kinds) => mapValues(kinds, (list) => listOf(list).flatMap((rule) => ruleWithout(rule, id)))) });

function settingsWithout(settings: Data, id: string): Data {
  const students = (all: unknown): Data => Object.fromEntries(Object.entries(isData(all) ? all : {}).flatMap(([course, own]) => (isData(own) && id in own ? [[course, withoutKey(own, id)] as const].filter(([, rest]) => Object.keys(rest).length > 0) : [[course, own] as const])));
  return changed(settings, { students });
}

/** The content of a store file without the student; null removes the file, undefined means the file knows no students. */
function without(path: string, data: unknown, id: string): unknown {
  const [folder, , file] = path.split("/");
  if (path === "settings.json" && isData(data)) return settingsWithout(data, id);
  if (folder === "courses" && file === "entries.json" && isData(data)) return changed(data, { entries: (rows) => withoutRows(rows, id) });
  if ((folder === "courses" || folder === "classes") && Array.isArray(data)) return withoutRows(data, id);
  if (path === "groups/rules.json" && isData(data)) return rulesWithout(data, id);
  if (folder === "groups" && isData(data)) return groupsWithout(data, id);
  if (folder === "lists" && isData(data)) return listWithout(data, id);
  if (path === `notes/${id}.json` || (folder === "talks" && isData(data) && data.studentId === id)) return null;
  return undefined;
}

const isClassList = (path: string): boolean => path.endsWith("/members.json") || path.endsWith("/memberships.json");
/** The files named after the student; a damaged one may not say any more whose it is. */
const isNamedAfter = (path: string, id: string): boolean => path === `notes/${id}.json` || path.startsWith(`talks/${id}-`);
/** The code as a JSON string, so "GV390" in the middle of a remark does not count. */
const names = (content: string, id: string): boolean => content.includes(`"${id}"`);

function countIn(counts: ErasedCounts, path: string, data: unknown, id: string): void {
  const [folder, name = "", file] = path.split("/");
  const own = (rows: unknown): number => listOf(rows).filter((row) => isData(row) && row.studentId === id).length;
  if (folder === "courses" && (file === "entries.json" || file === "remarks.json")) {
    const share = counts.courses.find((c) => c.courseId === name) ?? { courseId: name, entries: 0, remarks: 0 };
    if (!counts.courses.includes(share)) counts.courses.push(share);
    if (file === "remarks.json") share.remarks = own(data);
    else share.entries = own((data as Data).entries);
  } else if (file === "manual-grades.json" || file === "previous-grades.json") counts.setGrades += own(data);
  else if (folder === "classes") counts.classes.push(name);
  else if (folder === "talks") counts.talks += listOf((data as Data).talks).length;
  else if (folder === "lists") counts.lists++;
  else if (path === "groups/rules.json") counts.rules += (JSON.stringify((data as Data).classes).match(new RegExp(`\\[[^[\\]]*"${id}"[^[\\]]*\\]`, "g")) ?? []).length;
  else if (folder === "groups") counts.groups++;
}

export async function erasePlan(files: FileAccess, root: string, id: string): Promise<ErasePlan> {
  if (!STUDENT_ID_PATTERN.test(id)) throw new Error(`not a student ID: ${id}`);
  const plan: ErasePlan = { first: [], last: [], unreadable: [], counts: { courses: [], setGrades: 0, talks: 0, lists: 0, groups: 0, rules: 0, classes: [] } };
  for (const full of (await storeFilesOf(files, root)).filter((p) => p.endsWith(".json"))) {
    const path = full.slice(root.length + 1);
    const content = (await files.read(full)) ?? "";
    if (full === REGISTER_PATH(root) || (!names(content, id) && !isNamedAfter(path, id))) continue;
    let data: unknown;
    try {
      data = JSON.parse(content.replace(/^\uFEFF/, ""));
    } catch {
      plan.unreadable.push(path);
      continue;
    }
    const rest = without(path, data, id);
    // The code of a student may also be the name of a class; such a file is left as it is.
    if (rest === undefined || JSON.stringify(rest) === JSON.stringify(data)) continue;
    countIn(plan.counts, path, data, id);
    (isClassList(path) ? plan.last : plan.first).push({ path: full, content: rest === null ? null : json(rest) });
  }
  return plan;
}

/** The key file without the line of the student; every other line stays as it is, letter for letter. */
export const keyFileWithout = (content: string, id: string): string => (content.match(/[^\n]*\n|[^\n]+$/g) ?? []).filter((line) => line.split(";")[0]!.trim() !== id).join("");
