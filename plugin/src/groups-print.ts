/** Print and PDF of the groups. */
import { languageInUse, messages } from "../../src/core/index.js";
import type { FormField } from "./form-modal.js";
import { hasPeople, type GroupSet } from "./groups.js";
import { groupsHtml, type GroupsPrintWhat } from "./groups-html.js";
import { labelOf } from "./lists-people.js";
import { openPrintJob, pdfName, schoolTermOf } from "./print-job.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.groups.print;
const shared = messages.plugin.lists.print;

export function openGroupsPrint(view: GradesView, set: GroupSet): void {
  const descriptions = set.kind === "jigsaw" ? t.jigsawDescriptions : t.whatDescriptions;
  const hasNames = view.plugin.settings.showNames && view.names.size > 0;
  const fields: FormField[] = [
    { key: "what", label: t.what, description: (value) => descriptions[value("what") as GroupsPrintWhat], kind: "select", value: "cards", options: (["tents", "cards", "overview"] as const).map((w) => [w, t.whats[w]] as const) },
    ...(hasNames ? [{ key: "display", label: shared.display, kind: "select" as const, value: "names", options: [["names", shared.names], ["ids", shared.codes]] as const }] : []),
  ];
  openPrintJob(view, {
    title: t.title(set.name),
    fields,
    term: schoolTermOf(today()),
    className: set.className,
    written: t.written,
    build: (v) => {
      if (!hasPeople(set)) return t.nothingToPrint;
      const label = v.display === "names" ? (id: string) => labelOf(view, id) : (id: string) => id;
      const what = v.what as GroupsPrintWhat;
      return { html: groupsHtml({ set, what, labelOf: label, language: languageInUse() }), fileName: pdfName(t.fileName, set.className, set.name, t.whats[what]) };
    },
  });
}
