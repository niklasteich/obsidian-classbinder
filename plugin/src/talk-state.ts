/** What the view knows about talks: the saved ones, the drafts, and what the open one shows. */
import { today } from "./view-helpers.js";
import { draftOf, isUnsaved, newDraft, type TalkDraft } from "./talk-draft.js";
import { loadTalkCourses } from "./talk-grades.js";
import { loadTalks, TALKS_FOLDER } from "./talks-store.js";
import { newTalkId, talkBefore, type Talk } from "./talks.js";
import type { GradesView } from "./view.js";

export const talksOf = (view: GradesView, studentId: string): Talk[] => view.talks.byPerson.get(studentId) ?? [];
export const savedOf = (view: GradesView, studentId: string, draft: TalkDraft) => talksOf(view, studentId).find((talk) => talk.id === draft.talk.id);
export const isDraftUnsaved = (view: GradesView, studentId: string, draft: TalkDraft): boolean => isUnsaved(draft, savedOf(view, studentId, draft));
export const isDraftSaved = (view: GradesView, studentId: string, draft: TalkDraft): boolean => savedOf(view, studentId, draft) !== undefined && !isDraftUnsaved(view, studentId, draft);
/** A saved talk of an earlier day: beside it stands what was known then, not what is known today. */
export const isPast = (view: GradesView, studentId: string, draft: TalkDraft): boolean => draft.talk.date < today() && savedOf(view, studentId, draft) !== undefined;
export const isOpen = (view: GradesView, studentId: string): boolean => view.mode.kind === "talk" && view.mode.studentId === studentId;

export const freshDraft = () => newDraft(newTalkId(Date.now(), Math.random()), today());

/** The draft of the open person; an empty one is always of today. */
export function draftFor(view: GradesView, studentId: string): TalkDraft {
  const draft = view.talkDrafts.get(studentId) ?? freshDraft();
  view.talkDrafts.set(studentId, draft);
  return draft;
}

/** Reads the grades and remarks the open talk shows; after every change to the store again. */
export async function loadOpenTalk(view: GradesView): Promise<void> {
  if (view.mode.kind === "talk") view.talkCourses = await readCourses(view, view.mode.studentId);
}

export function readCourses(view: GradesView, studentId: string) {
  const draft = draftFor(view, studentId);
  const day = isPast(view, studentId, draft) ? draft.talk.date : today();
  return loadTalkCourses(view.plugin.files, view.store!, view.notesClasses, studentId, day, talkBefore(talksOf(view, studentId), draft.talk)?.date ?? null);
}

/** After an undo: a talk whose saving was taken back stays as a draft, and is not saved again by itself. */
export async function holdUndoneTalks(view: GradesView, paths: readonly string[], reload: () => Promise<void>): Promise<void> {
  const folder = `${view.store?.root}/${TALKS_FOLDER}/`;
  const people = [...new Set(paths.filter((p) => p.startsWith(folder)).map((p) => p.slice(folder.length).split("-")[0]!))];
  const before = people.map((studentId) => ({ studentId, talks: talksOf(view, studentId), draft: view.talkDrafts.get(studentId) }));
  for (const { studentId, draft } of before) if (draft && isDraftSaved(view, studentId, draft)) draft.isHeld = true;
  // The talks are read before the page is drawn, so the drafts are there in time.
  view.talks = people.length > 0 ? await loadTalks(view.plugin.files, view.store!.root) : view.talks;
  for (const { studentId, talks, draft } of before) {
    const left = new Map(talksOf(view, studentId).map((talk) => [talk.id, JSON.stringify(talk)]));
    const undone = talks.find((talk) => left.get(talk.id) !== JSON.stringify(talk));
    // A form in which something else is typed stays as it is.
    if (undone && (!draft || !isDraftUnsaved(view, studentId, draft))) view.talkDrafts.set(studentId, { ...draftOf(undone), isHeld: true });
  }
  await reload();
}
