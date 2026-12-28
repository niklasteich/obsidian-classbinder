/** Print and PDF of the groups. */
import { languageInUse, messages } from "../../src/core/index.js";
import { firstNamesOf } from "./first-names.js";
import type { FormField } from "./form-modal.js";
import { hasPeople, type GroupSet } from "./groups.js";
import { sidesOf } from "./jigsaw.js";
import { groupsHtml, type GroupsPrintWhat } from "./groups-html.js";
import { currentIds, labelOf } from "./lists-people.js";
import { openPrintJob, pdfName, schoolTermOf } from "./print-job.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const { print: t, sides } = messages.plugin.groups;
const BOTH = "both";
const WITH_LAST_NAMES = "lastNames";
const shared = messages.plugin.lists.print;

export function openGroupsPrint(view: GradesView, set: GroupSet): void {
  const hasNames = view.plugin.settings.showNames && view.names.size > 0;
  const isJigsaw = set.kind === "jigsaw";
  const fields: FormField[] = [
    ...(isJigsaw ? [{ key: "sides", label: t.sides, kind: "select" as const, value: BOTH, options: [...sidesOf(set).map((side) => [side, sides[side]] as const), [BOTH, t.both] as const] }] : []),
    { key: "what", label: t.what, description: (value) => (isJigsaw ? t.jigsawDescriptions : t.whatDescriptions)[value("what") as GroupsPrintWhat], kind: "select", value: "tents", options: (["tents", "cards", "overview"] as const).map((w) => [w, t.whats[w]] as const) },
    ...(hasNames ? [{ key: "display", label: shared.display, kind: "select" as const, value: "names", options: [["names", shared.names], ["ids", shared.codes]] as const }, { key: "lastNames", label: t.lastNames, kind: "checklist" as const, value: WITH_LAST_NAMES, options: [[WITH_LAST_NAMES, t.lastNamesOption]] as const, showWhen: { key: "display", value: "names" } }] : []),
  ];
  openPrintJob(view, {
    title: t.title(set.name),
    fields,
    term: schoolTermOf(today()),
    className: set.className,
    written: t.written,
    build: (v) => {
      if (!hasPeople(set)) return t.nothingToPrint;
      const label = v.display !== "names" ? (id: string) => id : v.lastNames === WITH_LAST_NAMES ? (id: string) => labelOf(view, id) : firstNamesOf(view, [...new Set([...currentIds(view, set.className), ...set.groups.flatMap((g) => g.members)])]);
      const what = v.what as GroupsPrintWhat;
      const chosen = sidesOf(set).filter((side) => v.sides === BOTH || v.sides === side);
      const kind = isJigsaw && chosen.length === 1 ? [sides[chosen[0]!]] : [];
      return { html: groupsHtml({ set, what, sides: chosen, labelOf: label, language: languageInUse() }), fileName: pdfName(t.fileName, set.className, set.name, t.whats[what], ...kind) };
    },
  });
}
