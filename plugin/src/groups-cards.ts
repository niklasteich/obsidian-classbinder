/** One group as a card: its name, its people with their jobs, and the lock. A locked group has no controls but the lock. */
import { setIcon, setTooltip } from "obsidian";
import { messages } from "../../src/core/index.js";
import { chooseJob, expertGroups, GROUP_NAME_MAX, hasPeople, nameGroup, topicAt, topicCount, type GroupSet } from "./groups.js";

const t = messages.plugin.groups;
const LETTER_A = 65;

export interface CardContext {
  set: GroupSet;
  absent: ReadonlySet<string>;
  /** The person marked by a tap: the next name changes places with it, a group takes it in. */
  chosen: string | null;
  labelOf: (id: string) => string;
  /** Saves a change; the control with the key keeps the focus. */
  change: (key: string, next: (set: GroupSet) => GroupSet, status: string) => void;
  choose: (id: string) => void;
  move: (id: string, target: number | null) => void;
  lock: (index: number, isLocked: boolean) => void;
  toggleAbsent: (id: string) => void;
}

export const groupLabel = (set: GroupSet, index: number): string => set.groups[index]?.name || t.groupName(index + 1);

export const topicLetter = (topic: number): string => String.fromCharCode(LETTER_A + topic);
/** "A: Klassen", or "Thema A" without a name. */
export const topicLabel = (set: GroupSet, topic: number): string => {
  const name = set.topics[topic];
  return name === undefined ? t.page.topicLetter(topicLetter(topic)) : t.page.topicNamed(topicLetter(topic), name);
};

/** "4 Gruppen zu 4 bis 5", "9 Paare" or that nobody has a group yet. */
export function sizeText(set: GroupSet): string {
  if (!hasPeople(set)) return t.notArranged(set.groups.length);
  const sizes = set.groups.map((g) => g.members.length);
  const [from, to] = [Math.min(...sizes), Math.max(...sizes)];
  return from === 2 && to === 2 && sizes.length > 1 ? t.pairs(sizes.length) : t.sizes(sizes.length, from, to);
}

export function drawGroupCard(parent: HTMLElement, c: CardContext, index: number): void {
  const group = c.set.groups[index]!;
  const isLocked = group.isLocked === true;
  const card = parent.createEl("section", { cls: `classbinder-groups-card${isLocked ? " is-locked" : ""}`, attr: { "aria-label": groupLabel(c.set, index), ...(isLocked ? {} : { "data-group": String(index) }) } });
  drawHead(card, c, index, isLocked);
  group.members.forEach((id, place) => (isLocked ? drawLockedPerson : drawPerson)(card, c, id, { index, place }));
  if (c.chosen !== null && !isLocked && !group.members.includes(c.chosen)) {
    const id = c.chosen;
    card.createDiv({ cls: "classbinder-groups-person" }).createEl("button", { cls: "classbinder-groups-link", text: t.page.putHere(c.labelOf(id)), attr: { type: "button" } }).addEventListener("click", () => c.move(id, index));
  } else if (group.members.length === 0) card.createDiv({ cls: "classbinder-groups-person classbinder-muted", text: t.page.empty });
}

function drawHead(card: HTMLElement, c: CardContext, index: number, isLocked: boolean): void {
  const label = groupLabel(c.set, index);
  const head = card.createDiv({ cls: "classbinder-groups-head" });
  if (isLocked) head.createSpan({ cls: "classbinder-groups-name", text: label });
  else {
    const field = head.createEl("label", { cls: "classbinder-groups-name", attr: { title: t.page.nameTooltip } });
    setIcon(field.createSpan({ cls: "classbinder-groups-pencil", attr: { "aria-hidden": "true" } }), "pencil");
    const input = field.createEl("input", { type: "text", value: c.set.groups[index]!.name, placeholder: t.groupName(index + 1), attr: { "aria-label": t.page.nameLabel(index + 1), maxlength: String(GROUP_NAME_MAX), "data-key": `name:${index}` } });
    input.addEventListener("change", () => c.change(`name:${index}`, (s) => nameGroup(s, index, input.value), t.status.named));
    input.addEventListener("keydown", (event) => event.key === "Enter" && input.blur());
  }
  if (c.set.groups[index]!.members.length === 0 && !isLocked) return;
  const lock = head.createEl("button", { cls: "clickable-icon classbinder-groups-lock", attr: { type: "button", "aria-pressed": String(isLocked), "data-key": `lock:${index}` } });
  if (isLocked) lock.createSpan({ text: t.page.locked });
  setIcon(lock.createSpan({ cls: "classbinder-button-icon" }), isLocked ? "lock" : "lock-open");
  setTooltip(lock, isLocked ? t.page.unlock : t.page.lock);
  lock.setAttr("aria-label", (isLocked ? t.page.unlockLabel : t.page.lockLabel)(label));
  lock.addEventListener("click", () => c.lock(index, !isLocked));
}

interface Place {
  index: number;
  place: number;
}

/** What stands behind the name of a person: "fehlt", the topic of a jigsaw, or the job. */
const noteOf = (c: CardContext, id: string, at: Place): string => {
  if (c.absent.has(id)) return t.page.absent;
  if (c.set.kind === "jigsaw") return t.page.topicLetter(topicLetter(topicAt(at.place, at.index, topicCount(c.set))));
  return c.set.roles[id] ?? "";
};

function drawLockedPerson(card: HTMLElement, c: CardContext, id: string, at: Place): void {
  const row = card.createDiv({ cls: `classbinder-groups-person${c.absent.has(id) ? " is-absent" : ""}` });
  row.createSpan({ cls: "classbinder-groups-who", text: c.labelOf(id) });
  row.createSpan({ cls: "classbinder-groups-note", text: noteOf(c, id, at) });
}

function iconButton(row: HTMLElement, key: string, icon: string, label: string, tooltip: string, onClick: () => void): HTMLButtonElement {
  const el = row.createEl("button", { cls: "clickable-icon", attr: { type: "button", "data-key": key } });
  setIcon(el, icon);
  setTooltip(el, tooltip);
  el.setAttr("aria-label", label);
  el.addEventListener("click", onClick);
  return el;
}

function drawPerson(card: HTMLElement, c: CardContext, id: string, at: Place): void {
  const who = c.labelOf(id);
  const isAbsent = c.absent.has(id);
  const row = card.createDiv({ cls: `classbinder-groups-person${isAbsent ? " is-absent" : ""}`, attr: { "data-person": id } });
  setIcon(row.createSpan({ cls: "classbinder-groups-grip", attr: { "aria-hidden": "true" } }), "grip-vertical");
  iconButton(row, `absent:${id}`, isAbsent ? "circle-minus" : "circle", t.page.absentLabel(who), t.page.absentTooltip, () => c.toggleAbsent(id)).setAttr("aria-pressed", String(isAbsent));
  row.createEl("button", { cls: "classbinder-groups-who", text: who, attr: { type: "button", "aria-pressed": String(c.chosen === id), "data-key": `who:${id}` } }).addEventListener("click", () => c.choose(id));
  if (isAbsent || c.set.kind === "jigsaw") row.createSpan({ cls: "classbinder-groups-note", text: noteOf(c, id, at) });
  else if (c.set.jobs.length > 0) drawJob(row, c, id);
  iconButton(row, `out:${id}`, "x", t.page.takeOutLabel(who), t.page.takeOut, () => c.move(id, null));
}

function drawJob(row: HTMLElement, c: CardContext, id: string): void {
  const who = c.labelOf(id);
  const own = c.set.roles[id] ?? "";
  const select = row.createEl("select", { cls: "dropdown", attr: { "aria-label": t.page.jobLabel(who), "data-key": `job:${id}` } });
  select.createEl("option", { value: "", text: t.page.noJob });
  for (const job of new Set([...c.set.jobs, ...(own === "" ? [] : [own])])) select.createEl("option", { value: job, text: job });
  select.value = own;
  select.addEventListener("change", () => c.change(`job:${id}`, (s) => chooseJob(s, id, select.value), t.status.job(who)));
}

/** The expert groups of a jigsaw, to read only: they follow from the home groups. */
export function drawExperts(box: HTMLElement, set: GroupSet, labelOf: (id: string) => string): void {
  box.addClass("classbinder-groups");
  box.addClass("is-experts");
  expertGroups(set).forEach((people, topic) => {
    const card = box.createEl("section", { cls: "classbinder-groups-card" });
    card.createDiv({ cls: "classbinder-groups-head" }).createSpan({ cls: "classbinder-groups-name", text: topicLabel(set, topic) });
    for (const { id, home } of people) {
      const row = card.createDiv({ cls: "classbinder-groups-person" });
      row.createSpan({ cls: "classbinder-groups-who", text: labelOf(id) });
      row.createSpan({ cls: "classbinder-groups-note", text: t.page.goesTo(groupLabel(set, home)) });
    }
  });
}
