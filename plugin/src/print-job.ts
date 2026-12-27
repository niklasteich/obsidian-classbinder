/** The print dialog of the lists and the groups: the same two buttons and the same export folder as the rest of the plugin. */
import { Notice } from "obsidian";
import { languageInUse, messages } from "../../src/core/index.js";
import { absoluteFolder, exportFolderFor, folderProblem } from "./export-folder.js";
import { FormModal, type FormField } from "./form-modal.js";
import { environment, printHtml, printPdf } from "./pdf-export.js";
import { defaultFolders } from "./settings-data.js";
import type { GradesView } from "./view.js";

const text = messages.plugin;
const UNSAFE = /[\\/:*?"<>|]/g;
const reasonOf = (error: unknown) => (error instanceof Error ? error.message.split("\n")[0]! : String(error));

export interface Page {
  html: string;
  fileName: string;
}

export interface PrintJob {
  title: string;
  /** The fields above the folder field. */
  fields: FormField[];
  /** The page for the values, or the sentence that says why there is none. */
  build: (values: Record<string, string>) => Page | string;
  /** Folder below the export folder: school year and class. */
  term: string;
  className: string;
  /** The sentence of the status line after the PDF was saved. */
  written: (path: string) => string;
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

export function openPrintJob(view: GradesView, job: PrintJob): void {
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
    view.status = { message: job.written(shown), canUndo: false, reveal: target };
    view.render();
    return null;
  };
  new FormModal(view.app, job.title, [...job.fields, folderField(view)], text.printDialog.print, print, undefined, "printer", false, {
    second: { label: text.printDialog.save, icon: "file-down", run: save },
  }).open();
}

export const pdfName = (base: string, ...parts: string[]) => `${base} ${parts.join(" ")}.pdf`.replace(UNSAFE, "-");

/** The first term of the school year that `day` ("2027-01-15") is in: a school year starts in August. Lists belong to no term, only their export folder needs a year. */
export function schoolTermOf(day: string): string {
  const [year, month] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
  const start = month >= 8 ? year : year - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}-1`;
}
