/** The tab "Gruppen": the sets of groups per class, and the way to the page of one set and to the rules of a class. */
import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { group, groupNote, navRow, rowIcon } from "./admin-rows.js";
import { chosenClass, classField, classNames, withClass } from "./class-choice.js";
import { mustBeSaved } from "./dialog-save.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
import { handOutJobs, renameJob } from "./group-jobs.js";
import { entryCount } from "./group-rules.js";
import { arrangedOn, editGroupSet, hasPeople, needsNewGroups, newGroupSet, newGroupSetId, type GroupSet, type GroupSetEdit } from "./groups.js";
import { WHEEL_KEY } from "./groups-actions.js";
import { sizeText } from "./groups-cards.js";
import { groupsFields, nameOfDay, newEdit, readGroupsForm, type GroupsFormInput } from "./groups-form.js";
import { renderGroupsPage } from "./groups-page.js";
import { renderGroupRules } from "./groups-rules-view.js";
import { absentNow, changeSet, setAbsent, setOf } from "./groups-save.js";
import { groupSetChange } from "./groups-store.js";
import { openWheel } from "./groups-wheel-modal.js";
import { topicCount } from "./jigsaw.js";
import { currentIds, labelOf } from "./lists-people.js";
import { loadClasses } from "./store.js";
import { asDate, shortDate, today } from "./view-helpers.js";
import type { GradesView } from "./view.js";
import { renderStatus } from "./view-widgets.js";
import { inOrder } from "./view-write.js";

const t = messages.plugin.groups;
const lists = messages.plugin.lists;

/** Opens the tab: the groups and the classes with their people are read again. */
export async function startGroups(view: GradesView): Promise<void> {
  if (view.store) {
    view.notesClasses = await loadClasses(view.plugin.files, view.store.root, view.store.courses);
    await view.loadLists();
  }
  show(view, { kind: "groups" });
}

function show(view: GradesView, mode: GradesView["mode"]): void {
  view.mode = mode;
  view.groupsFocus = null;
  view.status = null;
  view.render();
  view.contentEl.scrollTop = 0;
}

/** One step back: from the rules to the set they were opened from, else to the overview. */
export function leaveGroupsPage(view: GradesView): void {
  const { mode } = view;
  const goesToSet = mode.kind === "groups" && mode.rulesOf !== undefined && mode.setId !== undefined;
  show(view, goesToSet ? { kind: "groups", setId: mode.setId! } : { kind: "groups" });
}

export function renderGroupsSection(view: GradesView, root: HTMLElement): void {
  const { setId, rulesOf } = view.mode.kind === "groups" ? view.mode : {};
  const back = () => leaveGroupsPage(view);
  if (rulesOf !== undefined) return renderGroupRules(view, root, { className: rulesOf, back, backLabel: (setId && setOf(view, setId)?.name) || t.page.back });
  if (setId !== undefined) {
    const set = setOf(view, setId);
    if (!set) return back();
    return renderGroupsPage(view, root, set, { back, edit: () => editSet(view, set), remove: () => deleteSet(view, set), archive: () => archiveSet(view, set), openRules: () => show(view, { kind: "groups", setId, rulesOf: set.className }) });
  }
  const names = classNames(view, view.groups.sets);
  classField(view, root, names, { label: lists.classLabel, all: lists.allClasses });
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main" });
  renderOverview(view, main, names);
  renderStatus(view, root);
}

function renderOverview(view: GradesView, main: HTMLElement, names: readonly string[]): void {
  const className = chosenClass(view, names);
  const own = view.groups.sets.filter((s) => className === null || s.className === className).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const add = () => withClass(view, names, { ...t.chooseClass, noClasses: t.noClasses }, (name) => createSet(view, name, newEdit(nameOfDay(shortDate(today()), view.groups.sets.filter((s) => s.className === name).map((s) => s.name)))));
  const box = group(main, t.group, { label: t.add, icon: "plus", isPrimary: true, onClick: add });
  const active = own.filter((s) => !s.isArchived);
  if (active.length === 0) groupNote(box, t.none);
  for (const set of active) setRow(view, box, set, className === null);
  for (const problem of view.groups.problems) groupNote(box, problem);
  const rules = group(main, t.rules.title);
  for (const name of className === null ? names : [className]) navRow(rules, { name: t.rules.row(name), desc: t.rules.count(entryCount(view.groups.rules, name)), onOpen: () => show(view, { kind: "groups", rulesOf: name }) });
  const archived = own.filter((s) => s.isArchived);
  if (archived.length === 0) return;
  const card = group(main, t.archiveCard);
  for (const set of archived) setRow(view, card, set, className === null);
}

const arrangedDay = (iso: string) => asDate(iso).toLocaleDateString(messages.format.locale, { weekday: "short", day: "2-digit", month: "2-digit" });

function setRow(view: GradesView, box: HTMLElement, stored: GroupSet, showClass: boolean): void {
  const set = setOf(view, stored.id) ?? stored;
  navRow(box, {
    name: set.name,
    desc: [showClass ? t.rowClass(set.className) : "", set.kind === "jigsaw" ? t.jigsaw : "", sizeText(set), hasPeople(set) ? t.lastArranged(arrangedDay(set.date)) : ""].filter(Boolean).join(" · "),
    onOpen: () => show(view, { kind: "groups", setId: set.id }),
    extras: (control) => {
      rowIcon(control, "ferris-wheel", t.rowWheel(set.name), t.page.wheel, () => openWheel(view, set));
      rowIcon(control, "copy", t.rowCopy(set.name), t.copyTooltip, () => copySet(view, set));
      rowIcon(control, "trash-2", t.rowDelete(set.name), t.page.delete, () => deleteSet(view, set));
    },
  });
}

/** `set`: the one that is edited; new groups start without anybody absent. */
const formInput = (view: GradesView, className: string, edit: GroupSetEdit, set?: GroupSet): GroupsFormInput => ({
  edit,
  isNew: set === undefined,
  jobs: view.groups.rules.jobs,
  people: currentIds(view, className).map((id) => [id, labelOf(view, id)] as const),
  absent: set ? absentNow(view, set) : new Set(),
});

/** The form for new groups; only "Anlegen" saves, and the new page opens. */
function createSet(view: GradesView, className: string, start: GroupSetEdit): void {
  const input = formInput(view, className, start);
  if (input.people.length === 0) return void new Notice(t.noStudents);
  new FormModal(view.app, t.form.newTitle, groupsFields(input), t.form.create, async (v) => {
    const read = readGroupsForm(v, input);
    if ("message" in read) return read;
    const set = newGroupSet({ ...read.edit, id: newGroupSetId(Date.now(), Math.random()), className, date: today() }, input.people.length, input.people.length - read.absent.size);
    mustBeSaved(await inOrder(view, () => view.write([groupSetChange(view.store!.root, set.id, set)], t.status.created(set.name))));
    const { status } = view;
    show(view, { kind: "groups", setId: set.id });
    view.status = status;
    view.groupsFocus = WHEEL_KEY;
    await setAbsent(view, set.id, read.absent);
    return null;
  }).open();
}

const editOf = (set: GroupSet): GroupSetEdit => {
  const { name, kind, rest, jobs, topics, startsWith, returns } = set;
  return { name, kind, size: kind === "jigsaw" ? topicCount(set) : set.size, rest, jobs, topics, startsWith, returns };
};

const copySet = (view: GradesView, set: GroupSet): void => createSet(view, set.className, { ...editOf(set), name: t.copyName(set.name) });

function editSet(view: GradesView, set: GroupSet): void {
  const input = formInput(view, set.className, editOf(set), set);
  new FormModal(view.app, t.form.editTitle, groupsFields(input), t.form.save, async (v) => {
    const read = readGroupsForm(v, input);
    if ("message" in read) return read;
    const change = (s: GroupSet) => {
      const named = read.renamed.reduce((next, [from, to]) => renameJob(next, from, to), s);
      const next = editGroupSet(needsNewGroups(s, read.edit) ? arrangedOn(named, today()) : named, read.edit, input.people.length, input.people.length - read.absent.size);
      const isSame = next.jobs.length === named.jobs.length && next.jobs.every((job) => named.jobs.includes(job));
      return isSame ? next : handOutJobs(next, read.absent, Math.random);
    };
    mustBeSaved(await changeSet(view, set.id, change, t.status.saved(read.edit.name)));
    const isChanged = read.absent.size !== input.people.filter(([id]) => input.absent.has(id)).length || [...read.absent].some((id) => !input.absent.has(id));
    if (isChanged) await setAbsent(view, set.id, read.absent);
    return null;
  }).open();
}

function archiveSet(view: GradesView, set: GroupSet): void {
  const change = ({ isArchived: _was, ...rest }: GroupSet): GroupSet => (set.isArchived ? rest : { ...rest, isArchived: true });
  void changeSet(view, set.id, change, set.isArchived ? t.status.unarchived(set.name) : t.status.archived(set.name)).then((outcome) => outcome === "saved" && toOverview(view));
}

function toOverview(view: GradesView): void {
  view.mode = { kind: "groups" };
  view.render();
}

function deleteSet(view: GradesView, set: GroupSet): void {
  new ConfirmModal(view.app, t.page.deleteTitle(set.name), [t.page.deleteBody], t.page.deleteConfirm, async () => {
    const outcome = await inOrder(view, () => view.write([groupSetChange(view.store!.root, set.id, null)], t.status.deleted(set.name)));
    if (outcome === "saved") toOverview(view);
  }).open();
}
