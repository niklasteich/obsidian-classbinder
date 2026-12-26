/** Writing from the grades view with undo, and what is read again afterwards. */
import { Notice } from "obsidian";
import { entriesSchema, type Entries } from "../../src/core/index.js";
import { applyChanges, type FileChange } from "./changes.js";
import { LISTS_FOLDER } from "./lists.js";
import { json } from "./view-helpers.js";
import { text } from "./view-shared.js";
import type { GradesView } from "./view.js";

/** Names the files another device changed in the meantime; the notice stays until it is closed. */
const warnChangedElsewhere = (changed: readonly string[]): void => void new Notice(text.changedElsewhere(changed.map((p) => p.slice(p.lastIndexOf("/") + 1)).join(", ")), 0);

/** All the changes or none; a failed write is said in a notice (the files stand as they were) and gives null. */
async function applyAll(view: GradesView, changes: FileChange[]): Promise<FileChange[] | null> {
  try {
    return await applyChanges(view.plugin.files, changes);
  } catch (error) {
    new Notice(text.writeFailed(error instanceof Error ? error.message.split("\n")[0]! : String(error)));
    return null;
  }
}

/** Writes with undo: a closed term is not written, and neither is a file another device has changed. */
export async function writeChanges(view: GradesView, changes: FileChange[], status: string): Promise<void> {
  // The lists belong to a class, not to a term: a closed term does not lock them.
  const onlyLists = changes.length > 0 && changes.every((c) => c.path.startsWith(`${view.store?.root}/${LISTS_FOLDER}/`));
  if (view.isReadOnly && view.mode.kind !== "admin" && !onlyLists) {
    new Notice(text.termClosedNotice);
    return;
  }
  // Another device may have written these files since they were read; saving this view's state would overwrite that.
  const changed = await view.plugin.files.changedOutside(changes.map((c) => c.path));
  if (changed.length > 0) {
    warnChangedElsewhere(changed);
    await view.reload(false);
    return;
  }
  const before = await applyAll(view, changes);
  if (before === null) return;
  view.undoSteps.push(before);
  view.status = { message: status, canUndo: true };
  await view.reloadAfter(changes.map((c) => c.path));
}

/** Settings and the administration affect the whole store; course files only the open course. */
export async function reloadAfter(view: GradesView, paths: string[]): Promise<void> {
  const lists = paths.filter((p) => p.startsWith(`${view.store?.root}/${LISTS_FOLDER}/`));
  if (lists.length > 0) {
    await view.loadLists();
    if (lists.length === paths.length) return view.render();
  }
  const touchesStore = view.mode.kind === "admin" || paths.some((p) => p === `${view.store?.root}/settings.json`);
  if (touchesStore) await view.reloadKeepingStatus();
  else await view.reloadCourse();
}

/** Classes, names and register change in the administration, so everything is read again. */
export async function reloadKeepingStatus(view: GradesView): Promise<void> {
  const status = view.status;
  await view.reload(false);
  view.status = status;
  view.render();
}

/** Takes back the last step; a file another device changed in the meantime stops it. */
export async function undoLast(view: GradesView): Promise<void> {
  const step = view.undoSteps.pop();
  if (!step) {
    view.status = { message: text.nothingToUndo, canUndo: false };
    view.render();
    return;
  }
  const changed = await view.plugin.files.changedOutside(step.map((c) => c.path));
  if (changed.length > 0) {
    warnChangedElsewhere(changed);
    view.undoSteps = [];
    await view.reload(false);
    return;
  }
  // As every other write: all of it or nothing, and a step that failed stays for another try.
  if ((await applyAll(view, step)) === null) {
    view.undoSteps.push(step);
    return;
  }
  view.status = { message: text.undone, canUndo: view.undoSteps.length > 0 };
  await view.reloadAfter(step.map((c) => c.path));
}

export async function setTermClosed(view: GradesView, term: string, isClosed: boolean): Promise<void> {
  const settings = view.plugin.settings;
  settings.closedTerms = isClosed ? [...new Set([...settings.closedTerms, term])] : settings.closedTerms.filter((t) => t !== term);
  await view.plugin.saveData(settings);
  view.status = { message: isClosed ? text.termClosed(text.term(term)) : text.termOpened(text.term(term)), canUndo: false };
  view.render();
}

export async function saveEntries(view: GradesView, entries: Entries, status: string): Promise<void> {
  const checked = entriesSchema.parse(entries);
  await view.write([{ path: view.data!.paths.entries, content: json(checked) }], status);
}
