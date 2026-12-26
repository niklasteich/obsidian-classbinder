/** Print and PDF of a tick list and of the make-up list: the same two buttons and the same export folder as the rest of the plugin. */
import { Notice } from "obsidian";
import { languageInUse, messages } from "../../src/core/index.js";
import { absoluteFolder, exportFolderFor, folderProblem } from "./export-folder.js";
import { FormModal, type FormField } from "./form-modal.js";
import { checklistHtml, makeupHtml, printedPeople, type MakeupPrintRow, type PrintPerson, type PrintWhat } from "./lists-html.js";
import { hasRemarks, type Checklist } from "./lists.js";
import { environment, printHtml, printPdf } from "./pdf-export.js";
import { defaultFolders } from "./settings-data.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const text = messages.plugin;
const t = messages.plugin.lists.print;
const UNSAFE = /[\\/:*?"<>|]/g;
const reasonOf = (error: unknown) => (error instanceof Error ? error.message.split("\n")[0]! : String(error));

interface Page {
  html: string;
  fileName: string;
}

interface Job {
  title: string;
  /** The fields above the folder field. */
  fields: FormField[];
  /** The page for the values, or the sentence that says why there is none. */
  build: (values: Record<string, string>) => Page | string;
  /** Folder below the export folder: school year and class. */
  term: string;
  className: string;
}

const folderField = (view: GradesView): FormField => ({
  key: "folder",
  label: text.printDialog.folder,
  description: text.printDialog.folderDescription,
  kind: "text",
  value: view.plugin.settings.exportFolder || defaultFolders(languageInUse()).export,
  placeholder: defaultFolders(languageInUse()).export,
  path: { chooseTitle: text.settings.exportFolderChooseTitle, clearTooltip: text.settings.pathClear },
});

function openDialog(view: GradesView, job: Job): void {
  const env = environment();
  if (!env) return void new Notice(text.pdf.desktopOnly);
  const vaultPath = (view.app.vault.adapter as { getBasePath?: () => string }).getBasePath?.() ?? "";
  const print = async (v: Record<string, string>) => {
    const page = job.build(v);
    if (typeof page === "string") return page;
    try {
      // A cancelled dialog is no error: the dialog of Classbinder stays open for another try.
      if ((await printHtml(page.html, { landscape: false })) === "cancelled") return "";
    } catch (error) {
      return text.printDialog.failed(reasonOf(error));
    }
    view.status = { message: text.printDialog.sent, canUndo: false };
    view.render();
    return null;
  };
  const save = async (v: Record<string, string>) => {
    const page = job.build(v);
    if (typeof page === "string") return page;
    const base = (v.folder ?? "").trim().replace(/\/+$/, "") || defaultFolders(languageInUse()).export;
    const problem = folderProblem(base);
    if (problem) return problem;
    const target = env.join(absoluteFolder(exportFolderFor(base, job.term, job.className), vaultPath, env.home), page.fileName);
    view.plugin.settings.exportFolder = base;
    await view.plugin.saveData(view.plugin.settings);
    try {
      await printPdf(env, page.html, target);
    } catch (error) {
      return text.pdf.failed(reasonOf(error));
    }
    const shown = vaultPath !== "" && target.startsWith(`${vaultPath}/`) ? target.slice(vaultPath.length + 1) : target;
    view.status = { message: t.written(shown), canUndo: false, reveal: target };
    view.render();
    return null;
  };
  new FormModal(view.app, job.title, [...job.fields, folderField(view)], text.printDialog.print, print, undefined, "printer", false, {
    second: { label: text.printDialog.save, icon: "file-down", run: save },
  }).open();
}

const fileName = (base: string, ...parts: string[]) => `${base} ${parts.join(" ")}.pdf`.replace(UNSAFE, "-");
const whats = (["empty", "filled", "open"] as const).map((w) => [w, t.whats[w]] as const);

/** The dialog for one tick list; `people` carry the label to print (a name, or a code when names are hidden). */
export function openListPrint(view: GradesView, list: Checklist, people: readonly PrintPerson[], hasNames: boolean): void {
  const fields: FormField[] = [
    { key: "what", label: t.what, description: (value) => t.whatDescriptions[value("what") as PrintWhat], kind: "select", value: "filled", options: whats },
    ...(hasNames
      ? [{ key: "display", label: t.display, description: t.displayDescription, kind: "select" as const, value: "names", options: [["names", t.names], ["ids", t.codes]] as const }]
      : []),
    ...(hasRemarks(list) ? [{ key: "remarks", label: t.remarks, description: t.remarksDescription, kind: "select" as const, value: "no", options: [["no", t.no], ["yes", t.yes]] as const, visibleWhen: (value: (key: string) => string) => value("what") === "filled" }] : []),
  ];
  openDialog(view, {
    title: t.title(list.name),
    fields,
    term: schoolTermOf(today()),
    className: list.className,
    build: (v) => {
      const what = v.what as PrintWhat;
      const shown = (v.display ?? "ids") === "ids" ? people.map((p) => ({ ...p, label: p.studentId })).sort((a, b) => a.label.localeCompare(b.label)) : [...people];
      if (printedPeople(list, shown, what).length === 0) return t.nothingToPrint;
      return { html: checklistHtml({ list, people: shown, what, withRemarks: v.remarks === "yes", language: languageInUse(), heading: list.name }), fileName: fileName(t.fileName, list.className, list.name) };
    },
  });
}

/** The dialog for the make-up list as shown: its rows are printed as they stand. */
/** The first term of the school year that `day` ("2027-01-15") is in: a school year starts in August. Lists belong to no term, only their export folder needs a year. */
export function schoolTermOf(day: string): string {
  const [year, month] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
  const start = month >= 8 ? year : year - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}-1`;
}

export function openMakeupPrint(view: GradesView, rows: readonly MakeupPrintRow[], scope: string, term: string, className: string): void {
  const heads = { who: text.lists.makeup.nameHeader, where: text.lists.makeup.whereHeader, what: text.lists.makeup.whatHeader, date: text.lists.makeup.dateHeader };
  openDialog(view, {
    title: t.makeupTitle(scope),
    fields: [{ key: "note", label: t.makeupHeading, description: scope, kind: "note", value: "" }],
    term,
    className,
    build: () => (rows.length === 0 ? t.nothingToPrint : { html: makeupHtml({ rows, heading: t.makeupHeading, scope, heads, language: languageInUse() }), fileName: fileName(t.makeupFileName, scope) }),
  });
}
