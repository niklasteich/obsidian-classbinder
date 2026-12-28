/** The talks of the store (talks/<code>-<school year>.json): one file per person and school year, so old years can be deleted one by one. */
import type { FileChange } from "./changes.js";
import type { FileAccess } from "./file-access.js";
import { byNewest, schoolYearOfDay, talkFileSchema, type Talk } from "./talks.js";
import { json } from "./view-helpers.js";
import { messages } from "../../src/core/index.js";

export const TALKS_FOLDER = "talks";

export interface LoadedTalks {
  /** Person → talks of all years, newest first. */
  byPerson: Map<string, Talk[]>;
  /** One sentence per file that could not be read; the file is left as it is. */
  problems: string[];
  /** The files that must not be written over. */
  broken: Set<string>;
}

export const noTalks = (): LoadedTalks => ({ byPerson: new Map(), problems: [], broken: new Set() });

const talksPath = (root: string, studentId: string, year: string) => `${root}/${TALKS_FOLDER}/${studentId}-${year}.json`;
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export async function loadTalks(files: FileAccess, root: string): Promise<LoadedTalks> {
  const loaded = noTalks();
  const paths = (await files.list(`${root}/${TALKS_FOLDER}`)).filter((p) => p.endsWith(".json")).sort();
  const read = await Promise.all(paths.map(async (path) => ({ path, talks: await readFile(files, root, path) })));
  for (const { path, talks } of read) {
    if (talks === null) {
      loaded.broken.add(path);
      loaded.problems.push(messages.plugin.textList.unreadable(nameOf(path)));
    } else loaded.byPerson.set(talks.studentId, byNewest([...(loaded.byPerson.get(talks.studentId) ?? []).reverse(), ...talks.talks]));
  }
  return loaded;
}

/** Null when the file cannot be read, or when its name says something else than its content. */
async function readFile(files: FileAccess, root: string, path: string) {
  try {
    const file = talkFileSchema.parse(JSON.parse(((await files.read(path)) ?? "").replace(/^\uFEFF/, "")));
    const isAtHome = path === talksPath(root, file.studentId, file.schoolYear) && file.talks.every((talk) => schoolYearOfDay(talk.date) === file.schoolYear);
    return isAtHome ? file : null;
  } catch {
    return null;
  }
}

/** The files that change when the talks of a person become `next`: a new date can move a talk to another school year; a year without talks loses its file. */
export function talkChanges(root: string, studentId: string, before: readonly Talk[], next: readonly Talk[]): FileChange[] {
  const years = [...new Set([...before, ...next].map((talk) => schoolYearOfDay(talk.date)))].sort();
  return years.flatMap((schoolYear) => {
    const ofYear = (talks: readonly Talk[]) => byNewest(talks.filter((talk) => schoolYearOfDay(talk.date) === schoolYear)).reverse();
    const talks = ofYear(next);
    if (JSON.stringify(ofYear(before)) === JSON.stringify(talks)) return [];
    const content = talks.length === 0 ? null : json(talkFileSchema.parse({ version: 1, studentId, schoolYear, talks }));
    return [{ path: talksPath(root, studentId, schoolYear), content }];
  });
}
