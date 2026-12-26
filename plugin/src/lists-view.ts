/** The tab "Notizen": the group "Listen" with its rows, and the page of one tick list. */
import { messages } from "../../src/core/index.js";
import { actionButton, backBar, group, groupNote, navRow, pageHead } from "./admin-rows.js";
import { ConfirmModal } from "./form-modal.js";
import { ListFormModal } from "./list-form.js";
import { checklistSchema, editChecklist, formatAmount, isDone, newChecklist, newListId, progressOf, setRemark, toggleDone, type Checklist, type ChecklistEdit, type Participant } from "./lists.js";
import { openListPrint } from "./lists-print.js";
import { listChange } from "./lists-store.js";
import { makeupRows } from "./makeup.js";
import { schoolYearOf } from "./notes.js";
import { byPerson, currentIds, labelOf, peopleOf } from "./lists-people.js";
import { selectField } from "./select-field.js";
import { openMakeupPage } from "./makeup-view.js";
import { today } from "./view-helpers.js";
import { renderStatus } from "./view-widgets.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.lists;

const listOf = (view: GradesView, id: string) => view.lists.find((l) => l.id === id);

function openList(view: GradesView, id: string): void {
  view.mode = { kind: "notes", page: { kind: "list", id } };
  view.listFilter = "all";
  view.status = null;
  view.render();
}

export function leaveListPage(view: GradesView): void {
  view.mode = { kind: "notes" };
  view.status = null;
  view.render();
}

/** The group "Listen": the make-up list on top while something is open, then the lists of the class and school year. */
export function renderListsGroup(view: GradesView, main: HTMLElement): void {
  const { className, term } = view.data!.course;
  const year = schoolYearOf(term);
  const own = view.lists.filter((l) => l.className === className && l.year === year);
  const active = own.filter((l) => !l.isArchived);
  const archived = own.filter((l) => l.isArchived);
  const open = makeupRows(view.makeupCourses, new Set(view.plugin.settings.closedTerms), today()).filter((r) => !view.dismissed.dismissed.includes(r.key));
  const box = group(main, t.group);
  if (open.length > 0) navRow(box, { name: t.makeup.row, desc: t.openCount(open.length), icon: "chevron-right", onOpen: () => openMakeupPage(view) });
  for (const list of active) listRow(view, box, list);
  if (active.length === 0 && open.length === 0) groupNote(box, t.none);
  if (archived.length > 0) {
    const details = box.createEl("details", { cls: "classbinder-archived-lists" });
    details.createEl("summary", { text: t.archivedGroup(archived.length) });
    for (const list of archived) listRow(view, details, list);
  }
  for (const problem of view.listProblems) groupNote(box, problem);
}

function listRow(view: GradesView, box: HTMLElement, list: Checklist): void {
  const progress = progressOf(list, peopleOf(view, list));
  navRow(box, { name: list.name, desc: progress.open === 0 ? t.allDone : t.openCount(progress.open), onOpen: () => openList(view, list.id) });
}

/** "New list": a form with the people of the class. */
export function createList(view: GradesView): void {
  const { className, term } = view.data!.course;
  const ids = currentIds(view, className);
  new ListFormModal(view.app, {
    list: null,
    people: ids.map((id) => [id, labelOf(view, id)] as const),
    excluded: new Set(),
    onSubmit: async (edit) => {
      const list = newChecklist({ id: newListId(Date.now(), Math.random()), name: edit.name, className, year: schoolYearOf(term), columns: edit.columns, excluded: edit.excluded });
      await view.write([listChange(view.store!.root, list.id, list)], t.page.created(list.name));
      return null;
    },
  }).open();
}

function editList(view: GradesView, list: Checklist): void {
  const ids = [...new Set([...currentIds(view, list.className), ...list.excluded])].sort(byPerson(view));
  new ListFormModal(view.app, {
    list,
    people: ids.map((id) => [id, labelOf(view, id)] as const),
    excluded: new Set(list.excluded),
    onSubmit: async (edit: ChecklistEdit, old) => {
      const next = checklistSchema.parse(editChecklist(old!, edit));
      await view.write([listChange(view.store!.root, list.id, next)], t.page.saved(next.name));
      return null;
    },
  }).open();
}

async function save(view: GradesView, list: Checklist, status: string): Promise<void> {
  await view.write([listChange(view.store!.root, list.id, list)], status);
}

function archiveList(view: GradesView, list: Checklist): void {
  const { isArchived: _was, ...rest } = list;
  const next: Checklist = list.isArchived ? rest : { ...list, isArchived: true };
  void save(view, next, list.isArchived ? t.page.unarchived(list.name) : t.page.archived(list.name)).then(() => leaveListPage(view));
}

function deleteList(view: GradesView, list: Checklist): void {
  new ConfirmModal(view.app, t.page.deleteTitle(list.name), [t.page.deleteBody], t.page.deleteConfirm, async () => {
    view.mode = { kind: "notes" };
    await view.write([listChange(view.store!.root, list.id, null)], t.page.deleted(list.name));
  }).open();
}

function printList(view: GradesView, list: Checklist): void {
  const people = peopleOf(view, list).map((p) => ({ studentId: p.studentId, label: labelOf(view, p.studentId), isCurrent: p.isCurrent }));
  openListPrint(view, list, people, view.plugin.settings.showNames && view.names.size > 0);
}

/** The page of one list: a table to tick, a filter and the count at the foot. */
export function renderListPage(view: GradesView, root: HTMLElement, id: string): void {
  const list = listOf(view, id);
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main classbinder-list-page" });
  if (!list) return leaveListPage(view);
  backBar(main, t.back, () => leaveListPage(view));
  const head = pageHead(main, list.name, `${list.className} · ${list.year.replace("-", "/")}`);
  const actions = head.createDiv({ cls: "classbinder-group-actions" });
  actionButton(actions, { label: t.page.edit, icon: "pencil", isPrimary: false, onClick: () => editList(view, list) });
  actionButton(actions, { label: t.page.print, icon: "printer", isPrimary: false, onClick: () => printList(view, list) });
  actionButton(actions, { label: list.isArchived ? t.page.unarchive : t.page.archive, icon: "archive", isPrimary: false, onClick: () => archiveList(view, list) });
  actionButton(actions, { label: t.page.delete, icon: "trash-2", isPrimary: false, onClick: () => deleteList(view, list) });
  const people = peopleOf(view, list);
  const bar = main.createDiv({ cls: "classbinder-toolbar" });
  selectField(bar.createDiv({ cls: "classbinder-choice" }), t.page.filterLabel, [["all", t.page.filterAll], ["open", t.page.filterOpen]], view.listFilter, (value) => {
    view.listFilter = value === "open" ? "open" : "all";
    view.render();
  });
  const shown = view.listFilter === "open" ? people.filter((p) => p.isCurrent && !isDone(list, p.studentId)) : people;
  if (shown.length === 0) main.createDiv({ cls: "classbinder-message", text: people.length === 0 ? t.page.empty : t.page.nobodyOpen });
  else drawTable(view, main, list, shown);
  const progress = progressOf(list, people);
  const foot = progress.cents ? t.page.footerMoney(formatAmount(progress.cents.done, messages.format.locale), formatAmount(progress.cents.total, messages.format.locale)) : t.page.footer(progress.done, progress.total);
  main.createEl("p", { cls: "classbinder-muted classbinder-notes-footer", text: progress.cents ? `${t.page.footer(progress.done, progress.total)} · ${foot}` : foot });
  renderStatus(view, root);
  restoreFocus(view, main);
}

function drawTable(view: GradesView, main: HTMLElement, list: Checklist, shown: Participant[]): void {
  const wrap = main.createDiv({ cls: "classbinder-list-scroll" });
  const table = wrap.createEl("table", { cls: "classbinder-list-table" });
  const header = table.createEl("thead").createEl("tr");
  header.createEl("th", { text: t.page.nameHeader, attr: { scope: "col" } });
  for (const c of list.columns) {
    const th = header.createEl("th", { cls: "classbinder-list-tick", attr: { scope: "col" } });
    th.createDiv({ text: c.name });
    if (c.amountCents !== undefined) th.createDiv({ cls: "classbinder-muted", text: formatAmount(c.amountCents, messages.format.locale) });
  }
  header.createEl("th", { text: t.page.remarkHeader, attr: { scope: "col" } });
  const body = table.createEl("tbody");
  for (const p of shown) {
    const who = labelOf(view, p.studentId);
    const row = body.createEl("tr", { cls: p.isCurrent ? "" : "is-left" });
    const name = row.createEl("th", { cls: "classbinder-list-name", attr: { scope: "row" } });
    name.createSpan({ text: who });
    if (!p.isCurrent) name.createSpan({ cls: "classbinder-muted", text: ` (${t.page.left})` });
    for (const c of list.columns) {
      const cell = row.createEl("td", { cls: "classbinder-list-tick" });
      const box = cell.createEl("input", { type: "checkbox", attr: { "aria-label": t.page.tickLabel(c.name, who), "data-key": `${p.studentId}|${c.id}` } });
      box.checked = list.done[p.studentId]?.includes(c.id) ?? false;
      box.addEventListener("change", () => {
        view.listFocus = `${p.studentId}|${c.id}`;
        const next = toggleDone(list, p.studentId, c.id);
        void save(view, next, (box.checked ? t.page.ticked : t.page.unticked)(c.name, who));
      });
    }
    const remark = row.createEl("td").createEl("input", { type: "text", value: list.remarks[p.studentId] ?? "", attr: { "aria-label": t.page.remarkLabel(who), maxlength: "200", "data-key": `${p.studentId}|remark` } });
    remark.addEventListener("change", () => {
      view.listFocus = null;
      void save(view, setRemark(list, p.studentId, remark.value), t.page.remarkSaved(who));
    });
  }
}

/** A tick saved redraws the page; the keyboard stays on the box that was used. */
function restoreFocus(view: GradesView, main: HTMLElement): void {
  const key = view.listFocus;
  view.listFocus = null;
  if (key === null) return;
  main.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}
