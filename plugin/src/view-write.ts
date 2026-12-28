/** Writing from the grades view with undo, and what is read again afterwards. */
import { Notice } from "obsidian";
import { entriesSchema, type Entries } from "../../src/core/index.js";
import { applyChanges, type FileChange } from "./changes.js";
import type { WriteOutcome } from "./dialog-save.js";
import { GROUPS_FOLDER } from "./groups-store.js";
import { holdUndoneTalks } from "./talk-state.js";
import { TALKS_FOLDER } from "./talks-store.js";
import { LISTS_FOLDER } from "./lists.js";
import { json } from "./view-helpers.js";
import { text, type UndoStep } from "./view-shared.js";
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

/**
 * One change after the other: each starts only when the one before it is saved and read again. Every change is worked out from
 * the data of the view, so two at once (grades typed quickly) would both start from the same state, and the later would drop the earlier.
 * A task must not wait for another one that it puts in line itself.
 */
export function inOrder<T>(view: GradesView, task: () => Promise<T>): Promise<T> {
  const run = view.saving ? view.saving.then(task) : task();
  const done: Promise<void> = run.then(() => undefined, () => undefined).then(() => {
    if (view.saving === done) view.saving = null;
  });
  view.saving = done;
  return run;
}

/** The files that no longer hold what this view knows; a file that cannot be read is said in a notice and gives null. */
async function changedFiles(paths: () => Promise<string[]>): Promise<string[] | null> {
  try {
    return await paths();
  } catch (error) {
    new Notice(text.writeFailed(error instanceof Error ? error.message.split("\n")[0]! : String(error)));
    return null;
  }
}

/** The lists, the groups and the talks belong to a class or a person, not to a term: a closed term does not lock them, and the grades need no reading after a change. */
const belongsToClass = (view: GradesView, path: string): boolean => [LISTS_FOLDER, GROUPS_FOLDER, TALKS_FOLDER].some((folder) => path.startsWith(`${view.store?.root}/${folder}/`));

/** Writes with undo: a closed term is not written, and neither is a file another device has changed. Says whether it was saved. */
export async function writeChanges(view: GradesView, changes: FileChange[], status: string): Promise<WriteOutcome> {
  const onlyLists = changes.length > 0 && changes.every((c) => belongsToClass(view, c.path));
  if (view.isReadOnly && view.mode.kind !== "admin" && !onlyLists) {
    new Notice(text.termClosedNotice);
    return "failed";
  }
  // Another device may have written these files since they were read; saving this view's state would overwrite that.
  const changed = await changedFiles(() => view.plugin.files.changedOutside(changes.map((c) => c.path)));
  if (changed === null) return "failed";
  if (changed.length > 0) {
    warnChangedElsewhere(changed);
    await view.reload(false);
    return "stale";
  }
  const before = await applyAll(view, changes);
  if (before === null) return "failed";
  const written = new Map(changes.map((c) => [c.path, c.content]));
  view.undoSteps.push(before.map((b) => ({ ...b, written: written.get(b.path) ?? null })));
  view.status = { message: status, canUndo: true };
  await view.reloadAfter(changes.map((c) => c.path));
  return "saved";
}

/** Settings and the administration affect the whole store; course files only the open course. */
export async function reloadAfter(view: GradesView, paths: string[]): Promise<void> {
  const lists = paths.filter((p) => belongsToClass(view, p));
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

/** The files of a step that hold something else than the step left in them, also when the view has read that already. */
async function changedSince(view: GradesView, step: UndoStep): Promise<string[]> {
  const changed: string[] = [];
  for (const { path, written } of step) if ((await view.plugin.files.read(path)) !== written) changed.push(path);
  return changed;
}

/** Takes back the last step; a file another device changed in the meantime stops it, and so does a closed term. */
export async function undoLast(view: GradesView): Promise<void> {
  const last = view.undoSteps.at(-1);
  if (last && view.isReadOnly && view.mode.kind !== "admin" && last.some((c) => c.path.startsWith(`${view.store?.root}/courses/`))) {
    new Notice(text.termClosedNotice);
    return;
  }
  const step = view.undoSteps.pop();
  if (!step) {
    view.status = { message: text.nothingToUndo, canUndo: false };
    view.render();
    return;
  }
  const changed = await changedFiles(() => changedSince(view, step));
  if (changed === null) {
    view.undoSteps.push(step);
    return;
  }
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
  const paths = step.map((c) => c.path);
  await holdUndoneTalks(view, paths, () => view.reloadAfter(paths));
}

export async function setTermClosed(view: GradesView, term: string, isClosed: boolean): Promise<void> {
  const settings = view.plugin.settings;
  settings.closedTerms = isClosed ? [...new Set([...settings.closedTerms, term])] : settings.closedTerms.filter((t) => t !== term);
  await view.plugin.saveData(settings);
  view.status = { message: isClosed ? text.termClosed(text.term(term)) : text.termOpened(text.term(term)), canUndo: false };
  view.render();
}

export async function saveEntries(view: GradesView, entries: Entries, status: string): Promise<WriteOutcome> {
  const checked = entriesSchema.parse(entries);
  return view.write([{ path: view.data!.paths.entries, content: json(checked) }], status);
}

/** Makes one step to undo out of those since `from` (the names drawn with the wheel): each file goes back to what it held before the first. */
export function mergeUndo(view: GradesView, from: number): void {
  const steps = view.undoSteps.splice(from);
  if (steps.length === 0) return;
  const merged = new Map<string, UndoStep[number]>();
  for (const change of steps.flat()) merged.set(change.path, { ...change, content: merged.has(change.path) ? merged.get(change.path)!.content : change.content });
  view.undoSteps.push([...merged.values()]);
}
