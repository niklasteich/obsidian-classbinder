/** The key file is there before the first name: made together with the data store, or when people are first added. */
import { normalizePath, Notice } from "obsidian";
import { languageInUse, messages } from "../../src/core/index.js";
import { isOutsidePath, type FileAccess } from "./file-access.js";
import { formatKeyFile, isKeyFile } from "./key-file.js";
import { defaultFolders } from "./settings-data.js";
import type { GradesView } from "./view.js";

const admin = messages.plugin.admin;

/** Where the key file is expected; never inside the data store, because everything in there goes into the backups. */
export function standardKeyFile(storeFolder: string): string {
  const path = defaultFolders(languageInUse()).keyFile;
  return path.startsWith(`${storeFolder}/`) ? path.slice(path.indexOf("/") + 1) : path;
}

/** The place of the key file as it is saved. An emptied field goes back to the usual place when a key file lies there; else it stays empty. */
export async function enteredKeyFile(files: FileAccess, entered: string, storeFolder: string): Promise<string> {
  const path = entered.trim();
  // normalizePath would drop the leading "/" of a path outside the vault.
  if (path !== "") return isOutsidePath(path) ? path : normalizePath(path);
  const standard = standardKeyFile(storeFolder);
  const content = await files.read(standard);
  return content !== null && isKeyFile(content) ? standard : "";
}

/**
 * Makes sure there is a key file to write names to, and says in a notice why there is none. A file that exists is never changed.
 * An entered file that is missing while people exist was moved or is not synchronised yet: an empty one in its place would hide that.
 */
export async function ensureKeyFile(view: GradesView, hasPeople: boolean): Promise<boolean> {
  const problem = await keyFileProblem(view, hasPeople);
  if (problem !== null) new Notice(problem);
  return problem === null;
}

/** The same without the notice: why names cannot be written now, or null once there is a key file. */
export async function keyFileProblem(view: GradesView, hasPeople: boolean): Promise<string | null> {
  const { files, settings } = view.plugin;
  const path = settings.keyFile || standardKeyFile(settings.storeFolder);
  try {
    const content = await files.read(path);
    if (content === null && hasPeople && settings.keyFile !== "") return admin.keyFileGone(path);
    if (content !== null && !isKeyFile(content)) return admin.keyFileForeign(path);
    if (content === null) await files.write(path, formatKeyFile(new Map()));
  } catch (error) {
    return messages.plugin.writeFailed(error instanceof Error ? error.message.split("\n")[0]! : String(error));
  }
  if (settings.keyFile === "") {
    settings.keyFile = path;
    await view.plugin.saveData(settings);
  }
  return null;
}
