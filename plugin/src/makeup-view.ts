/** The page "Nachschreiben": who still has to make up a written or partial assessment; worked out from the entries. */
import { messages } from "../../src/core/index.js";
import { actionButton, backBar, pageHead } from "./admin-rows.js";
import { labelOf } from "./lists-people.js";
import { openMakeupPrint } from "./lists-print.js";
import { makeupRows, setDismissed, type MakeupRow } from "./makeup.js";
import { makeupPath } from "./makeup-store.js";
import { schoolYearOf } from "./notes.js";
import { selectField } from "./select-field.js";
import { editCell } from "./view-details.js";
import { json, shortDate, today } from "./view-helpers.js";
import { renderStatus } from "./view-widgets.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.lists.makeup;

export function openMakeupPage(view: GradesView): void {
  view.mode = { kind: "notes", page: { kind: "makeup" } };
  view.status = null;
  view.render();
}

const leave = (view: GradesView) => {
  view.mode = { kind: "notes" };
  view.status = null;
  view.render();
};

/** The rows of the scope, split into open and fallen away. */
export function shownRows(view: GradesView): { open: MakeupRow[]; away: MakeupRow[] } {
  const className = view.data!.course.className;
  const all = makeupRows(view.makeupCourses, new Set(view.plugin.settings.closedTerms), today()).filter((r) => view.makeupScope === "all" || r.className === className);
  const gone = new Set(view.dismissed.dismissed);
  return { open: all.filter((r) => !gone.has(r.key)), away: all.filter((r) => gone.has(r.key)) };
}

const whenOf = (row: MakeupRow) => (row.date === null ? t.undated : shortDate(row.date));

async function dismiss(view: GradesView, row: MakeupRow, on: boolean): Promise<void> {
  const next = setDismissed(view.dismissed, row.key, on);
  const who = labelOf(view, row.studentId);
  await view.write([{ path: makeupPath(view.store!.root), content: json(next) }], on ? t.dismissedStatus(who) : t.restoredStatus(who));
}

/** Opens the dialog of the grade for this person and assessment; the row is gone once a result stands. */
async function enter(view: GradesView, row: MakeupRow): Promise<void> {
  const course = view.store!.courses.courses.find((c) => c.id === row.courseId);
  await view.selectCourse(course);
  const table = view.table();
  const tableRow = table?.rows.find((r) => r.studentId === row.studentId);
  const column = table?.columns.find((c) => c.id === row.categoryId);
  if (!tableRow || !column) return void (view.status = { message: t.openCourseFailed, canUndo: false }, view.render());
  editCell(view, tableRow, column);
}

function drawRows(view: GradesView, box: HTMLElement, rows: readonly MakeupRow[], isAway: boolean): void {
  const table = box.createEl("table", { cls: "classbinder-list-table classbinder-makeup-table" });
  const header = table.createEl("thead").createEl("tr");
  for (const name of [t.nameHeader, t.whereHeader, t.whatHeader, t.dateHeader]) header.createEl("th", { text: name, attr: { scope: "col" } });
  header.createEl("th", { cls: "classbinder-sr-only", text: "" });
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

export function renderMakeupPage(view: GradesView, root: HTMLElement): void {
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main classbinder-list-page" });
  backBar(main, messages.plugin.lists.back, () => leave(view));
  const head = pageHead(main, t.title, t.description);
  const className = view.data!.course.className;
  const { open, away } = shownRows(view);
  const scopeLabel = view.makeupScope === "all" ? t.scopeAll : t.scopeClass(className);
  const actions = head.createDiv({ cls: "classbinder-group-actions" });
  actionButton(actions, {
    label: messages.plugin.lists.page.print,
    icon: "printer",
    isPrimary: false,
    onClick: () => openMakeupPrint(view, open.map((r) => ({ who: labelOf(view, r.studentId), where: t.where(r.className, r.subject), what: r.label, date: whenOf(r) })), scopeLabel, `${schoolYearOf(view.data!.course.term).replace("-", "/")}-1`, className),
  });
  const bar = main.createDiv({ cls: "classbinder-toolbar" });
  selectField(bar.createDiv({ cls: "classbinder-choice" }), t.scopeLabel, [["class", t.scopeClass(className)], ["all", t.scopeAll]], view.makeupScope, (value) => {
    view.makeupScope = value === "all" ? "all" : "class";
    view.render();
  });
  if (open.length === 0) main.createDiv({ cls: "classbinder-message", text: t.empty });
  else drawRows(view, main.createDiv({ cls: "classbinder-list-scroll" }), open, false);
  if (away.length > 0) {
    const details = main.createEl("details", { cls: "classbinder-archived-lists" });
    details.createEl("summary", { text: t.dismissedGroup(away.length) });
    drawRows(view, details, away, true);
  }
  renderStatus(view, root);
}
