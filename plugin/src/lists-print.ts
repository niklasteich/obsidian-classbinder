/** Print and PDF of a tick list. */
import { languageInUse, messages } from "../../src/core/index.js";
import type { FormField } from "./form-modal.js";
import { checklistHtml, printedPeople, type PrintPerson, type PrintWhat } from "./lists-html.js";
import { hasRemarks, type Checklist } from "./lists.js";
import { openPrintJob, pdfName, schoolTermOf } from "./print-job.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.lists.print;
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
  openPrintJob(view, {
    title: t.title(list.name),
    fields,
    term: schoolTermOf(today()),
    className: list.className,
    written: t.written,
    build: (v) => {
      const what = v.what as PrintWhat;
      const shown = (v.display ?? "ids") === "ids" ? people.map((p) => ({ ...p, label: p.studentId })).sort((a, b) => a.label.localeCompare(b.label)) : [...people];
      if (printedPeople(list, shown, what).length === 0) return t.nothingToPrint;
      return { html: checklistHtml({ list, people: shown, what, withRemarks: v.remarks === "yes", language: languageInUse(), heading: list.name }), fileName: pdfName(t.fileName, list.className, list.name) };
    },
  });
}
