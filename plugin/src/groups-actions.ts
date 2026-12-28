/** The buttons at the head of a set of groups, and what they do. */
import { messages } from "../../src/core/index.js";
import { actionButton } from "./admin-rows.js";
import { mustBeSaved } from "./dialog-save.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
import { jobsAnew } from "./group-jobs.js";
import { mixed } from "./group-mix.js";
import { allLocked, arrangedOn, emptied, hasPeople, openPeople, type GroupSet } from "./groups.js";
import { absentField, jobFields, linesOf, readJobs } from "./groups-form.js";
import { openGroupsPrint } from "./groups-print.js";
import { absentNow, changeSet, mixInput, setAbsent } from "./groups-save.js";
import { openWheel, showGroups } from "./groups-wheel-modal.js";
import { currentIds, labelOf } from "./lists-people.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";
import { button } from "./view-widgets.js";

const t = messages.plugin.groups;

export interface PageActions {
  back: () => void;
  edit: () => void;
  remove: () => void;
  archive: () => void;
  openRules: () => void;
}

/** The keyboard goes back to this button when the page has been drawn again. */
const focusKey = (name: string): string => `action:${name}`;
export const WHEEL_KEY = focusKey("wheel");

interface Action {
  key: string;
  label: string;
  icon: string;
  onClick: () => void;
  /** Changes who is in which group: not while every group is locked. */
  isChange?: boolean;
}

/** What fills the groups stands first with its name, then taking everybody out; the rest are icons: the set, putting it away. */
export function drawActions(view: GradesView, head: HTMLElement, set: GroupSet, actions: PageActions): void {
  const bar = head.createDiv({ cls: "classbinder-group-actions" });
  const isDrawn = hasPeople(set);
  const isClosed = allLocked(set);
  const draw = (parent: HTMLElement, a: Action, look: "primary" | "text" | "icon"): void => {
    const onClick = () => {
      view.groupsFocus = focusKey(a.key);
      a.onClick();
    };
    const el = look === "icon" ? button(view, parent, { label: a.label, icon: a.icon, square: true, tooltip: a.label, onClick }) : actionButton(parent, { label: a.label, icon: a.icon, isPrimary: look === "primary", onClick });
    el.setAttr("data-key", focusKey(a.key));
    el.disabled = a.isChange === true && isClosed;
  };
  const absent = absentNow(view);
  const isComplete = isDrawn && openPeople(set, currentIds(view, set.className)).every((id) => absent.has(id));
  draw(bar, { key: "wheel", label: t.page.wheel, icon: "ferris-wheel", onClick: () => openWheel(view, set), isChange: !isDrawn }, "primary");
  draw(bar, { key: "mix", label: t.page.mix, icon: "shuffle", onClick: () => mix(view, set), isChange: true }, "text");
  draw(bar, { key: "absences", label: t.page.absences, icon: "user-x", onClick: () => editAbsences(view, set) }, "text");
  if (isDrawn) draw(bar, { key: "reset", label: t.page.reset, icon: "x", onClick: () => askReset(view, set), isChange: true }, "text");
  const own = bar.createDiv({ cls: "classbinder-groups-icons" });
  draw(own, { key: "edit", label: t.page.edit, icon: "pencil", onClick: actions.edit }, "icon");
  if (isDrawn && set.kind === "groups") draw(own, { key: "jobs", label: t.page.handOutJobs, icon: "clipboard-list", onClick: () => handOut(view, set), isChange: true }, "icon");
  if (isComplete) draw(own, { key: "show", label: t.page.show, icon: "presentation", onClick: () => showGroups(view, set) }, "icon");
  if (isDrawn) draw(own, { key: "print", label: t.page.print, icon: "printer", onClick: () => openGroupsPrint(view, set) }, "icon");
  const away = bar.createDiv({ cls: "classbinder-groups-icons" });
  draw(away, { key: "archive", label: set.isArchived ? t.page.unarchive : t.page.archive, icon: set.isArchived ? "archive-restore" : "archive", onClick: actions.archive }, "icon");
  draw(away, { key: "delete", label: t.page.delete, icon: "trash-2", onClick: actions.remove }, "icon");
}

/** Without a job there is nothing to hand out, so the button asks which ones. */
function handOut(view: GradesView, set: GroupSet): void {
  const deal = (jobs?: string[]) => changeSet(view, set.id, (s) => jobsAnew(jobs ? { ...s, jobs } : s, absentNow(view), Math.random), t.status.jobs);
  if (set.jobs.length > 0) return void deal();
  const listed = view.groups.rules.jobs;
  new FormModal(view.app, t.page.handOutJobs, jobFields([], listed), t.form.handOut, async (v) => {
    const { jobs } = readJobs(v, [], listed);
    if (jobs.length === 0) return { field: "jobs", message: t.form.jobsEmpty };
    view.groupsFocus = focusKey("jobs");
    mustBeSaved(await deal(jobs));
    return null;
  }).open();
}

function mix(view: GradesView, set: GroupSet): void {
  void changeSet(view, set.id, (s) => {
    const next = arrangedOn(s, today());
    return mixed(next, mixInput(view, next));
  }, t.status.mixed);
}

function askReset(view: GradesView, set: GroupSet): void {
  const count = set.groups.filter((g) => !g.isLocked).reduce((n, g) => n + g.members.length, 0);
  const lines = [t.page.resetBody(count), ...(set.groups.some((g) => g.isLocked) ? [t.page.resetLocked] : [])];
  new ConfirmModal(view.app, t.page.resetTitle, lines, t.page.reset, async () => {
    // The button is gone with the people; mixing stands next to it.
    view.groupsFocus = focusKey("mix");
    await changeSet(view, set.id, (s) => emptied(arrangedOn(s, today())), t.status.reset);
  }).open();
}

function editAbsences(view: GradesView, set: GroupSet): void {
  const people = currentIds(view, set.className).map((id) => [id, labelOf(view, id)] as const);
  new FormModal(view.app, t.page.absences, [absentField(people, absentNow(view), t.absences.description)], t.absences.save, async (v) => {
    view.groupsFocus = focusKey("absences");
    await setAbsent(view, set.id, new Set(linesOf(v.absent)));
    return null;
  }).open();
}
