/** The group "Nachschreiben" in the tab "Listen": who still has to make up a written or partial assessment; worked out from the entries. */
import { messages } from "../../src/core/index.js";
import { group, groupNote } from "./admin-rows.js";
import { labelOf } from "./lists-people.js";
import { openMakeupPrint, schoolTermOf } from "./lists-print.js";
import { makeupRows, setDismissed, type MakeupRow } from "./makeup.js";
import { makeupPath } from "./makeup-store.js";
import { Notice } from "obsidian";
import { startAssessment } from "./view-assessment.js";
import { json, shortDate, today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.lists.makeup;

/** The rows of the class filter (null: all classes), split into open and fallen away. */
export function shownRows(view: GradesView, className: string | null): { open: MakeupRow[]; away: MakeupRow[] } {
  const all = makeupRows(view.makeupCourses, new Set(view.plugin.settings.closedTerms), today()).filter((r) => className === null || r.className === className);
  const gone = new Set(view.dismissed.dismissed);
  return { open: all.filter((r) => !gone.has(r.key)), away: all.filter((r) => gone.has(r.key)) };
}

const whenOf = (row: MakeupRow) => (row.date === null ? t.undated : shortDate(row.date));

async function dismiss(view: GradesView, row: MakeupRow, on: boolean): Promise<void> {
  const next = setDismissed(view.dismissed, row.key, on);
  const who = labelOf(view, row.studentId);
  await view.write([{ path: makeupPath(view.store!.root), content: json(next) }], on ? t.dismissedStatus(who) : t.restoredStatus(who));
}

/** Opens the entry of that assessment ("SL 2") in the course of the row, at the student: the result lands in this assessment, not in another one of the category. */
async function enter(view: GradesView, row: MakeupRow): Promise<void> {
  const course = view.store!.courses.courses.find((c) => c.id === row.courseId);
  if (!course) return void new Notice(t.openCourseFailed);
  await view.selectCourse(course);
  startAssessment(view, row.categoryId, row.studentId, row.label);
}

function drawRows(view: GradesView, box: HTMLElement, rows: readonly MakeupRow[], isAway: boolean): void {
  const table = box.createEl("table", { cls: "classbinder-list-table classbinder-makeup-table" });
  table.createEl("caption", { cls: "classbinder-sr-only", text: t.group });
  const header = table.createEl("thead").createEl("tr");
  for (const name of [t.nameHeader, t.whereHeader, t.whatHeader, t.dateHeader]) header.createEl("th", { text: name, attr: { scope: "col" } });
  header.createEl("th");
  const body = table.createEl("tbody");
  for (const row of rows) {
    const who = labelOf(view, row.studentId);
    const tr = body.createEl("tr");
    tr.createEl("th", { text: who, attr: { scope: "row" } });
    tr.createEl("td", { text: t.where(row.className, row.subject) });
    tr.createEl("td", { text: row.label });
    tr.createEl("td", { text: whenOf(row) });
    const actions = tr.createEl("td", { cls: "classbinder-makeup-actions" });
    const what = `${row.label} ${whenOf(row)}`;
    if (isAway) {
      actions.createEl("button", { text: t.restore, attr: { type: "button" } }).addEventListener("click", () => void dismiss(view, row, false));
      continue;
    }
    const enterButton = actions.createEl("button", { cls: "mod-cta", text: t.enter, attr: { type: "button", "aria-label": t.enterFor(who, what) } });
    enterButton.addEventListener("click", () => void enter(view, row));
    const away = actions.createEl("button", { text: t.dismiss, attr: { type: "button", "aria-label": t.dismissFor(who, what) } });
    away.addEventListener("click", () => void dismiss(view, row, true));
  }
}

/** The group, only while something is open or has fallen away; `scope` names the class filter for the print. */
export function renderMakeupGroup(view: GradesView, main: HTMLElement, className: string | null, scope: string): void {
  const { open, away } = shownRows(view, className);
  if (open.length === 0 && away.length === 0) return;
  const printRows = () => open.map((r) => ({ who: labelOf(view, r.studentId), where: t.where(r.className, r.subject), what: r.label, date: whenOf(r) }));
  const box = group(main, t.group, { label: messages.plugin.lists.page.print, icon: "printer", isPrimary: false, onClick: () => openMakeupPrint(view, printRows(), scope, schoolTermOf(today()), scope) });
  groupNote(box, t.description);
  if (open.length > 0) drawRows(view, box.createDiv({ cls: "classbinder-list-scroll is-plain" }), open, false);
  if (away.length > 0) {
    const details = box.createEl("details", { cls: "classbinder-archived-lists" });
    details.createEl("summary", { text: t.dismissedGroup(away.length) });
    drawRows(view, details, away, true);
  }
}
