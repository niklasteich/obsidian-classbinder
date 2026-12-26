/** The tab "Listen": tick lists per class, and the page of one list. */
import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { actionButton, backBar, group, groupNote, navRow, pageHead } from "./admin-rows.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
import { ListFormModal } from "./list-form.js";
import { checklistSchema, columnTotals, dueState, editChecklist, sortForOverview, excludePerson, formatAmount, setRowDone, hasRemarks, isDone, newChecklist, newListId, progressOf, setRemark, toggleDone, type Checklist, type ChecklistEdit, type Participant } from "./lists.js";
import { openCsvExport } from "./lists-csv-dialog.js";
import { byPerson, currentIds, labelOf, peopleOf } from "./lists-people.js";
import { openListPrint } from "./lists-print.js";
import { listChange } from "./lists-store.js";
import { loadClasses } from "./store.js";
import { selectField } from "./select-field.js";
import { setIcon, setTooltip } from "obsidian";
import { asDate, today } from "./view-helpers.js";
import { renderStatus, button } from "./view-widgets.js";
import type { GradesView } from "./view.js";
import { inOrder } from "./view-write.js";
import { mustBeSaved, type WriteOutcome } from "./dialog-save.js";

const t = messages.plugin.lists;
const ALL = "*";

const dueDay = (iso: string) => asDate(iso).toLocaleDateString(messages.format.locale, { weekday: "short", day: "2-digit", month: "2-digit" });

interface Standing {
  open: number;
  due: ReturnType<typeof dueState>;
}

function standingOf(view: GradesView, list: Checklist): Standing {
  const open = progressOf(list, peopleOf(view, list)).open;
  return { open, due: dueState(list.due, open, list.isArchived === true, today()) };
}

/** How many lists of classes still in use are overdue: the warning on the tab. */
export function overdueCount(view: GradesView): number {
  return view.lists.filter((l) => !view.archivedClasses.has(l.className) && standingOf(view, l).due.kind === "overdue").length;
}

/** "due Fri., 15.01." or "due today", empty without a date or when nothing is open any more. */
function dueText(list: Checklist, standing: Standing): string {
  if (standing.due.kind === "none") return "";
  return standing.due.kind === "today" ? t.dueToday : t.dueIn(dueDay(list.due!));
}

function overdueSign(parent: HTMLElement, standing: Standing): void {
  if (standing.due.kind !== "overdue") return;
  const sign = parent.createSpan({ cls: "classbinder-overdue" });
  setIcon(sign.createSpan({ cls: "classbinder-overdue-icon", attr: { "aria-hidden": "true" } }), "alert-triangle");
  sign.createSpan({ text: t.overdueSince(standing.due.days) });
}

/** Opens the tab: the lists and the classes with their people are read again. */
export async function startLists(view: GradesView): Promise<void> {
  if (view.store) {
    view.notesClasses = await loadClasses(view.plugin.files, view.store.root, view.store.courses);
    await view.loadLists();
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
  renderListsGroup(view, main, className);
  renderStatus(view, root);
}

function renderListsGroup(view: GradesView, main: HTMLElement, className: string | null): void {
  const own = view.lists.filter((l) => className === null || l.className === className);
  const box = group(main, t.group, { label: t.add, icon: "plus", isPrimary: true, onClick: () => addList(view, className) });
  const active = own.filter((l) => !l.isArchived);
  const archived = own.filter((l) => l.isArchived);
  if (active.length === 0) groupNote(box, t.none);
  const ordered = sortForOverview(active.map((list) => ({ list, open: standingOf(view, list).open })), today());
  for (const { list } of ordered) listRow(view, box, list, className === null);
  if (archived.length > 0) {
    const card = group(main, t.archiveCard);
    for (const list of archived) listRow(view, card, list, className === null);
  }
  for (const problem of view.listProblems) groupNote(box, problem);
}

function listRow(view: GradesView, box: HTMLElement, list: Checklist, showClass: boolean): void {
  const standing = standingOf(view, list);
  const state = standing.open === 0 ? t.allDone : t.openCount(standing.open);
  navRow(box, {
    name: list.name,
    desc: [showClass ? t.rowClass(list.className) : "", state, dueText(list, standing)].filter(Boolean).join(" · "),
    onOpen: () => openList(view, list.id),
    extras: (control) => {
      overdueSign(control, standing);
      rowIcon(control, "copy", t.rowCopy(list.name), t.rowCopyTooltip, () => copyList(view, list));
      rowIcon(control, "download", t.rowExport(list.name), t.page.exportCsv, () => exportList(view, list));
      rowIcon(control, "trash-2", t.rowDelete(list.name), t.page.delete, () => deleteList(view, list));
    },
  });
}

/** An icon button in the row of a list; its click does not open the row (see navRow). */
function rowIcon(control: HTMLElement, icon: string, label: string, tooltip: string, onClick: () => void): void {
  const button = control.createEl("button", { cls: "clickable-icon classbinder-row-extra", attr: { type: "button", "aria-label": label } });
  setIcon(button, icon);
  setTooltip(button, tooltip);
  button.addEventListener("click", onClick);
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

const peopleOfClass = (view: GradesView, className: string) => currentIds(view, className).map((id) => [id, labelOf(view, id)] as const);

/** A list of its own from what the form made: new id, no ticks, no remarks. */
async function addNewList(view: GradesView, edit: ChecklistEdit, className: string): Promise<Checklist> {
  const list = newChecklist({ id: newListId(Date.now(), Math.random()), name: edit.name, className, hasRemarks: edit.hasRemarks, due: edit.due, columns: edit.columns, excluded: edit.excluded });
  mustBeSaved(await inOrder(view, () => view.write([listChange(view.store!.root, list.id, list)], t.page.created(list.name))));
  return list;
}

function createList(view: GradesView, className: string): void {
  new ListFormModal(view.app, {
    list: null,
    people: peopleOfClass(view, className),
    excluded: new Set(),
    onSubmit: async (edit) => {
      await addNewList(view, edit, className);
      return null;
    },
  }).open();
}

/** The form "New list", filled from a list; the class can be chosen. Only "Create" saves, and the new list opens. */
function copyList(view: GradesView, list: Checklist): void {
  const names = classNames(view).filter((n) => !view.archivedClasses.has(n));
  const selected = names.includes(list.className) ? list.className : names[0];
  if (selected === undefined) return void new Notice(t.noClasses);
  new ListFormModal(view.app, {
    list: null,
    template: list,
    people: peopleOfClass(view, selected),
    excluded: new Set(),
    classes: { names, selected, peopleOf: (name) => peopleOfClass(view, name) },
    onSubmit: async (edit, className) => {
      const copy = await addNewList(view, edit, className ?? selected);
      openList(view, copy.id);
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
    onSubmit: async (edit: ChecklistEdit) => {
      mustBeSaved(await save(view, list.id, (l) => checklistSchema.parse(editChecklist(l, edit)), t.page.saved(edit.name)));
      return null;
    },
  }).open();
}

/** Changes a list as it is saved now, not as it was drawn: ticks set quickly must not undo each other. */
async function save(view: GradesView, id: string, change: (list: Checklist) => Checklist, status: string): Promise<WriteOutcome> {
  return inOrder(view, async () => {
    const list = view.lists.find((l) => l.id === id);
    return list ? view.write([listChange(view.store!.root, id, change(list))], status) : "stale";
  });
}

function archiveList(view: GradesView, list: Checklist): void {
  const next = ({ isArchived: _was, ...rest }: Checklist): Checklist => (list.isArchived ? rest : { ...rest, isArchived: true });
  void save(view, list.id, next, list.isArchived ? t.page.unarchived(list.name) : t.page.archived(list.name)).then(() => leaveListPage(view));
}

function deleteList(view: GradesView, list: Checklist): void {
  new ConfirmModal(view.app, t.page.deleteTitle(list.name), [t.page.deleteBody], t.page.deleteConfirm, async () => {
    if (view.mode.kind === "lists") view.mode = { kind: "lists" };
    await inOrder(view, () => view.write([listChange(view.store!.root, list.id, null)], t.page.deleted(list.name)));
  }).open();
}

const exportList = (view: GradesView, list: Checklist) => openCsvExport(view, list, printPeople(view, list), namesShown(view));
const printPeople = (view: GradesView, list: Checklist) => peopleOf(view, list).map((p) => ({ studentId: p.studentId, label: labelOf(view, p.studentId), isCurrent: p.isCurrent }));
const namesShown = (view: GradesView) => view.plugin.settings.showNames && view.names.size > 0;

/** The page of one list: a table to tick, with the totals as its last row. */
function renderListPage(view: GradesView, root: HTMLElement, id: string): void {
  const list = view.lists.find((l) => l.id === id);
  if (!list) return leaveListPage(view);
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main classbinder-list-page" });
  backBar(main, t.back, () => leaveListPage(view));
  const standing = standingOf(view, list);
  const head = pageHead(main, list.name, [list.className, dueText(list, standing)].filter(Boolean).join(" · "), (line) => overdueSign(line, standing));
  const actions = head.createDiv({ cls: "classbinder-group-actions" });
  selectField(actions, t.page.filterLabel, [["all", t.page.filterAll], ["open", t.page.filterOpen]], view.listFilter, (value) => {
    view.listFilter = value === "open" ? "open" : "all";
    view.render();
  });
  actionButton(actions, { label: t.page.edit, icon: "pencil", isPrimary: false, onClick: () => editList(view, list) });
  const icon = (label: string, name: string, onClick: () => void) => button(view, actions, { label, icon: name, square: true, tooltip: label, onClick });
  icon(t.page.print, "printer", () => openListPrint(view, list, printPeople(view, list), namesShown(view)));
  icon(t.page.exportCsv, "download", () => exportList(view, list));
  icon(list.isArchived ? t.page.unarchive : t.page.archive, list.isArchived ? "archive-restore" : "archive", () => archiveList(view, list));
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
  const nameHead = header.createEl("th", { attr: { scope: "col" } }).createDiv({ cls: "classbinder-list-who" });
  nameHead.createSpan({ cls: "classbinder-list-circle-gap", attr: { "aria-hidden": "true" } });
  nameHead.createSpan({ text: t.page.nameHeader });
  for (const c of list.columns) {
    const th = header.createEl("th", { cls: "classbinder-list-tick", attr: { scope: "col" } });
    th.createDiv({ text: c.name });
    if (c.amountCents !== undefined) th.createDiv({ cls: "classbinder-muted", text: formatAmount(c.amountCents, messages.format.locale) });
  }
  if (remarks) header.createEl("th", { text: t.page.remarkHeader, attr: { scope: "col" } });
  header.createEl("th");
  const body = table.createEl("tbody");
  for (const p of shown) drawRow(view, body, list, p, remarks);
  const foot = table.createEl("tfoot").createEl("tr");
  const totalHead = foot.createEl("th", { attr: { scope: "row" } }).createDiv({ cls: "classbinder-list-who" });
  totalHead.createSpan({ cls: "classbinder-list-circle-gap", attr: { "aria-hidden": "true" } });
  totalHead.createSpan({ text: t.page.total });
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
  const name = row.createEl("th", { cls: "classbinder-list-name", attr: { scope: "row" } }).createDiv({ cls: "classbinder-list-who" });
  // A circle in front of everybody, the same size ticked or not, so the names stay in line; a click completes or resets the row.
  const circle = name.createEl("button", { cls: ["classbinder-list-circle", "clickable-icon"], attr: { type: "button", "aria-pressed": String(done), "aria-label": done ? t.page.rowResetLabel(who) : t.page.rowCompleteLabel(who), title: done ? t.page.rowResetLabel(who) : t.page.rowCompleteLabel(who) } });
  setIcon(circle, done ? "check-circle-2" : "circle");
  circle.addEventListener("click", () => {
    view.listFocus = null;
    void save(view, list.id, (l) => setRowDone(l, p.studentId, !done), (done ? t.page.rowCleared : t.page.rowAllTicked)(who));
  });
  if (done) name.createSpan({ cls: "classbinder-sr-only", text: `${t.page.rowDone}: ` });
  name.createSpan({ text: who });
  if (!p.isCurrent) name.createSpan({ cls: "classbinder-muted", text: ` (${t.page.left})` });
  for (const c of list.columns) {
    const box = row.createEl("td", { cls: "classbinder-list-tick" }).createEl("input", { type: "checkbox", attr: { "aria-label": t.page.tickLabel(c.name, who), "data-key": `${p.studentId}|${c.id}` } });
    box.checked = list.done[p.studentId]?.includes(c.id) ?? false;
    box.addEventListener("change", () => {
      view.listFocus = `${p.studentId}|${c.id}`;
      void save(view, list.id, (l) => toggleDone(l, p.studentId, c.id), (box.checked ? t.page.ticked : t.page.unticked)(c.name, who));
    });
  }
  if (remarks) {
    const remark = row.createEl("td").createEl("input", { type: "text", value: list.remarks[p.studentId] ?? "", attr: { "aria-label": t.page.remarkLabel(who), maxlength: "200" } });
    remark.addEventListener("change", () => {
      view.listFocus = null;
      void save(view, list.id, (l) => setRemark(l, p.studentId, remark.value), t.page.remarkSaved(who));
    });
  }
  const bin = row.createEl("td", { cls: "classbinder-list-remove" }).createEl("button", { cls: "clickable-icon", attr: { type: "button", "aria-label": t.page.removePerson(who) } });
  setIcon(bin, "trash-2");
  bin.addEventListener("click", () => void save(view, list.id, (l) => excludePerson(l, p.studentId), t.page.personRemoved(who)));
}

/** A tick saved redraws the page; the keyboard stays on the box that was used. */
function restoreFocus(view: GradesView, main: HTMLElement): void {
  const key = view.listFocus;
  view.listFocus = null;
  if (key === null) return;
  main.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

