/** The tab "Listen": tick lists per class, the make-up list, and the page of one list. */
import { Notice } from "obsidian";
import { languageInUse, messages } from "../../src/core/index.js";
import { systemDialog } from "./admin-keys.js";
import { actionButton, backBar, group, groupNote, navRow, pageHead } from "./admin-rows.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
import { ListFormModal } from "./list-form.js";
import { checklistSchema, columnTotals, editChecklist, excludePerson, formatAmount, hasRemarks, isDone, newChecklist, newListId, progressOf, setRemark, toggleDone, type Checklist, type ChecklistEdit, type Participant } from "./lists.js";
import { listCsv } from "./lists-csv.js";
import { byPerson, currentIds, labelOf, peopleOf } from "./lists-people.js";
import { openListPrint } from "./lists-print.js";
import { listChange } from "./lists-store.js";
import { loadMakeupCourses } from "./makeup-store.js";
import { renderMakeupGroup } from "./makeup-view.js";
import { loadClasses } from "./store.js";
import { selectField } from "./select-field.js";
import { setIcon } from "obsidian";
import { renderStatus, button } from "./view-widgets.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.lists;
const ALL = "*";

/** Opens the tab: the lists, the make-up courses and the classes with their people are read again. */
export async function startLists(view: GradesView): Promise<void> {
  if (view.store) {
    view.notesClasses = await loadClasses(view.plugin.files, view.store.root, view.store.courses);
    await view.loadLists();
    view.makeupCourses = await loadMakeupCourses(view.plugin.files, view.store, new Set(view.plugin.settings.closedTerms), view.archivedClasses);
  }
  view.mode = { kind: "lists" };
  view.status = null;
  view.render();
}

export function leaveListPage(view: GradesView): void {
  view.mode = { kind: "lists" };
  view.status = null;
  view.render();
}

const classNames = (view: GradesView): string[] => {
  const names = new Set(view.notesClasses.filter((c) => !view.archivedClasses.has(c.name)).map((c) => c.name));
  for (const l of view.lists) names.add(l.className);
  return [...names].sort((a, b) => a.localeCompare(b, "de"));
};

/** The chosen class, or ALL; the class of the grades until a choice is made. */
function filterOf(view: GradesView): string {
  const names = classNames(view);
  const wanted = view.listsClass ?? view.data?.course.className ?? ALL;
  return wanted === ALL || names.includes(wanted) ? wanted : ALL;
}

export function renderListsSection(view: GradesView, root: HTMLElement): void {
  const id = view.mode.kind === "lists" ? view.mode.listId : undefined;
  if (id !== undefined) return renderListPage(view, root, id);
  const filter = filterOf(view);
  const names = classNames(view);
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  selectField(bar.createDiv({ cls: "classbinder-choice" }), t.classLabel, [...names.map((n): [string, string] => [n, n]), [ALL, t.allClasses]], filter, (value) => {
    view.listsClass = value;
    view.render();
  });
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main" });
  const className = filter === ALL ? null : filter;
  renderMakeupGroup(view, main, className, className ?? t.allClasses);
  renderListsGroup(view, main, className);
  renderStatus(view, root);
}

function renderListsGroup(view: GradesView, main: HTMLElement, className: string | null): void {
  const own = view.lists.filter((l) => className === null || l.className === className);
  const box = group(main, t.group, { label: t.add, icon: "plus", isPrimary: true, onClick: () => addList(view, className) });
  const active = own.filter((l) => !l.isArchived);
  const archived = own.filter((l) => l.isArchived);
  if (active.length === 0) groupNote(box, t.none);
  for (const list of active) listRow(view, box, list, className === null);
  if (archived.length > 0) {
    const details = box.createEl("details", { cls: "classbinder-archived-lists" });
    details.createEl("summary", { text: t.archivedGroup(archived.length) });
    for (const list of archived) listRow(view, details, list, className === null);
  }
  for (const problem of view.listProblems) groupNote(box, problem);
}

function listRow(view: GradesView, box: HTMLElement, list: Checklist, showClass: boolean): void {
  const progress = progressOf(list, peopleOf(view, list));
  const state = progress.open === 0 ? t.allDone : t.openCount(progress.open);
  navRow(box, {
    name: list.name,
    desc: showClass ? `${t.rowClass(list.className)} · ${state}` : state,
    onOpen: () => openList(view, list.id),
    extras: (control) => {
      const bin = control.createEl("button", { cls: "clickable-icon classbinder-row-extra", attr: { type: "button", "aria-label": t.rowDelete(list.name) } });
      setIcon(bin, "trash-2");
      bin.addEventListener("click", () => deleteList(view, list));
    },
  });
}

function openList(view: GradesView, id: string): void {
  view.mode = { kind: "lists", listId: id };
  view.listFilter = "all";
  view.status = null;
  view.render();
}

/** With one class chosen the list belongs to it; with all classes the class is asked first. */
function addList(view: GradesView, className: string | null): void {
  if (className !== null) return createList(view, className);
  const names = classNames(view);
  if (names.length === 0) return void new Notice(t.noClasses);
  const fields = [{ key: "class", label: t.chooseClass.label, kind: "select" as const, value: view.data?.course.className ?? names[0]!, options: names.map((n) => [n, n] as const) }];
  new FormModal(view.app, t.chooseClass.title, fields, t.chooseClass.create, async (v) => {
    // The form closes first; the next dialog opens after it.
    window.setTimeout(() => createList(view, v.class ?? names[0]!));
    return null;
  }).open();
}

export function createList(view: GradesView, className: string): void {
  const ids = currentIds(view, className);
  new ListFormModal(view.app, {
    list: null,
    people: ids.map((id) => [id, labelOf(view, id)] as const),
    excluded: new Set(),
    onSubmit: async (edit) => {
      const list = newChecklist({ id: newListId(Date.now(), Math.random()), name: edit.name, className, hasRemarks: edit.hasRemarks, columns: edit.columns, excluded: edit.excluded });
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
    if (view.mode.kind === "lists") view.mode = { kind: "lists" };
    await view.write([listChange(view.store!.root, list.id, null)], t.page.deleted(list.name));
  }).open();
}

const printPeople = (view: GradesView, list: Checklist) => peopleOf(view, list).map((p) => ({ studentId: p.studentId, label: labelOf(view, p.studentId), isCurrent: p.isCurrent }));
const namesShown = (view: GradesView) => view.plugin.settings.showNames && view.names.size > 0;

async function exportCsv(view: GradesView, list: Checklist): Promise<void> {
  const dialog = systemDialog();
  if (!dialog) return void new Notice(t.page.csvDesktopOnly);
  const path = dialog.showSaveDialogSync({ title: t.csv.dialogTitle(list.name), defaultPath: t.csv.fileName(list.name.replace(/[\\/:*?"<>|]/g, "-")), filters: [{ name: "CSV", extensions: ["csv"] }] });
  if (!path) return;
  await view.plugin.files.write(path, listCsv({ list, people: printPeople(view, list), showNames: namesShown(view), language: languageInUse() }));
  new Notice(t.page.csvDone(path));
}

/** The page of one list: a table to tick, with the totals as its last row. */
function renderListPage(view: GradesView, root: HTMLElement, id: string): void {
  const list = view.lists.find((l) => l.id === id);
  if (!list) return leaveListPage(view);
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main classbinder-list-page" });
  backBar(main, t.back, () => leaveListPage(view));
  const head = pageHead(main, list.name, list.className);
  const actions = head.createDiv({ cls: "classbinder-group-actions" });
  selectField(actions, t.page.filterLabel, [["all", t.page.filterAll], ["open", t.page.filterOpen]], view.listFilter, (value) => {
    view.listFilter = value === "open" ? "open" : "all";
    view.render();
  });
  actionButton(actions, { label: t.page.edit, icon: "pencil", isPrimary: false, onClick: () => editList(view, list) });
  const icon = (label: string, name: string, onClick: () => void) => button(view, actions, { label, icon: name, square: true, tooltip: label, onClick });
  icon(t.page.print, "printer", () => openListPrint(view, list, printPeople(view, list), namesShown(view)));
  icon(t.page.exportCsv, "download", () => void exportCsv(view, list));
  icon(list.isArchived ? t.page.unarchive : t.page.archive, "archive", () => archiveList(view, list));
  icon(t.page.delete, "trash-2", () => deleteList(view, list));
  const people = peopleOf(view, list);
  const shown = view.listFilter === "open" ? people.filter((p) => p.isCurrent && !isDone(list, p.studentId)) : people;
  if (shown.length === 0) main.createDiv({ cls: "classbinder-message", text: people.length === 0 ? t.page.empty : t.page.nobodyOpen });
  else drawTable(view, main, list, shown, people);
  renderStatus(view, root);
  restoreFocus(view, main);
}

function drawTable(view: GradesView, main: HTMLElement, list: Checklist, shown: Participant[], all: Participant[]): void {
  const remarks = hasRemarks(list);
  const wrap = main.createDiv({ cls: "classbinder-list-scroll" });
  const table = wrap.createEl("table", { cls: "classbinder-list-table" });
  table.createEl("caption", { cls: "classbinder-sr-only", text: list.name });
  const header = table.createEl("thead").createEl("tr");
  header.createEl("th", { text: t.page.nameHeader, attr: { scope: "col" } });
  for (const c of list.columns) {
    const th = header.createEl("th", { cls: "classbinder-list-tick", attr: { scope: "col" } });
    th.createDiv({ text: c.name });
    if (c.amountCents !== undefined) th.createDiv({ cls: "classbinder-muted", text: formatAmount(c.amountCents, messages.format.locale) });
  }
  if (remarks) header.createEl("th", { text: t.page.remarkHeader, attr: { scope: "col" } });
  header.createEl("th", { cls: "classbinder-sr-only", text: "" });
  const body = table.createEl("tbody");
  for (const p of shown) drawRow(view, body, list, p, remarks);
  const foot = table.createEl("tfoot").createEl("tr");
  foot.createEl("th", { text: t.page.total, attr: { scope: "row" } });
  for (const c of columnTotals(list, all)) {
    const cell = foot.createEl("td", { cls: "classbinder-list-tick" });
    cell.createDiv({ text: t.page.count(c.done, c.total) });
    if (c.cents) cell.createDiv({ cls: "classbinder-muted", text: t.page.count(formatAmount(c.cents.done, messages.format.locale), formatAmount(c.cents.total, messages.format.locale)) });
  }
  foot.createEl("td", { attr: { colspan: String(remarks ? 2 : 1) } });
}

function drawRow(view: GradesView, body: HTMLElement, list: Checklist, p: Participant, remarks: boolean): void {
  const who = labelOf(view, p.studentId);
  const done = p.isCurrent && isDone(list, p.studentId);
  const row = body.createEl("tr", { cls: [done ? "is-done" : "", p.isCurrent ? "" : "is-left"].filter(Boolean).join(" ") });
  const name = row.createEl("th", { cls: "classbinder-list-name", attr: { scope: "row" } });
  if (done) {
    setIcon(name.createSpan({ cls: "classbinder-list-done-icon", attr: { "aria-hidden": "true" } }), "check-circle-2");
    name.createSpan({ cls: "classbinder-sr-only", text: `${t.page.rowDone}: ` });
  }
  name.createSpan({ text: who });
  if (!p.isCurrent) name.createSpan({ cls: "classbinder-muted", text: ` (${t.page.left})` });
  for (const c of list.columns) {
    const box = row.createEl("td", { cls: "classbinder-list-tick" }).createEl("input", { type: "checkbox", attr: { "aria-label": t.page.tickLabel(c.name, who), "data-key": `${p.studentId}|${c.id}` } });
    box.checked = list.done[p.studentId]?.includes(c.id) ?? false;
    box.addEventListener("change", () => {
      view.listFocus = `${p.studentId}|${c.id}`;
      void save(view, toggleDone(list, p.studentId, c.id), (box.checked ? t.page.ticked : t.page.unticked)(c.name, who));
    });
  }
  if (remarks) {
    const remark = row.createEl("td").createEl("input", { type: "text", value: list.remarks[p.studentId] ?? "", attr: { "aria-label": t.page.remarkLabel(who), maxlength: "200" } });
    remark.addEventListener("change", () => {
      view.listFocus = null;
      void save(view, setRemark(list, p.studentId, remark.value), t.page.remarkSaved(who));
    });
  }
  const bin = row.createEl("td", { cls: "classbinder-list-remove" }).createEl("button", { cls: "clickable-icon", attr: { type: "button", "aria-label": t.page.removePerson(who) } });
  setIcon(bin, "trash-2");
  bin.addEventListener("click", () => void save(view, excludePerson(list, p.studentId), t.page.personRemoved(who)));
}

/** A tick saved redraws the page; the keyboard stays on the box that was used. */
function restoreFocus(view: GradesView, main: HTMLElement): void {
  const key = view.listFocus;
  view.listFocus = null;
  if (key === null) return;
  main.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

