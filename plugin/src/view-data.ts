/** Reading the store, the key file and the open course into the grades view. */
import { Notice } from "obsidian";
import type { Course } from "../../src/core/index.js";
import { dailySnapshot } from "./backup.js";
import { isNodeOf } from "./dom.js";
import { classesOf, currentTerm, firstClassOf, subjectsOf, termsOf } from "./grade-book.js";
import { displayName, parseKeyFilePeople, shownName, sortName, type Person } from "./key-file.js";
import { loadGroups } from "./groups-store.js";
import { loadOpenTalk } from "./talk-state.js";
import { loadTalks } from "./talks-store.js";
import { loadTextList, SNIPPETS_FILE, TOPICS_FILE } from "./text-list-store.js";
import { loadLists as readLists } from "./lists-store.js";
import { MIGRATION_NOTICE_MS, migrateStoreIfNeeded } from "./migrate-store.js";
import { storeState } from "./store-setup.js";
import { loadClasses, loadCourse, loadStore, StoreError } from "./store.js";
import { takeOverOldNotes } from "./view-notes.js";
import { today } from "./view-helpers.js";
import { text } from "./view-shared.js";
import type { GradesView } from "./view.js";

export async function reloadStore(view: GradesView, notify: boolean): Promise<void> {
  const { storeFolder, keyFile } = view.plugin.settings;
  try {
    view.setupState = await storeState(view.plugin.files, storeFolder);
    if (view.setupState !== "store") {
      view.store = null;
      view.data = null;
      view.error = null;
      return view.render();
    }
    // Data of version 1.4 is converted first (with a complete backup); the notice appears once.
    const migration = await migrateStoreIfNeeded(view.plugin.files, storeFolder);
    if (migration.migrated) new Notice(text.migration.done(migration.backup!), MIGRATION_NOTICE_MS);
    view.store = await loadStore(view.plugin.files, storeFolder);
    await view.loadLists();
    await view.backUpOncePerDay();
    const keyContent = keyFile === "" ? null : await view.plugin.files.read(keyFile);
    view.people = keyContent === null ? new Map<string, Person>() : parseKeyFilePeople(keyContent);
    view.names = new Map([...view.people].map(([id, p]) => [id, shownName(p)]));
    view.officialNames = new Map([...view.people].map(([id, p]) => [id, displayName(p)]));
    view.sortKeys = new Map([...view.people].map(([id, p]) => [id, sortName(p)]));
    const classes = await loadClasses(view.plugin.files, storeFolder, view.store.courses);
    view.notesClasses = classes;
    view.archivedClasses = new Set(classes.filter((c) => c.info?.isArchived).map((c) => c.name));
    await loadSelectedCourse(view);
    if (view.mode.kind === "admin") view.adminClasses = classes;
    view.error = null;
    void takeOverOldNotes(view);
    const problems = view.store.idProblems;
    if (problems.length > 0) {
      view.status = { message: text.idProblems(problems.map((p) => text.idProblem[p.kind](p.studentId, p.where))), canUndo: false };
    }
    if (notify) new Notice(text.reloaded);
  } catch (error) {
    if (!(error instanceof StoreError)) throw error;
    view.error = error.message;
  }
  // A field of the settings keeps its focus while its value is saved and loaded; the page is drawn again when the field is left.
  if (!view.isEditingSettings()) view.render();
}

/** The lists, the groups, the talks and the texts to choose from; a file that cannot be read is named and left as it is. */
export async function loadLists(view: GradesView): Promise<void> {
  const root = view.store!.root;
  const loaded = await readLists(view.plugin.files, root);
  view.lists = loaded.lists;
  view.listProblems = loaded.problems;
  view.groups = await loadGroups(view.plugin.files, root);
  view.snippets = await loadTextList(view.plugin.files, root, SNIPPETS_FILE, text.snippets.start);
  view.topics = await loadTextList(view.plugin.files, root, TOPICS_FILE, text.talks.admin.start);
  view.talks = await loadTalks(view.plugin.files, root);
  await loadOpenTalk(view);
}

export function isEditingSettings(view: GradesView): boolean {
  const active = activeDocument.activeElement;
  return view.mode.kind === "admin" && isNodeOf(active, "HTMLElement") && view.contentEl.contains(active) && ["INPUT", "TEXTAREA"].includes(active.tagName) && active.closest(".classbinder-settings-panel") !== null;
}

/** The daily snapshot of the store; a failure is reported but does not stop the view. */
export async function backUpOncePerDay(view: GradesView): Promise<void> {
  try {
    await dailySnapshot(view.plugin.files, view.store!.root, today());
  } catch (error) {
    new Notice(text.backup.failed(error instanceof Error ? error.message : String(error)));
  }
}

async function loadSelectedCourse(view: GradesView): Promise<void> {
  const courses = view.store!.courses;
  const { lastClass, lastCourse, lastTerm } = view.plugin.settings;
  const terms = termsOf(courses);
  const term = terms.includes(lastTerm) ? lastTerm : currentTerm(terms, today());
  const className = classesOf(courses, term).includes(lastClass) ? lastClass : firstClassOf(courses, term, view.archivedClasses);
  const subjects = subjectsOf(courses, className, term);
  const course = subjects.find((c) => c.id === lastCourse) ?? subjects[0];
  view.data = course ? await loadCourse(view.plugin.files, view.store!, course.id) : null;
  if (course) await rememberCourse(view, course);
}

export async function rememberCourse(view: GradesView, course: Course): Promise<void> {
  const settings = view.plugin.settings;
  if (settings.lastClass === course.className && settings.lastCourse === course.id && settings.lastTerm === course.term) return;
  settings.lastTerm = course.term;
  settings.lastClass = course.className;
  settings.lastCourse = course.id;
  await view.plugin.saveData(settings);
}

export async function selectCourse(view: GradesView, course: Course | undefined): Promise<void> {
  if (!course || !view.store) return;
  view.selectedId = null;
  view.onlyHints = false;
  // Looking through the evaluations stays there; everything else leads to the table of the course.
  if (view.mode.kind !== "stats") view.mode = { kind: "table" };
  view.undoSteps = [];
  view.status = null;
  await rememberCourse(view, course);
  await view.reloadCourse();
}

export async function reloadCourse(view: GradesView): Promise<void> {
  try {
    view.data = await loadCourse(view.plugin.files, view.store!, view.plugin.settings.lastCourse);
    view.error = null;
  } catch (error) {
    if (!(error instanceof StoreError)) throw error;
    view.error = error.message;
  }
  view.render();
}
