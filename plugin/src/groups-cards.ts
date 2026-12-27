/** One group as a card: its name, its people with their jobs, and the lock. A locked group has no controls but the lock. */
import { setIcon, setTooltip } from "obsidian";
import { messages } from "../../src/core/index.js";
import { chooseJob, GROUP_NAME_MAX, hasPeople, isLockedPerson, nameGroup, type GroupSet } from "./groups.js";
import { expertGroups, sidesOf, topicCount, type GroupSide } from "./jigsaw.js";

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
  /** `key`: the control that was used. */
  choose: (id: string, key: string) => void;
  moveToTopic: (id: string, topic: number) => void;
  move: (id: string, target: number | null) => void;
  lock: (index: number, isLocked: boolean) => void;
  toggleAbsent: (id: string) => void;
}

const numbered = (set: GroupSet, index: number): string => (set.kind === "jigsaw" ? t.homeName : t.groupName)(index + 1);
export const groupLabel = (set: GroupSet, index: number): string => set.groups[index]?.name || numbered(set, index);

const topicLetter = (topic: number): string => String.fromCharCode(LETTER_A + topic);
export const expertName = (topic: number): string => t.expertName(topicLetter(topic));
/** The topic alone: its name, or "Thema A". */
export const topicLabel = (set: GroupSet, topic: number): string => set.topics[topic] ?? t.topicName(topicLetter(topic));
/** A group of either kind: "Stammgruppe 1", "Experten A: Klassen". */
export function sideLabel(set: GroupSet, side: GroupSide, index: number): string {
  if (side === "homes") return groupLabel(set, index);
  const topic = set.topics[index];
  return topic === undefined ? expertName(index) : `${expertName(index)}: ${topic}`;
}
/** "Zuerst: Expertengruppen". */
export const sideHeading = (set: GroupSet, side: GroupSide): string => (sidesOf(set)[0] === side ? t.first : t.then)(t.sides[side]);

const TOPIC = "topic-";
const topicTarget = (topic: number): string => `${TOPIC}${topic}`;
/** The topic of an expert card a person was dropped on; null for any other target. */
export const droppedTopic = (target: string): number | null => (target.startsWith(TOPIC) ? Number(target.slice(TOPIC.length)) : null);

/** "4 Gruppen zu 4 bis 5", "9 Paare", "4 Expertengruppen, 5 Stammgruppen" or that nobody has a group yet. */
export function sizeText(set: GroupSet): string {
  if (!hasPeople(set)) return t.notArranged(set.groups.length);
  if (set.kind === "jigsaw") return t.jigsawSizes(topicCount(set), set.groups.length);
  const sizes = set.groups.map((g) => g.members.length);
  const [from, to] = [Math.min(...sizes), Math.max(...sizes)];
  return from === 2 && to === 2 && sizes.length > 1 ? t.pairs(sizes.length) : t.sizes(sizes.length, from, to);
}

export function drawGroupCard(parent: HTMLElement, c: CardContext, index: number): void {
  const group = c.set.groups[index]!;
  const isLocked = group.isLocked === true;
  const card = parent.createEl("section", { cls: `classbinder-groups-card${isLocked ? " is-locked" : ""}`, attr: { "aria-label": groupLabel(c.set, index), ...(isLocked ? {} : { "data-group": String(index) }) } });
  drawHead(card, c, index, isLocked);
  for (const id of group.members) (isLocked ? drawLockedPerson : drawPerson)(card, c, id);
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
    const input = field.createEl("input", { type: "text", value: c.set.groups[index]!.name, placeholder: numbered(c.set, index), attr: { "aria-label": t.page.nameLabel(index + 1), maxlength: String(GROUP_NAME_MAX), "data-key": `name:${index}` } });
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

/** What stands behind the name of a person: "fehlt", the expert group of a jigsaw, or the job. */
const noteOf = (c: CardContext, id: string): string => {
  if (c.absent.has(id)) return t.page.absent;
  if (c.set.kind === "jigsaw") return expertName(c.set.topicOf[id]!);
  return c.set.roles[id] ?? "";
};

function drawLockedPerson(card: HTMLElement, c: CardContext, id: string): void {
  const row = card.createDiv({ cls: `classbinder-groups-person${c.absent.has(id) ? " is-absent" : ""}` });
  row.createSpan({ cls: "classbinder-groups-who", text: c.labelOf(id) });
  row.createSpan({ cls: "classbinder-groups-note", text: noteOf(c, id) });
}

function iconButton(row: HTMLElement, key: string, icon: string, label: string, tooltip: string, onClick: () => void): HTMLButtonElement {
  const el = row.createEl("button", { cls: "clickable-icon", attr: { type: "button", "data-key": key } });
  setIcon(el, icon);
  setTooltip(el, tooltip);
  el.setAttr("aria-label", label);
  el.addEventListener("click", onClick);
  return el;
}

function drawPerson(card: HTMLElement, c: CardContext, id: string): void {
  const who = c.labelOf(id);
  const isAbsent = c.absent.has(id);
  const row = card.createDiv({ cls: `classbinder-groups-person${isAbsent ? " is-absent" : ""}`, attr: { "data-person": id } });
  setIcon(row.createSpan({ cls: "classbinder-groups-grip", attr: { "aria-hidden": "true" } }), "grip-vertical");
  iconButton(row, `absent:${id}`, isAbsent ? "circle-minus" : "circle", t.page.absentLabel(who), t.page.absentTooltip, () => c.toggleAbsent(id)).setAttr("aria-pressed", String(isAbsent));
  row.createEl("button", { cls: "classbinder-groups-who", text: who, attr: { type: "button", "aria-pressed": String(c.chosen === id), "data-key": `who:${id}` } }).addEventListener("click", () => c.choose(id, `who:${id}`));
  if (isAbsent || c.set.kind === "jigsaw") row.createSpan({ cls: "classbinder-groups-note", text: noteOf(c, id) });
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

/** The expert groups of a jigsaw: people change their topic here, all the rest belongs to the home groups. */
export function drawExperts(box: HTMLElement, c: CardContext): void {
  expertGroups(c.set).forEach((people, topic) => {
    const card = box.createEl("section", { cls: "classbinder-groups-card", attr: { "aria-label": sideLabel(c.set, "experts", topic), "data-group": topicTarget(topic) } });
    card.createDiv({ cls: "classbinder-groups-head" }).createSpan({ cls: "classbinder-groups-name", text: sideLabel(c.set, "experts", topic) });
    for (const { id, home } of people) drawExpert(card, c, id, home);
    const chosen = c.chosen;
    if (chosen !== null && !people.some((p) => p.id === chosen)) {
      card.createDiv({ cls: "classbinder-groups-person" }).createEl("button", { cls: "classbinder-groups-link", text: t.page.putHere(c.labelOf(chosen)), attr: { type: "button" } }).addEventListener("click", () => c.moveToTopic(chosen, topic));
    } else if (people.length === 0) card.createDiv({ cls: "classbinder-groups-person classbinder-muted", text: t.page.empty });
  });
}

function drawExpert(card: HTMLElement, c: CardContext, id: string, home: number): void {
  const isAbsent = c.absent.has(id);
  const isLocked = isLockedPerson(c.set, id);
  const row = card.createDiv({ cls: `classbinder-groups-person${isAbsent ? " is-absent" : ""}`, attr: isLocked ? {} : { "data-person": id } });
  if (isLocked) row.createSpan({ cls: "classbinder-groups-who", text: c.labelOf(id) });
  else {
    const key = `who:${id}:topic`;
    setIcon(row.createSpan({ cls: "classbinder-groups-grip", attr: { "aria-hidden": "true" } }), "grip-vertical");
    row.createEl("button", { cls: "classbinder-groups-who", text: c.labelOf(id), attr: { type: "button", "aria-pressed": String(c.chosen === id), "data-key": key } }).addEventListener("click", () => c.choose(id, key));
  }
  row.createSpan({ cls: "classbinder-groups-note", text: isAbsent ? t.page.absent : groupLabel(c.set, home) });
}
