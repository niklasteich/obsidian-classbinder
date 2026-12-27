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
  toggleAbsent: (id: string, key: string) => void;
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
  if (group.members.length === 0) card.createDiv({ cls: "classbinder-groups-person classbinder-muted", text: t.page.empty });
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
  const { chosen } = c;
  if (chosen !== null && !isLocked && !c.set.groups[index]!.members.includes(chosen)) return drawPutHere(head, c.labelOf(chosen), label, () => c.move(chosen, index));
  if (c.set.groups[index]!.members.length === 0 && !isLocked) return;
  const lock = head.createEl("button", { cls: "clickable-icon classbinder-groups-lock", attr: { type: "button", "aria-pressed": String(isLocked), "data-key": `lock:${index}` } });
  if (isLocked) lock.createSpan({ text: t.page.locked });
  setIcon(lock.createSpan({ cls: "classbinder-button-icon" }), isLocked ? "lock" : "lock-open");
  setTooltip(lock, isLocked ? t.page.unlock : t.page.lock);
  lock.setAttr("aria-label", (isLocked ? t.page.unlockLabel : t.page.lockLabel)(label));
  lock.addEventListener("click", () => c.lock(index, !isLocked));
}

/** While a name is marked, every other group offers to take it in. It stands in the head, so nothing on the page moves. */
function drawPutHere(head: HTMLElement, who: string, group: string, onClick: () => void): void {
  const el = head.createEl("button", { cls: "classbinder-button classbinder-groups-put", text: t.page.putHere, attr: { type: "button", "aria-label": t.page.putHereLabel(who, group) } });
  el.addEventListener("click", onClick);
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

/** `expert`: the row stands among the experts and names the home group; its keys differ, as the person may stand on the page twice. */
function drawPerson(card: HTMLElement, c: CardContext, id: string, expert?: { home: number }): void {
  const who = c.labelOf(id);
  const isAbsent = c.absent.has(id);
  const key = (name: string) => `${name}:${id}${expert ? ":topic" : ""}`;
  const row = card.createDiv({ cls: `classbinder-groups-person${isAbsent ? " is-absent" : ""}`, attr: { "data-person": id } });
  setIcon(row.createSpan({ cls: "classbinder-groups-grip", attr: { "aria-hidden": "true" } }), "grip-vertical");
  const absent = iconButton(row, key("absent"), "user-x", t.page.absentLabel(who), t.page.absentTooltip, () => c.toggleAbsent(id, key("absent")));
  absent.addClass("classbinder-groups-absent");
  absent.setAttr("aria-pressed", String(isAbsent));
  row.createEl("button", { cls: "classbinder-groups-who", text: who, attr: { type: "button", "aria-pressed": String(c.chosen === id), "data-key": key("who") } }).addEventListener("click", () => c.choose(id, key("who")));
  if (isAbsent || c.set.kind === "jigsaw") row.createSpan({ cls: "classbinder-groups-note", text: expert && !isAbsent ? groupLabel(c.set, expert.home) : noteOf(c, id) });
  else if (c.set.jobs.length > 0) drawJob(row, c, id);
  iconButton(row, key("out"), "x", t.page.takeOutLabel(who), t.page.takeOut, () => c.move(id, null));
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

/** The expert groups of a jigsaw. Names and locks belong to the home groups; who is in a locked one cannot be moved here either. */
export function drawExperts(box: HTMLElement, c: CardContext): void {
  expertGroups(c.set).forEach((people, topic) => {
    const label = sideLabel(c.set, "experts", topic);
    const card = box.createEl("section", { cls: "classbinder-groups-card", attr: { "aria-label": label, "data-group": topicTarget(topic) } });
    const head = card.createDiv({ cls: "classbinder-groups-head" });
    head.createSpan({ cls: "classbinder-groups-name", text: label });
    const { chosen } = c;
    if (chosen !== null && !people.some((p) => p.id === chosen)) drawPutHere(head, c.labelOf(chosen), label, () => c.moveToTopic(chosen, topic));
    for (const { id, home } of people) {
      if (isLockedPerson(c.set, id)) drawLockedExpert(card, c, id, home);
      else drawPerson(card, c, id, { home });
    }
    if (people.length === 0) card.createDiv({ cls: "classbinder-groups-person classbinder-muted", text: t.page.empty });
  });
}

function drawLockedExpert(card: HTMLElement, c: CardContext, id: string, home: number): void {
  const row = card.createDiv({ cls: `classbinder-groups-person${c.absent.has(id) ? " is-absent" : ""}` });
  row.createSpan({ cls: "classbinder-groups-who", text: c.labelOf(id) });
  setIcon(row.createSpan({ cls: "classbinder-groups-pencil", attr: { "aria-hidden": "true" } }), "lock");
  row.createSpan({ cls: "classbinder-groups-note", text: c.absent.has(id) ? t.page.absent : groupLabel(c.set, home) });
}
