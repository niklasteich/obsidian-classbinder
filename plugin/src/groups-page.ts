/** The page of one set of groups: the buttons, how far it is, who is still open, and the groups. */
import { setIcon } from "obsidian";
import { messages } from "../../src/core/index.js";
import { backBar, group, pageHead } from "./admin-rows.js";
import { filled } from "./group-mix.js";
import { allLocked, hasPeople, isLockedPerson, movePerson, moveToTopic, openPeople, setLocked, swapPeople, type GroupSet } from "./groups.js";
import { sidesOf } from "./jigsaw.js";
import { drawExperts, drawGroupCard, droppedTopic, groupLabel, sideHeading, sideLabel, sizeText, type CardContext } from "./groups-cards.js";
import { enableDragging } from "./groups-drag.js";
import { absentNow, begunToday, changeSet, mixInput, redraw, setAbsent } from "./groups-save.js";
import { currentIds, labelOf } from "./lists-people.js";
import { drawActions, type PageActions } from "./groups-actions.js";
import { drawMissingTopics, drawState } from "./groups-state.js";
import { loadShownSides, saveShownSides, type ShownSides } from "./groups-shown.js";
import type { GradesView } from "./view.js";
import { button, renderStatus } from "./view-widgets.js";

const t = messages.plugin.groups;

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
  drawSides(view, main, cardContext(view, set, absent));
  enableDragging(main, view.contentEl, { labelOf: (id) => labelOf(view, id), onDrop: (id, target) => drop(view, set, id, target) });
  renderStatus(view, root);
  restoreFocus(view, main);
}

/** What was chosen last for this set on this device; at first the groups the lesson starts with. */
const shownSides = (view: GradesView, set: GroupSet): ShownSides => loadShownSides(view.app, set.id) ?? set.startsWith;

function drawSwitch(view: GradesView, main: HTMLElement, set: GroupSet, shown: ShownSides): void {
  const box = main.createDiv({ cls: "classbinder-segmented classbinder-groups-switch", attr: { role: "group", "aria-label": t.wheel.switchLabel } });
  for (const [value, label] of [...sidesOf(set).map((side) => [side, t.sides[side]] as const), ["both", t.page.bothSides] as const]) {
    const el = button(view, box, { label, pressed: value === shown, onClick: () => {
      saveShownSides(view.app, set.id, value, view.groups.sets.map((s) => s.id));
      view.groupsFocus = `side:${value}`;
      redraw(view);
    } });
    el.setAttr("data-key", `side:${value}`);
  }
}

/** The groups; in a jigsaw one kind or both, in the order of the lesson. */
function drawSides(view: GradesView, main: HTMLElement, context: CardContext): void {
  const { set } = context;
  const isJigsaw = set.kind === "jigsaw";
  const shown = isJigsaw ? shownSides(view, set) : "both";
  if (isJigsaw) drawSwitch(view, main, set, shown);
  for (const side of sidesOf(set).filter((one) => shown === "both" || shown === one)) {
    if (isJigsaw) main.createEl("h4", { cls: "classbinder-subheading", text: sideHeading(set, side) });
    const cards = main.createDiv({ cls: "classbinder-groups" });
    if (side === "experts") drawExperts(cards, context);
    else set.groups.forEach((_, index) => drawGroupCard(cards, context, index));
  }
  if (isJigsaw && set.returns) main.createEl("p", { cls: "classbinder-groups-state", text: t.page.goesBack[set.startsWith] });
}

function drawPool(view: GradesView, main: HTMLElement, set: GroupSet, people: readonly string[], title: (count: number) => string): void {
  if (people.length === 0) return;
  const canFill = hasPeople(set) && !allLocked(set);
  const fill = () => {
    view.groupsPerson = null;
    void changeSet(view, set.id, (s) => filled(s, people, mixInput(view, s)), t.status.distributed);
  };
  const box = group(main, title(people.length), canFill ? { label: t.page.distribute, icon: "user-plus", isPrimary: false, onClick: fill } : []);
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
    toggleAbsent: (id, key) => {
      focus(key);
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
  // In a jigsaw a person may stand only among the experts, whose keys end with the topic.
  const person = `who:${key.split(":")[1] ?? ""}`;
  (find(key) ?? find(person) ?? find(`${person}:topic`))?.focus({ preventScroll: true });
}
