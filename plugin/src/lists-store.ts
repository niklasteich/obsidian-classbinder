/** Reading the lists of the store (lists/*.json); one file per list, so two devices rarely write the same file. */
import { messages } from "../../src/core/index.js";
import type { FileChange } from "./changes.js";
import type { FileAccess } from "./file-access.js";
import { checklistSchema, listPath, LISTS_FOLDER, MAKEUP_FILE, type Checklist } from "./lists.js";
import { json } from "./view-helpers.js";

export interface LoadedLists {
  lists: Checklist[];
  /** One sentence per file that could not be read; the file is left as it is. */
  problems: string[];
}

const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export async function loadLists(files: FileAccess, root: string): Promise<LoadedLists> {
  const loaded: LoadedLists = { lists: [], problems: [] };
  const paths = (await files.list(`${root}/${LISTS_FOLDER}`)).filter((p) => p.endsWith(".json") && nameOf(p) !== MAKEUP_FILE).sort();
  for (const path of paths) {
    try {
      const parsed = checklistSchema.safeParse(JSON.parse(((await files.read(path)) ?? "").replace(/^\uFEFF/, "")));
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "");
      loaded.lists.push(parsed.data);
    } catch (error) {
      loaded.problems.push(messages.plugin.lists.unreadable(nameOf(path), error instanceof Error ? error.message : String(error)));
    }
  }
  return loaded;
}

/** The file of a list as a change; null removes it. */
export const listChange = (root: string, id: string, list: Checklist | null): FileChange => ({ path: listPath(root, id), content: list === null ? null : json(checklistSchema.parse(list)) });
