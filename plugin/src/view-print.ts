import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import type { DataSheet } from "./data-sheet.js";
import type { GradesView } from "./view.js";
import { conversationData, type ConversationData } from "./conversation.js";
import { loadMakeupCourses } from "./makeup-store.js";
import { openPrintDialog, previewSheet, type ExportHost, type PrintWhat } from "./view-export.js";

/** One student, or every student of the course when studentId is null; one A4 page each. */
/** The open course for the conversation view; names only while they are shown here. */
function exportHost(view: GradesView): ExportHost {
  const host: ExportHost = {
    app: view.app,
    settings: view.plugin.settings,
    // Replaced by getters below: the host always sees the store and course that are open now.
    store: view.store,
    data: view.data,
    names: view.officialNames,
    nicknamedNames: view.names,
    sortKeys: view.sortKeys,
    makeupCourses: view.makeupCourses,
    table: () => view.table(),
    isClosed: () => view.isReadOnly,
    courseName: () => view.courseName(),
    lessonCategoryId: () => view.lessonCategory()?.id,
    saveSettings: () => view.plugin.saveData(view.plugin.settings),
    report: (status) => {
      view.status = status;
      view.render();
    },
  };
  Object.defineProperties(host, { store: { get: () => view.store, enumerable: true }, data: { get: () => view.data, enumerable: true } });
  return host;
}

/** The one dialog for paper and PDF, with the choice the entry point stands for. */
export function openPrint(view: GradesView, what: PrintWhat, studentId: string | null = null): void {
  void (async () => {
    // The make-up list is worked out from the entries of every open course; a store that cannot be read is said in a notice and leaves the other printouts alone.
    if (view.store && studentId === null) {
      view.makeupCourses = await loadMakeupCourses(view.plugin.files, view.store, new Set(view.plugin.settings.closedTerms), view.archivedClasses).catch((error: unknown) => {
        // An empty list would read as "nobody is open": say that the files could not be read instead.
        new Notice(messages.plugin.printDialog.makeup.unreadable(error instanceof Error ? error.message.split("\n")[0]! : String(error)));
        return [];
      });
    }
    openPrintDialog(exportHost(view), what, studentId);
  })();
}

export function exportDataSheets(view: GradesView, studentId: string | null): void {
  openPrint(view, "sheets", studentId);
}

export function previewDataSheet(view: GradesView): DataSheet | null {
  return previewSheet(exportHost(view));
}

export function conversation(view: GradesView): ConversationData | null {
  if (!view.store || !view.data) return null;
  return conversationData(view.store, view.data, view.names, view.plugin.settings.showNames);
}
