/** What the page of a set says about it: how far it is, a topic that is missing, and, only after a click, the rules and the help. */
import { setIcon } from "obsidian";
import { messages } from "../../src/core/index.js";
import { brokenRules } from "./group-rules.js";
import { hasPeople, type GroupSet } from "./groups.js";
import { groupLabel, topicLabel } from "./groups-cards.js";
import { changeSet, constellationOf, redraw } from "./groups-save.js";
import { divisionsOf, missingTopics, sidesOf, topicCount } from "./jigsaw.js";
import type { GradesView } from "./view.js";
import { button } from "./view-widgets.js";

const t = messages.plugin.groups;

/** Topics nobody who is here stands for, per home group. */
export function drawMissingTopics(main: HTMLElement, set: GroupSet, absent: ReadonlySet<string>): void {
  if (set.kind !== "jigsaw") return;
  const here = set.groups.flatMap((g) => g.members).filter((id) => !absent.has(id)).length;
  if (topicCount(set) > here) return drawWarning(main, t.page.tooManyTopics(topicCount(set), here));
  const gaps = set.groups.flatMap((g, index) => {
    const missing = g.members.length === 0 ? [] : missingTopics(set, g.members.filter((id) => !absent.has(id)));
    return missing.length === 0 ? [] : [t.page.missingIn(groupLabel(set, index), missing.map((topic) => topicLabel(set, topic)).join(", "))];
  });
  if (gaps.length === 0) return;
  drawWarning(main, t.page.missingTopics(gaps.join("; ")));
}

function drawWarning(main: HTMLElement, message: string): void {
  const line = main.createDiv({ cls: "classbinder-groups-state is-warning" });
  setIcon(line.createSpan({ cls: "classbinder-groups-broken", attr: { "aria-hidden": "true" } }), "alert-triangle");
  line.createSpan({ text: message });
}

/** In a jigsaw the kind of groups in which a rule fails, unless it fails in both. */
function ruleText(set: GroupSet, rule: ReturnType<typeof brokenRules>[number]): string {
  const name = t.rules.names[rule.kind];
  const sides = sidesOf(set);
  return sides.length > 1 && rule.at.length === 1 ? t.page.ruleIn(name, t.sides[sides[rule.at[0]!]!]) : name;
}

/** How far the groups are, with two icons behind it: rules and help open only on a click, as the class may see this page. */
export function drawState(view: GradesView, main: HTMLElement, set: GroupSet, count: { open: number; placed: number }, openRules: () => void): void {
  const isDrawn = hasPeople(set);
  const [state, hint] = !isDrawn ? [t.page.allOpen, t.page.allOpenHint] : count.open > 0 ? [t.page.someOpen(count.placed, count.open), t.page.someOpenHint] : [t.page.noneOpen, t.page.noneOpenHint];
  const line = main.createDiv({ cls: "classbinder-groups-state" });
  line.createEl("strong", { text: state });
  line.createSpan({ text: hint });
  const broken = isDrawn && count.open === 0 && set.usesRules ? brokenRules(divisionsOf(set), constellationOf(view, set)) : null;
  const icons = line.createDiv({ cls: "classbinder-groups-icons" });
  const toggle = (part: "rules" | "help", icon: string, label: string) => {
    const isOpen = view.groupsOpen === part;
    const el = button(view, icons, { label, icon, iconOnly: true, tooltip: label, onClick: () => {
      view.groupsOpen = isOpen ? null : part;
      view.groupsFocus = `open:${part}`;
      redraw(view);
    } });
    el.setAttr("aria-expanded", String(isOpen));
    el.setAttr("data-key", `open:${part}`);
    return el;
  };
  const hasNotice = broken !== null && broken.length > 0;
  toggle("rules", "sliders-horizontal", hasNotice ? t.page.mixingNotice : t.page.mixing).toggleClass("has-notice", hasNotice);
  toggle("help", "circle-help", t.page.helpLabel);
  if (view.groupsOpen === "rules") drawRules(view, main, set, broken, openRules);
  if (view.groupsOpen === "help") drawHelp(main, set);
}

function drawRules(view: GradesView, main: HTMLElement, set: GroupSet, broken: ReturnType<typeof brokenRules> | null, openRules: () => void): void {
  const rules = main.createDiv({ cls: "classbinder-groups-state classbinder-groups-details" });
  if (broken !== null) {
    setIcon(rules.createSpan({ cls: broken.length > 0 ? "classbinder-groups-broken" : "classbinder-groups-kept", attr: { "aria-hidden": "true" } }), broken.length > 0 ? "alert-triangle" : "check");
    rules.createSpan({ text: broken.length > 0 ? t.page.rulesBroken(broken.map((rule) => ruleText(set, rule)).join(", ")) : t.page.rulesKept });
  }
  const label = rules.createEl("label", { cls: "classbinder-check" });
  const box = label.createEl("input", { type: "checkbox", attr: { "data-key": "use-rules" } });
  box.checked = set.usesRules;
  label.createSpan({ text: t.page.useRules });
  box.addEventListener("change", () => {
    view.groupsFocus = "use-rules";
    void changeSet(view, set.id, (s) => ({ ...s, usesRules: box.checked }), t.status.mixingSaved);
  });
  rules.createEl("button", { cls: "classbinder-groups-link", text: t.page.rulesLink, attr: { type: "button" } }).addEventListener("click", openRules);
}

function drawHelp(main: HTMLElement, set: GroupSet): void {
  const list = main.createEl("ul", { cls: "classbinder-groups-details classbinder-groups-help" });
  for (const line of [...(hasPeople(set) ? t.page.help : []), t.page.helpNames]) list.createEl("li", { text: line });
}
