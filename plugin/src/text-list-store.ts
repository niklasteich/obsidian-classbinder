/** The files of the store that hold one list of texts each: the snippets for remarks and the topics of talks. */
import { z } from "zod";
import type { FileChange } from "./changes.js";
import type { FileAccess } from "./file-access.js";
import { TEXT_MAX } from "./text-list.js";
import { json } from "./view-helpers.js";

export const SNIPPETS_FILE = "remark-snippets.json";
export const TOPICS_FILE = "talk-topics.json";

const schema = z.strictObject({ version: z.literal(1), texts: z.array(z.string().trim().min(1).max(TEXT_MAX)) });

export interface TextList {
  texts: readonly string[];
  /** The file cannot be read: nothing is offered, and nothing is saved over it. */
  isBroken: boolean;
}

/** The saved list; the start list until something is saved. */
export async function loadTextList(files: FileAccess, root: string, file: string, start: readonly string[]): Promise<TextList> {
  const content = await files.read(`${root}/${file}`);
  if (content === null) return { texts: start, isBroken: false };
  try {
    return { texts: schema.parse(JSON.parse(content.replace(/^\uFEFF/, ""))).texts, isBroken: false };
  } catch {
    return { texts: [], isBroken: true };
  }
}

export const textListChange = (root: string, file: string, texts: readonly string[]): FileChange => ({ path: `${root}/${file}`, content: json(schema.parse({ version: 1, texts })) });
