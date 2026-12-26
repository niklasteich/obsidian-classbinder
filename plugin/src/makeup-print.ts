/** The make-up list in the print dialog of the grades: who is open (class or all classes), who stays on the sheet, and the page. */
import { languageInUse, messages } from "../../src/core/index.js";
import type { FormField } from "./form-modal.js";
import { makeupHtml } from "./lists-html.js";
import { makeupRows, type MakeupCourse, type MakeupRow } from "./makeup.js";
import { shortDate } from "./view-helpers.js";

const t = messages.plugin.printDialog.makeup;
const collator = new Intl.Collator("de");

/** What the choice needs from the open grades view. */
export interface MakeupSource {
  courses: readonly MakeupCourse[];
  closedTerms: ReadonlySet<string>;
  today: string;
  /** The class of the open course: the default scope. */
  className: string;
  /** A person as the dialog shows them (the screen setting: a name, or the code while names are hidden). */
  shown: (studentId: string) => string;
  /** The order of the names (sort keys), else the codes. */
  sortKey: (studentId: string) => string;
}

export interface MakeupPage {
  html: string;
  fileName: string;
  written: (path: string) => string;
  /** The folder below the export folder is named after this instead of the open class, for "all classes". */
  folderClass?: string;
}

const whenOf = (row: MakeupRow) => (row.date === null ? t.undated : shortDate(row.date));

/** The open rows of the scope ("class": the class of the open course, "all": every class), by class, subject, date and person. */
export function openRows(src: MakeupSource, scope: string): MakeupRow[] {
  const rows = makeupRows(src.courses, src.closedTerms, src.today).filter((r) => scope === "all" || r.className === src.className);
  return rows.sort((a, b) => collator.compare(a.className, b.className) || collator.compare(a.subject, b.subject) || (a.date ?? "").localeCompare(b.date ?? "") || collator.compare(src.sortKey(a.studentId), src.sortKey(b.studentId)));
}

const SCOPES = ["class", "all"] as const;
const fieldOf = (scope: (typeof SCOPES)[number]) => (scope === "class" ? "makeupClass" : "makeupAll");

/** Whether the choice has anybody to print (before anybody is unticked): else the dialog has nothing to offer. */
export const hasOpenRows = (src: MakeupSource, scope: string) => openRows(src, scope).length > 0;

/** The fields shown with the choice "make-up list": the scope, the hint when nobody is open, and one list of people per scope, all ticked. */
export function makeupFields(src: MakeupSource): FormField[] {
  const show = (scope: string) => (value: (key: string) => string) => value("what") === "makeup" && value("makeupScope") === scope;
  return [
    {
      key: "makeupScope",
      label: t.scope,
      kind: "select",
      value: "class",
      options: [["class", src.className], ["all", t.allClasses]],
      showWhen: { key: "what", value: "makeup" },
    },
    { key: "makeupNote", label: "", kind: "note", value: "", description: t.nothingOpen, visibleWhen: (value) => value("what") === "makeup" && !hasOpenRows(src, value("makeupScope")) },
    ...SCOPES.map((scope): FormField => {
      const rows = openRows(src, scope);
      return {
        key: fieldOf(scope),
        label: t.people,
        description: t.peopleDescription,
        kind: "checklist",
        scroll: true,
        value: rows.map((r) => r.key).join("\n"),
        options: rows.map((r) => [r.key, t.row(src.shown(r.studentId), r.className, r.subject, r.label, whenOf(r))] as const),
        visibleWhen: (value) => show(scope)(value) && rows.length > 0,
      };
    }),
  ];
}

/** The page for the people still ticked, or the sentence that says why there is none. `label` gives a person's name or code as printed. */
export function makeupPage(src: MakeupSource, values: Record<string, string>, label: (studentId: string) => string): MakeupPage | string {
  const scope = values.makeupScope === "all" ? "all" : "class";
  const rows = openRows(src, scope);
  if (rows.length === 0) return t.nothingOpen;
  const chosen = new Set((values[fieldOf(scope)] ?? "").split("\n").filter(Boolean));
  const printed = rows.filter((r) => chosen.has(r.key));
  if (printed.length === 0) return t.noneChosen;
  const heads = { who: t.nameHeader, where: t.whereHeader, what: t.whatHeader, date: t.dateHeader };
  const scopeName = scope === "all" ? t.allClasses : src.className;
  const lines = printed.map((r) => ({ who: label(r.studentId), where: t.where(r.className, r.subject), what: r.label, date: whenOf(r) }));
  return {
    html: makeupHtml({ rows: lines, heading: t.heading, scope: scopeName, heads, language: languageInUse() }),
    fileName: `${t.fileName} ${scopeName}.pdf`.replace(/[\\/:*?"<>|]/g, "-"),
    written: t.written,
    ...(scope === "all" ? { folderClass: t.allClasses } : {}),
  };
}
