/** The buttons of a set of groups, and what they do. */
import { messages } from "../../src/core/index.js";
import { actionButton } from "./admin-rows.js";
import { mustBeSaved } from "./dialog-save.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
import { jobsAnew } from "./group-jobs.js";
import { canMix, mixed } from "./group-mix.js";
import { allLocked, arrangedOn, emptied, hasPeople, openPeople, type GroupSet } from "./groups.js";
import { jobFields, readJobs } from "./groups-form.js";
import { openGroupsPrint } from "./groups-print.js";
import { absentNow, changeSet, mixInput } from "./groups-save.js";
import { openWheel, showGroups } from "./groups-wheel-modal.js";
import { currentIds } from "./lists-people.js";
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
/** The button at the people who are still open. */
export const FILL_KEY = focusKey("fill");
export const WHEEL_KEY = focusKey("wheel");

interface Action {
  key: string;
  label: string;
  icon: string;
  onClick: () => void;
  /** Changes who is in which group: not while every group is locked. */
  isChange?: boolean;
}

type Look = "text" | "icon";

function drawAction(view: GradesView, parent: HTMLElement, set: GroupSet, a: Action, look: Look): void {
  const onClick = () => {
    view.groupsFocus = focusKey(a.key);
    a.onClick();
  };
  const el = look === "icon" ? button(view, parent, { label: a.label, icon: a.icon, square: true, tooltip: a.label, onClick }) : actionButton(parent, { label: a.label, icon: a.icon, isPrimary: false, onClick });
  el.setAttr("data-key", focusKey(a.key));
  el.disabled = a.isChange === true && allLocked(set);
}

/** Beside the name: what belongs to the whole set. Its settings and the wheel have their name, the rest are icons. */
export function drawActions(view: GradesView, head: HTMLElement, set: GroupSet, actions: PageActions): void {
  const bar = head.createDiv({ cls: "classbinder-group-actions" });
  const isDrawn = hasPeople(set);
  const absent = absentNow(view, set);
  const isComplete = isDrawn && openPeople(set, currentIds(view, set.className)).every((id) => absent.has(id));
  const draw = (parent: HTMLElement, action: Action, look: Look) => drawAction(view, parent, set, action, look);
  draw(bar, { key: "edit", label: t.page.edit, icon: "sliders-horizontal", onClick: actions.edit }, "text");
  draw(bar, { key: "wheel", label: t.page.wheel, icon: "ferris-wheel", onClick: () => openWheel(view, set), isChange: !isDrawn }, "text");
  const icons = bar.createDiv({ cls: "classbinder-groups-icons" });
  if (isComplete) draw(icons, { key: "show", label: t.page.show, icon: "presentation", onClick: () => showGroups(view, set) }, "icon");
  if (isDrawn) draw(icons, { key: "print", label: t.page.print, icon: "printer", onClick: () => openGroupsPrint(view, set) }, "icon");
  draw(icons, { key: "archive", label: set.isArchived ? t.page.unarchive : t.page.archive, icon: set.isArchived ? "archive-restore" : "archive", onClick: actions.archive }, "icon");
  draw(icons, { key: "delete", label: t.page.delete, icon: "trash-2", onClick: actions.remove }, "icon");
}

/** Above the groups: what changes who is in them and what they do there. */
export function drawGroupActions(view: GradesView, line: HTMLElement, set: GroupSet): void {
  if (!hasPeople(set)) return;
  const bar = line.createDiv({ cls: "classbinder-group-actions" });
  const draw = (action: Omit<Action, "isChange">) => drawAction(view, bar, set, { ...action, isChange: true }, "text");
  if (canMix(set, absentNow(view, set))) draw({ key: "mix", label: t.page.mix, icon: "shuffle", onClick: () => mix(view, set) });
  if (set.kind === "groups") draw({ key: "jobs", label: t.page.handOutJobs, icon: "drama", onClick: () => handOut(view, set) });
  draw({ key: "reset", label: t.page.reset, icon: "x", onClick: () => askReset(view, set) });
}

/** Without a job there is nothing to hand out, so the button asks which ones. */
function handOut(view: GradesView, set: GroupSet): void {
  const deal = (jobs?: string[]) => changeSet(view, set.id, (s) => jobsAnew(jobs ? { ...s, jobs } : s, absentNow(view, set), Math.random), t.status.jobs);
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
    // The button is gone with the people; the next step stands above the groups.
    view.groupsFocus = FILL_KEY;
    await changeSet(view, set.id, (s) => emptied(arrangedOn(s, today())), t.status.reset);
  }).open();
}
