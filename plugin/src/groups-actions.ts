/** The buttons at the head of a set of groups, and what they do. */
import { messages } from "../../src/core/index.js";
import { actionButton } from "./admin-rows.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
import { handOutJobs, mixed } from "./group-mix.js";
import { allLocked, arrangedOn, emptied, hasPeople, openPeople, type GroupSet } from "./groups.js";
import { absentField, linesOf } from "./groups-form.js";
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

/** What is used in the lesson stands first with its name; the rest are icons in groups: the set, taking everybody out, putting it away. */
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
  if (isComplete) draw(bar, { key: "show", label: t.page.show, icon: "presentation", onClick: () => showGroups(view, set) }, "text");
  draw(bar, { key: "mix", label: t.page.mix, icon: "shuffle", onClick: () => mix(view, set), isChange: true }, "text");
  draw(bar, { key: "absences", label: t.page.absences, icon: "user-x", onClick: () => editAbsences(view, set) }, "text");
  const own = bar.createDiv({ cls: "classbinder-groups-icons" });
  draw(own, { key: "edit", label: t.page.edit, icon: "pencil", onClick: actions.edit }, "icon");
  if (isDrawn && set.jobs.length > 0) draw(own, { key: "jobs", label: t.page.handOutJobs, icon: "clipboard-list", onClick: () => void changeSet(view, set.id, (s) => handOutJobs(s, absentNow(view), Math.random), t.status.jobs), isChange: true }, "icon");
  if (isDrawn) draw(own, { key: "print", label: t.page.print, icon: "printer", onClick: () => openGroupsPrint(view, set) }, "icon");
  if (isDrawn) draw(bar, { key: "reset", label: t.page.reset, icon: "x", onClick: () => askReset(view, set), isChange: true }, "text");
  const away = bar.createDiv({ cls: "classbinder-groups-icons" });
  draw(away, { key: "archive", label: set.isArchived ? t.page.unarchive : t.page.archive, icon: set.isArchived ? "archive-restore" : "archive", onClick: actions.archive }, "icon");
  draw(away, { key: "delete", label: t.page.delete, icon: "trash-2", onClick: actions.remove }, "icon");
}

function mix(view: GradesView, set: GroupSet): void {
  view.groupsPerson = null;
  void changeSet(view, set.id, (s) => {
    const next = arrangedOn(s, today());
    return mixed(next, mixInput(view, next));
  }, t.status.mixed);
}

function askReset(view: GradesView, set: GroupSet): void {
  const count = set.groups.filter((g) => !g.isLocked).reduce((n, g) => n + g.members.length, 0);
  const lines = [t.page.resetBody(count), ...(set.groups.some((g) => g.isLocked) ? [t.page.resetLocked] : [])];
  new ConfirmModal(view.app, t.page.resetTitle, lines, t.page.reset, async () => {
    view.groupsPerson = null;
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
