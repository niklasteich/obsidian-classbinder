/** Deleting one student for good, step by step, so that a failure leaves the row to try again. Nothing here can be undone. */
import { Notice } from "obsidian";
import { messages, translations } from "../../src/core/index.js";
import { forgetAbsent } from "./absences.js";
import { storeFilesOf } from "./backup.js";
import { applyChanges, type FileChange } from "./changes.js";
import { erasePlan, keyFileWithout, type ErasedCounts, type ErasePlan } from "./erase-person.js";
import { isKeyFile } from "./key-file.js";
import { legacyKey } from "./notes-legacy.js";
import { REGISTER_PATH } from "./store.js";
import { json, today } from "./view-helpers.js";
import { inOrder } from "./view-write.js";
import type { GradesView } from "./view.js";

const admin = messages.plugin.admin;
const t = admin.erase;

export interface EraseInfo extends ErasedCounts {
  notes: number;
  /** Whether deleted notes wait in a trash, as set in Obsidian. */
  hasTrash: boolean;
}

const studentFolders = (): string[] => Object.values(translations).flatMap((l) => (l ? [l.plugin.noteFiles.students] : []));
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message.split("\n")[0]! : String(error));

/** What there is of the student, or why nothing can be deleted now. */
export async function eraseInfo(view: GradesView, id: string): Promise<EraseInfo | string> {
  const { files, settings, notes } = view.plugin;
  try {
    // Counting reads the files: what another device wrote meanwhile has to reach the view too, or a later change would write over it.
    if ((await files.changedOutside(await storeFilesOf(files, view.store!.root))).length > 0) await view.reload(false);
    const plan = await checkedPlan(view, id);
    if (typeof plan === "string") return plan;
    return { ...plan.counts, notes: notes.studentNotes(settings.notesFolder, id, studentFolders()).length, hasTrash: notes.trashKind() !== "none" };
  } catch (error) {
    return t.failed(reasonOf(error));
  }
}

type FullPlan = ErasePlan & { keyContent: string | null };

/** The plan, only while every file with the code, the key file included, can be read. */
async function checkedPlan(view: GradesView, id: string): Promise<FullPlan | string> {
  const { files, settings } = view.plugin;
  const keyContent = settings.keyFile === "" ? null : await files.read(settings.keyFile);
  if (settings.keyFile !== "" && keyContent === null) return admin.keyFileGone(settings.keyFile);
  if (keyContent !== null && !isKeyFile(keyContent)) return admin.keyFileForeign(settings.keyFile);
  const plan = await erasePlan(files, view.store!.root, id);
  return plan.unreadable.length > 0 ? t.unreadable(plan.unreadable) : { ...plan, keyContent };
}

/** Deletes the student everywhere; the answer says why it did not work, or null. */
export const eraseStudent = (view: GradesView, id: string, label: string): Promise<string | null> => inOrder(view, () => erase(view, id, label));

async function erase(view: GradesView, id: string, label: string): Promise<string | null> {
  const { files, settings, notes } = view.plugin;
  let hasBegun = false;
  try {
    const plan = await checkedPlan(view, id);
    if (typeof plan === "string") return plan;
    await applyChanges(files, [...registered(view, id), ...plan.first]);
    hasBegun = true;
    await forget(view, id);
    await notes.removeStudentNotes(settings.notesFolder, id, studentFolders());
    // The name goes before the class lists: as long as a list has the code, the row is there to try again.
    const key = plan.keyContent === null ? [] : [{ path: settings.keyFile, content: keyFileWithout(plan.keyContent, id) }];
    await applyChanges(files, [...key, ...plan.last]);
  } catch (error) {
    // Reading for the plan may have met what another device wrote: the view must know it too.
    await view.reloadKeepingStatus();
    return hasBegun ? t.partly(reasonOf(error)) : t.failed(reasonOf(error));
  }
  const left = await leftovers(view, id);
  view.status = { message: t.done(label), canUndo: false };
  await view.reloadKeepingStatus();
  if (left.length > 0) new Notice(t.left(id, left), 0);
  return null;
}

/** A code that never came into the register (a list made by hand) is entered now, so nobody else gets it. */
function registered(view: GradesView, id: string): FileChange[] {
  const { root, register } = view.store!;
  return register.some((r) => r.studentId === id) ? [] : [{ path: REGISTER_PATH(root), content: json([...register, { studentId: id, issuedOn: today() }]) }];
}

/** What the view, the device and the settings of the plugin know; the steps to undo hold the old files. */
async function forget(view: GradesView, id: string): Promise<void> {
  const { settings } = view.plugin;
  view.undoSteps = [];
  view.selectedId = null;
  view.talkDrafts.delete(id);
  forgetAbsent(view.app, today(), id);
  const kept = settings.importedNotes.filter((key) => !key.startsWith(legacyKey(id, "")));
  if (kept.length === settings.importedNotes.length) return;
  settings.importedNotes = kept;
  await view.plugin.saveData(settings);
}

/** A last look: the files that still name the code. */
async function leftovers(view: GradesView, id: string): Promise<string[]> {
  const { settings, notes } = view.plugin;
  const plan = await checkedPlan(view, id);
  if (typeof plan === "string") return [plan];
  const keyLine = plan.keyContent !== null && keyFileWithout(plan.keyContent, id) !== plan.keyContent;
  return [...[...plan.first, ...plan.last].map((c) => c.path), ...notes.studentNotes(settings.notesFolder, id, studentFolders()), ...(keyLine ? [settings.keyFile] : [])];
}
