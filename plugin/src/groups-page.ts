/** The page of one set of groups: the buttons, how far it is, who is still open, and the groups. */
import { messages } from "../../src/core/index.js";
import { backBar, group, pageHead } from "./admin-rows.js";
import { filled } from "./group-mix.js";
import { allLocked, hasPeople, movePerson, moveToTopic, openPeople, setLocked, type GroupSet } from "./groups.js";
import { sidesOf } from "./jigsaw.js";
import { drawExperts, drawGrip, drawGroupCard, droppedTopic, groupLabel, sideHeading, sideLabel, sizeText, type CardContext } from "./groups-cards.js";
import { enableDragging } from "./groups-drag.js";
import { absentNow, begunToday, changeSet, mixInput, redraw, setAbsent } from "./groups-save.js";
import { currentIds, labelOf } from "./lists-people.js";
import { drawActions, drawGroupActions, FILL_KEY, type PageActions } from "./groups-actions.js";
import { drawHomesToday, drawMissingTopics, drawRules, drawState } from "./groups-state.js";
import { loadShownSides, saveShownSides, type ShownSides } from "./groups-shown.js";
import type { GradesView } from "./view.js";
import { button, renderStatus } from "./view-widgets.js";

const t = messages.plugin.groups;

export function renderGroupsPage(view: GradesView, root: HTMLElement, set: GroupSet, actions: PageActions): void {
  const people = currentIds(view, set.className);
  const absent = absentNow(view, set);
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
  drawState(main, set, { open: here.length, placed: people.filter((id) => !absent.has(id)).length - here.length });
  drawRules(view, main, set, here.length === 0, actions.openRules);
  drawPool(view, main, set, here, { title: t.page.openPeople, key: FILL_KEY });
  drawPool(view, main, set, open.filter((id) => absent.has(id)), { title: t.page.absentPeople, key: `${FILL_KEY}-absent` });
  const isUnfit = drawHomesToday(view, main, set, absent);
  if (!isUnfit && hasPeople(set) && here.length === 0) drawMissingTopics(main, set, absent);
  drawSides(view, main, cardContext(view, set, absent));
  enableDragging(main, view.contentEl, { labelOf: (id) => labelOf(view, id), onDrop: (id, target) => drop(view, set, id, target) });
  renderStatus(view, root);
  restoreFocus(view, main);
}

/** What was chosen last for this set on this device; at first the groups the lesson starts with. */
const shownSides = (view: GradesView, set: GroupSet): ShownSides => loadShownSides(view.app, set.id) ?? set.startsWith;

function drawSwitch(view: GradesView, line: HTMLElement, set: GroupSet, shown: ShownSides): void {
  const box = line.createDiv({ cls: "classbinder-segmented classbinder-groups-switch", attr: { role: "group", "aria-label": t.wheel.switchLabel } });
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
  const line = main.createDiv({ cls: "classbinder-group-head classbinder-groups-line" });
  if (isJigsaw) drawSwitch(view, line, set, shown);
  else line.createEl("h4", { text: t.page.groups(set.groups.length) });
  drawGroupActions(view, line, set);
  for (const side of sidesOf(set).filter((one) => shown === "both" || shown === one)) {
    if (isJigsaw) main.createEl("h4", { cls: "classbinder-subheading", text: sideHeading(set, side) });
    const cards = main.createDiv({ cls: "classbinder-groups" });
    if (side === "experts") drawExperts(cards, context);
    else set.groups.forEach((_, index) => drawGroupCard(cards, context, index));
  }
  if (isJigsaw && set.returns) main.createEl("p", { cls: "classbinder-groups-state", text: t.page.goesBack[set.startsWith] });
}

function drawPool(view: GradesView, main: HTMLElement, set: GroupSet, people: readonly string[], pool: { title: (count: number) => string; key: string }): void {
  if (people.length === 0) return;
  const canFill = !allLocked(set);
  const fill = () => {
    view.groupsFocus = pool.key;
    void changeSet(view, set.id, (s) => filled(begunToday(s), people, mixInput(view, s)), t.status.distributed);
  };
  const box = group(main, pool.title(people.length), canFill ? { label: t.page.distribute, icon: "import", key: pool.key, isPrimary: false, onClick: fill } : []);
  box.addClass("classbinder-groups-pool");
  box.setAttr("data-group", "");
  for (const id of people) {
    const el = box.createDiv({ cls: "classbinder-groups-loose", attr: { "data-person": id } });
    drawGrip(el);
    el.createSpan({ text: labelOf(view, id) });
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
    labelOf: (id) => labelOf(view, id),
    change,
    takeOut: (id) => {
      // The row is gone then; the lock of its group is the nearest control.
      focus(`lock:${set.groups.findIndex((g) => g.members.includes(id))}`);
      move(view, set, id, null);
    },
    lock: (index, isLocked) => change(`lock:${index}`, (s) => setLocked(s, index, isLocked), (isLocked ? t.status.locked : t.status.unlocked)(groupLabel(set, index))),
    toggleAbsent: (id, key) => {
      focus(key);
      const inClass = new Set(currentIds(view, set.className).filter((p) => absent.has(p) !== (p === id)));
      void setAbsent(view, set.id, inClass);
    },
  };
}

function move(view: GradesView, set: GroupSet, id: string, target: number | null): void {
  const who = labelOf(view, id);
  void changeSet(view, set.id, (s) => movePerson(begunToday(s), id, target, absentNow(view, set)), target === null ? t.status.takenOut(who) : t.status.moved(who, groupLabel(set, target)));
}

function changeTopic(view: GradesView, set: GroupSet, id: string, topic: number): void {
  void changeSet(view, set.id, (s) => moveToTopic(begunToday(s), id, topic, absentNow(view, set)), t.status.moved(labelOf(view, id), sideLabel(set, "experts", topic)));
}

function drop(view: GradesView, set: GroupSet, id: string, target: string): void {
  const topic = droppedTopic(target);
  if (topic === null) move(view, set, id, target === "" ? null : Number(target));
  else changeTopic(view, set, id, topic);
}

/** A change draws the page again; the keyboard stays on the control that was used, or goes to the mixing when that is gone. */
function restoreFocus(view: GradesView, main: HTMLElement): void {
  const key = view.groupsFocus;
  view.groupsFocus = null;
  if (key === null) return;
  const find = (k: string) => main.querySelector<HTMLElement>(`[data-key="${k}"]`);
  (find(key) ?? find("action:mix") ?? find(FILL_KEY))?.focus({ preventScroll: true });
}
