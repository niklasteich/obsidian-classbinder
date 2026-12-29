/** Opening, saving and leaving a talk. What was typed is never lost silently: leaving saves it, and what cannot be saved stays as a draft. */
import { Notice, Platform } from "obsidian";
import { messages, type Course } from "../../src/core/index.js";
import { applyChanges, type FileChange } from "./changes.js";
import type { WriteOutcome } from "./dialog-save.js";
import { isNodeOf } from "./dom.js";
import { loadCourse } from "./store.js";
import { draftOf, talkToSave, withTalk, type TalkDraft } from "./talk-draft.js";
import { gradesToNote } from "./talk-grades.js";
import { labelOf } from "./lists-people.js";
import { draftFor, freshDraft, isDraftUnsaved, isOpen, isPast, loadOpenTalk, readCourses, savedOf, talksOf } from "./talk-state.js";
import { loadTalks, talkChanges, TALKS_FOLDER } from "./talks-store.js";
import { hasContent, type Talk } from "./talks.js";
import { shownDate, today } from "./view-helpers.js";
import type { GradesView } from "./view.js";
import { inOrder } from "./view-write.js";

const t = messages.plugin.talks;

export async function openTalk(view: GradesView, talk: { studentId: string; className: string; from: "notes" | "grades" }): Promise<void> {
  if (!view.store) return;
  // Cleared before leaving: what is saved then is said on the next page, with undo.
  view.status = null;
  if (!(await leaveOpenTalk(view))) return;
  await inOrder(view, async () => {
    view.talkCourses = await readCourses(view, talk.studentId);
    // The next person may be looking on: no name of the one before.
    if (view.status?.canUndo && isTalkStep(view)) view.status = { message: t.savedPrevious, canUndo: true };
    view.mode = { kind: "talk", ...talk };
    showFromTop(view);
  });
}

/** Whether undo would take back the saving of a talk. */
const isTalkStep = (view: GradesView): boolean => view.undoSteps.at(-1)?.every((c) => c.path.startsWith(`${view.store!.root}/${TALKS_FOLDER}/`)) ?? false;

/** Draws the talk anew with the cursor at the end of the notes; not on a phone or tablet, where the keyboard would jump up. */
function showFromTop(view: GradesView): void {
  view.render();
  const notes = view.contentEl.querySelector<HTMLElement>('[data-key="talk-notes"]');
  if (!Platform.isMobile) notes?.focus({ preventScroll: true });
  // Behind what is there already, to go on writing.
  if (isNodeOf(notes, "HTMLTextAreaElement")) notes.setSelectionRange(notes.value.length, notes.value.length);
  view.contentEl.scrollTop = 0;
}

/** Saves the open talk before another one takes its place; false when it could not be saved and stays open. */
async function leaveOpenTalk(view: GradesView): Promise<boolean> {
  if (view.mode.kind !== "talk") return true;
  const { studentId } = view.mode;
  const draft = view.talkDrafts.get(studentId);
  return !draft || !savesItself(view, studentId, draft) || (await saveTalk(view, studentId)) === "saved";
}

/** A draft that was undone waits for the user, and an emptied talk is no reason to overwrite the saved one. */
const savesItself = (view: GradesView, studentId: string, draft: TalkDraft): boolean => !draft.isHeld && hasContent(draft.talk) && isDraftUnsaved(view, studentId, draft);

/** The talk as it goes into the store, with the grades of the moment. */
function readyTalk(view: GradesView, studentId: string, draft: TalkDraft): Talk {
  // The grades of today are not those of a past talk.
  const isOfToday = view.talkCourses?.studentId === studentId && !isPast(view, studentId, draft);
  const grades = isOfToday ? gradesToNote(view.talkCourses!, today()) : null;
  const talk = talkToSave(draft, grades);
  // Without any grade there is nothing to note. What was noted stays with the draft, so saving again does not calculate it anew.
  draft.keepsGrades = talk.grades !== undefined;
  if (talk.grades) draft.talk = { ...draft.talk, grades: talk.grades };
  return talk;
}

/** The files to write; null when one of them cannot be read and must not be overwritten. */
function changesFor(view: GradesView, studentId: string, next: readonly Talk[]): FileChange[] | null {
  const changes = talkChanges(view.store!.root, studentId, talksOf(view, studentId), next);
  const broken = changes.find((c) => view.talks.broken.has(c.path));
  if (!broken) return changes;
  new Notice(messages.plugin.textList.unreadable(broken.path.slice(broken.path.lastIndexOf("/") + 1)));
  return null;
}

const savedText = (view: GradesView, studentId: string, talk: Talk): string => t.saved(shownDate(talk.date), labelOf(view, studentId));

/** Saves what the draft of a person holds. A draft of a page that was left is done with then. */
export function saveTalk(view: GradesView, studentId: string): Promise<WriteOutcome> {
  const draft = view.talkDrafts.get(studentId);
  if (!draft) return Promise.resolve("saved");
  if (!hasContent(draft.talk)) {
    new Notice(t.empty);
    return Promise.resolve("failed");
  }
  const talk = readyTalk(view, studentId, draft);
  return inOrder(view, async () => {
    if (!isDraftUnsaved(view, studentId, draft)) return "saved";
    const changes = changesFor(view, studentId, withTalk(talksOf(view, studentId), talk));
    const outcome = changes === null ? "failed" : await view.write(changes, savedText(view, studentId, talk));
    // A write that failed is not tried again with every drawing of the page.
    draft.isHeld = outcome === "failed";
    if (outcome === "saved" && !isOpen(view, studentId)) view.talkDrafts.delete(studentId);
    return outcome;
  });
}

/** Runs with every drawing of the view: a talk whose page was left, by whatever way, is saved. */
export function keepLeftTalks(view: GradesView): void {
  if (!view.store) return;
  for (const [studentId, draft] of [...view.talkDrafts]) {
    if (isOpen(view, studentId)) continue;
    if (savesItself(view, studentId, draft)) void saveTalk(view, studentId);
    else if (!isDraftUnsaved(view, studentId, draft)) view.talkDrafts.delete(studentId);
  }
}

/** Saves without drawing the page, while the window is in the background or the view closes: the place in the text stays. */
export async function saveTalkQuietly(view: GradesView): Promise<void> {
  if (view.mode.kind !== "talk" || !view.store) return;
  const { studentId } = view.mode;
  const draft = view.talkDrafts.get(studentId);
  if (!draft || !savesItself(view, studentId, draft)) return;
  const talk = readyTalk(view, studentId, draft);
  await inOrder(view, async () => {
    if (!isDraftUnsaved(view, studentId, draft)) return;
    const { files } = view.plugin;
    const changes = changesFor(view, studentId, withTalk(talksOf(view, studentId), talk));
    try {
      if (changes === null) return void (draft.isHeld = true);
      // Another device has written meanwhile: the button "save" reads its state first and says so.
      if ((await files.changedOutside(changes.map((c) => c.path))).length > 0) return;
      const before = await applyChanges(files, changes);
      view.undoSteps.push(before.map((b, i) => ({ ...b, written: changes[i]!.content })));
      view.talks = await loadTalks(files, view.store!.root);
      // Undo now takes back this one, so the line beside it must not name the talk saved before.
      view.status = { message: savedText(view, studentId, talk), canUndo: true };
      if (isPast(view, studentId, draft)) await loadOpenTalk(view);
    } catch (error) {
      new Notice(messages.plugin.writeFailed(error instanceof Error ? error.message.split("\n")[0]! : String(error)));
    }
  });
}

/** Saves the open talk when the window goes to the background: a phone may end the app there without a word. */
export function saveTalkInBackground(view: GradesView): void {
  const save = async (): Promise<void> => {
    await saveTalkQuietly(view);
    view.drawTalkState?.();
  };
  const { doc, win } = view.contentEl;
  view.registerDomEvent(win, "blur", () => void save());
  view.registerDomEvent(doc, "visibilitychange", () => void (doc.hidden && save()));
  view.registerEvent(view.app.workspace.on("quit", (tasks) => tasks.add(save)));
}

/** Empties the form, or goes back to the saved talk. */
export function discardDraft(view: GradesView, studentId: string): void {
  const saved = savedOf(view, studentId, draftFor(view, studentId));
  view.talkDrafts.set(studentId, saved ? draftOf(saved) : freshDraft());
  view.status = null;
  view.render();
}

/** Puts another talk of the person into the form: a saved one, or a new one. The one that was there is saved first. */
export async function editTalk(view: GradesView, studentId: string, talk: Talk | null): Promise<void> {
  const draft = view.talkDrafts.get(studentId);
  view.status = null;
  // Here the form is filled anew, so an undone draft is saved, too.
  if (draft && hasContent(draft.talk) && isDraftUnsaved(view, studentId, draft) && (await saveTalk(view, studentId)) !== "saved") return;
  view.talkDrafts.set(studentId, talk ? draftOf(talk) : freshDraft());
  await loadOpenTalk(view);
  showFromTop(view);
}

export async function deleteTalk(view: GradesView, studentId: string, talk: Talk): Promise<void> {
  // Undo then brings back the whole text, also what was typed last.
  const isInForm = view.talkDrafts.get(studentId)?.talk.id === talk.id;
  if (isInForm && !(await leaveOpenTalk(view))) return;
  await inOrder(view, async () => {
    const changes = changesFor(view, studentId, talksOf(view, studentId).filter((other) => other.id !== talk.id));
    if (changes === null) return;
    const draft = view.talkDrafts.get(studentId);
    if (isInForm) view.talkDrafts.set(studentId, freshDraft());
    const outcome = await view.write(changes, t.deleted(shownDate(talk.date)));
    if (isInForm && outcome !== "saved" && draft) {
      view.talkDrafts.set(studentId, draft);
      view.render();
    }
  });
}

/** The grade view of one subject, to look at together; the subject becomes the one of the tab "Noten". */
export async function openGradeView(view: GradesView, course: Course, studentId: string): Promise<void> {
  await inOrder(view, async () => {
    await view.remember(course);
    view.data = await loadCourse(view.plugin.files, view.store!, course.id);
  });
  await view.plugin.openConversation(studentId);
}
