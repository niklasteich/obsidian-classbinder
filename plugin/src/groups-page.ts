/** The page of one set of groups: the buttons, how far it is, who is still open, and the groups. */
import { setIcon } from "obsidian";
import { messages } from "../../src/core/index.js";
import { actionButton, backBar, group, pageHead } from "./admin-rows.js";
import { ConfirmModal, FormModal } from "./form-modal.js";
import { filled, handOutJobs, mixed } from "./group-mix.js";
import { brokenRules } from "./group-rules.js";
import { allLocked, arrangedOn, emptied, hasPeople, isLockedPerson, movePerson, moveToTopic, openPeople, setLocked, swapPeople, type GroupSet } from "./groups.js";
import { divisionsOf, missingTopics, sidesOf, type GroupSide } from "./jigsaw.js";
import { drawExperts, drawGroupCard, droppedTopic, groupLabel, sideHeading, sideLabel, sizeText, topicLabel, type CardContext } from "./groups-cards.js";
import { enableDragging } from "./groups-drag.js";
import { absentField, linesOf } from "./groups-form.js";
import { openGroupsPrint } from "./groups-print.js";
import { absentNow, begunToday, changeSet, constellationOf, mixInput, redraw, setAbsent } from "./groups-save.js";
import { openWheel, showGroups } from "./groups-wheel-modal.js";
import { currentIds, labelOf } from "./lists-people.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";
import { button, renderStatus } from "./view-widgets.js";

const t = messages.plugin.groups;

export interface PageActions {
  back: () => void;
  edit: () => void;
  remove: () => void;
  archive: () => void;
  openRules: () => void;
}

export function renderGroupsPage(view: GradesView, root: HTMLElement, set: GroupSet, actions: PageActions): void {
  const people = currentIds(view, set.className);
  const absent = absentNow(view);
  const missing = people.filter((id) => absent.has(id)).length;
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main classbinder-groups-page" });
  backBar(main, t.page.back, actions.back);
  const head = pageHead(main, set.name, [set.className, sizeText(set), missing > 0 ? t.page.absentToday(missing) : ""].filter(Boolean).join(" · "));
  drawActions(view, head, set, actions);
  if (people.length === 0) {
    main.createDiv({ cls: "classbinder-message", text: t.noStudents });
    return renderStatus(view, root);
  }
  const open = openPeople(set, people);
  const here = open.filter((id) => !absent.has(id));
  drawState(view, main, set, { open: here.length, placed: people.filter((id) => !absent.has(id)).length - here.length }, actions.openRules);
  drawPool(view, main, set, here, t.page.openPeople);
  drawPool(view, main, set, open.filter((id) => absent.has(id)), t.page.absentPeople);
  if (hasPeople(set) && here.length === 0) drawMissingTopics(main, set, absent);
  drawSides(main, cardContext(view, set, absent));
  main.createEl("p", { cls: "classbinder-muted classbinder-groups-help", text: [hasPeople(set) ? t.page.help : "", t.page.helpNames].filter(Boolean).join(" ") });
  enableDragging(main, view.contentEl, { labelOf: (id) => labelOf(view, id), onDrop: (id, target) => drop(view, set, id, target) });
  renderStatus(view, root);
  restoreFocus(view, main);
}

/** The groups; in a jigsaw both kinds, in the order of the lesson. */
function drawSides(main: HTMLElement, context: CardContext): void {
  const { set } = context;
  const isJigsaw = set.kind === "jigsaw";
  for (const side of sidesOf(set)) {
    if (isJigsaw) main.createEl("h4", { cls: "classbinder-subheading", text: sideHeading(set, side) });
    const cards = main.createDiv({ cls: "classbinder-groups" });
    if (side === "experts") drawExperts(cards, context);
    else set.groups.forEach((_, index) => drawGroupCard(cards, context, index));
  }
  if (isJigsaw && set.returns) main.createEl("p", { cls: "classbinder-groups-state", text: t.page.goesBack[set.startsWith] });
}

/** Topics nobody who is here stands for, per home group. */
function drawMissingTopics(main: HTMLElement, set: GroupSet, absent: ReadonlySet<string>): void {
  if (set.kind !== "jigsaw") return;
  const gaps = set.groups.flatMap((g, index) => {
    const missing = g.members.length === 0 ? [] : missingTopics(set, g.members.filter((id) => !absent.has(id)));
    return missing.length === 0 ? [] : [t.page.missingIn(groupLabel(set, index), missing.map((topic) => topicLabel(set, topic)).join(", "))];
  });
  if (gaps.length === 0) return;
  const line = main.createDiv({ cls: "classbinder-groups-state" });
  setIcon(line.createSpan({ cls: "classbinder-groups-broken", attr: { "aria-hidden": "true" } }), "alert-triangle");
  line.createSpan({ text: t.page.missingTopics(gaps.join("; ")) });
}

function drawActions(view: GradesView, head: HTMLElement, set: GroupSet, actions: PageActions): void {
  const bar = head.createDiv({ cls: "classbinder-group-actions" });
  const isDrawn = hasPeople(set);
  const isClosed = allLocked(set);
  const change = (label: string, icon: string, onClick: () => void, isPrimary = false) => {
    const el = actionButton(bar, { label, icon, isPrimary, onClick });
    el.disabled = isClosed;
    return el;
  };
  change(t.page.wheel, "ferris-wheel", () => openWheel(view, set), true).disabled = isClosed && !isDrawn;
  const isComplete = openPeople(set, currentIds(view, set.className)).every((id) => absentNow(view).has(id));
  if (set.kind === "jigsaw" && isDrawn && isComplete) actionButton(bar, { label: t.page.show, icon: "presentation", isPrimary: false, onClick: () => showGroups(view, set) });
  change(t.page.mix, "shuffle", () => mix(view, set));
  if (isDrawn && set.jobs.length > 0) change(t.page.handOutJobs, "shuffle", () => void changeSet(view, set.id, (s) => handOutJobs(s, absentNow(view), Math.random), t.status.jobs));
  actionButton(bar, { label: t.page.absences, icon: "user-x", isPrimary: false, onClick: () => editAbsences(view, set) });
  actionButton(bar, { label: t.page.edit, icon: "pencil", isPrimary: false, onClick: actions.edit });
  if (isDrawn) change(t.page.reset, "x", () => askReset(view, set));
  const icon = (label: string, name: string, onClick: () => void) => button(view, bar, { label, icon: name, square: true, tooltip: label, onClick });
  if (isDrawn) icon(t.page.print, "printer", () => openGroupsPrint(view, set));
  icon(set.isArchived ? t.page.unarchive : t.page.archive, set.isArchived ? "archive-restore" : "archive", actions.archive);
  icon(t.page.delete, "trash-2", actions.remove);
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
    await changeSet(view, set.id, (s) => emptied(arrangedOn(s, today())), t.status.reset);
  }).open();
}

function editAbsences(view: GradesView, set: GroupSet): void {
  const people = currentIds(view, set.className).map((id) => [id, labelOf(view, id)] as const);
  new FormModal(view.app, t.page.absences, [absentField(people, absentNow(view), t.absences.description)], t.absences.save, async (v) => {
    await setAbsent(view, set.id, new Set(linesOf(v.absent)));
    return null;
  }).open();
}

/** In a jigsaw the kind of groups in which a rule fails, unless it fails in both. */
function ruleText(set: GroupSet, rule: ReturnType<typeof brokenRules>[number]): string {
  const name = t.rules.names[rule.kind];
  const sides: GroupSide[] = sidesOf(set);
  return sides.length > 1 && rule.at.length === 1 ? t.page.ruleIn(name, t.sides[sides[rule.at[0]!]!]) : name;
}

/** How far the groups are, what the wheel would do, and whether the rules are kept. */
function drawState(view: GradesView, main: HTMLElement, set: GroupSet, count: { open: number; placed: number }, openRules: () => void): void {
  const isDrawn = hasPeople(set);
  const [state, hint] = !isDrawn ? [t.page.allOpen, t.page.allOpenHint] : count.open > 0 ? [t.page.someOpen(count.placed, count.open), t.page.someOpenHint] : [t.page.noneOpen, t.page.noneOpenHint];
  const line = main.createEl("p", { cls: "classbinder-groups-state" });
  line.createEl("strong", { text: state });
  line.createSpan({ text: hint });
  const rules = main.createDiv({ cls: "classbinder-groups-state" });
  if (isDrawn && count.open === 0 && set.usesRules) {
    const broken = brokenRules(divisionsOf(set), constellationOf(view, set));
    setIcon(rules.createSpan({ cls: broken.length > 0 ? "classbinder-groups-broken" : "classbinder-groups-kept", attr: { "aria-hidden": "true" } }), broken.length > 0 ? "alert-triangle" : "check");
    rules.createSpan({ text: broken.length > 0 ? t.page.rulesBroken(broken.map((rule) => ruleText(set, rule)).join(", ")) : t.page.rulesKept });
  }
  const label = rules.createEl("label", { cls: "classbinder-check" });
  const box = label.createEl("input", { type: "checkbox", attr: { "data-key": "use-rules" } });
  box.checked = set.usesRules;
  label.createSpan({ text: t.page.useRules });
  box.addEventListener("change", () => {
    view.groupsFocus = "use-rules";
    void changeSet(view, set.id, (s) => ({ ...s, usesRules: box.checked }), box.checked ? t.status.rulesOn : t.status.rulesOff);
  });
  rules.createEl("button", { cls: "classbinder-groups-link", text: t.page.rulesLink, attr: { type: "button" } }).addEventListener("click", openRules);
}

function drawPool(view: GradesView, main: HTMLElement, set: GroupSet, people: readonly string[], title: (count: number) => string): void {
  if (people.length === 0) return;
  const canFill = hasPeople(set) && !allLocked(set);
  const fill = () => {
    view.groupsPerson = null;
    void changeSet(view, set.id, (s) => filled(s, people, mixInput(view, s)), t.status.distributed);
  };
  const box = group(main, title(people.length), canFill ? { label: t.page.distribute, icon: "shuffle", isPrimary: false, onClick: fill } : []);
  box.addClass("classbinder-groups-pool");
  box.setAttr("data-group", "");
  for (const id of people) {
    const el = box.createEl("button", { cls: "classbinder-button", attr: { type: "button", "data-person": id, "data-key": `who:${id}`, "aria-pressed": String(view.groupsPerson === id) } });
    setIcon(el.createSpan({ cls: "classbinder-groups-grip", attr: { "aria-hidden": "true" } }), "grip-vertical");
    el.createSpan({ text: labelOf(view, id) });
    el.addEventListener("click", () => choose(view, set, id));
  }
}

function cardContext(view: GradesView, set: GroupSet, absent: ReadonlySet<string>): CardContext {
  const focus = (key: string) => (view.groupsFocus = key);
  const change = (key: string, next: (s: GroupSet) => GroupSet, status: string) => {
    focus(key);
    void changeSet(view, set.id, next, status);
  };
  return {
    set,
    absent,
    chosen: view.groupsPerson,
    labelOf: (id) => labelOf(view, id),
    change,
    choose: (id, key) => choose(view, set, id, key),
    moveToTopic: (id, topic) => changeTopic(view, set, id, topic),
    move: (id, target) => move(view, set, id, target),
    lock: (index, isLocked) => {
      view.groupsPerson = null;
      change(`lock:${index}`, (s) => setLocked(s, index, isLocked), (isLocked ? t.status.locked : t.status.unlocked)(groupLabel(set, index)));
    },
    toggleAbsent: (id) => {
      focus(`absent:${id}`);
      const inClass = new Set(currentIds(view, set.className).filter((p) => absent.has(p) !== (p === id)));
      void setAbsent(view, set.id, inClass);
    },
  };
}

/** The first name is marked, the second changes places with it; two open people change nothing, so the mark moves on. */
function choose(view: GradesView, set: GroupSet, id: string, key = `who:${id}`): void {
  const first = view.groupsPerson;
  view.groupsFocus = key;
  const isOpen = (p: string) => !set.groups.some((g) => g.members.includes(p));
  if (first === null || first === id || (isOpen(first) && isOpen(id)) || isLockedPerson(set, first)) {
    view.groupsPerson = first === id ? null : id;
    return redraw(view);
  }
  view.groupsPerson = null;
  void changeSet(view, set.id, (s) => swapPeople(s, first, id, absentNow(view)), t.status.swapped(labelOf(view, first), labelOf(view, id)));
}

function move(view: GradesView, set: GroupSet, id: string, target: number | null): void {
  view.groupsPerson = null;
  view.groupsFocus = `who:${id}`;
  const who = labelOf(view, id);
  void changeSet(view, set.id, (s) => movePerson(begunToday(s), id, target, absentNow(view)), target === null ? t.status.takenOut(who) : t.status.moved(who, groupLabel(set, target)));
}

function changeTopic(view: GradesView, set: GroupSet, id: string, topic: number): void {
  view.groupsPerson = null;
  view.groupsFocus = `who:${id}:topic`;
  void changeSet(view, set.id, (s) => moveToTopic(begunToday(s), id, topic, absentNow(view)), t.status.moved(labelOf(view, id), sideLabel(set, "experts", topic)));
}

function drop(view: GradesView, set: GroupSet, id: string, target: string): void {
  const topic = droppedTopic(target);
  if (topic === null) move(view, set, id, target === "" ? null : Number(target));
  else changeTopic(view, set, id, topic);
}

/** A change draws the page again; the keyboard stays on the control that was used, or on its person. */
function restoreFocus(view: GradesView, main: HTMLElement): void {
  const key = view.groupsFocus;
  view.groupsFocus = null;
  if (key === null) return;
  const find = (k: string) => main.querySelector<HTMLElement>(`[data-key="${k}"]`);
  (find(key) ?? find(`who:${key.slice(key.indexOf(":") + 1)}`))?.focus({ preventScroll: true });
}
