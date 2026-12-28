/** What the page of a set says about it: how far it is, a topic that is missing and the rules. */
import { setIcon } from "obsidian";
import { messages } from "../../src/core/index.js";
import { actionButton } from "./admin-rows.js";
import { brokenRules } from "./group-rules.js";
import { hasPeople, type GroupSet } from "./groups.js";
import { groupLabel, topicLabel } from "./groups-cards.js";
import { fitHomes, homesToday } from "./jigsaw-fit.js";
import { changeSet, constellationOf, mixInput } from "./groups-save.js";
import { currentIds } from "./lists-people.js";
import { divisionsOf, missingTopics, sidesOf, topicCount } from "./jigsaw.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.groups;

/** Topics nobody who is here stands for, per home group. */
export function drawMissingTopics(main: HTMLElement, set: GroupSet, absent: ReadonlySet<string>): void {
  if (set.kind !== "jigsaw") return;
  const here = set.groups.flatMap((g) => g.members).filter((id) => !absent.has(id)).length;
  if (topicCount(set) > here) return void drawWarning(main, t.page.tooManyTopics(topicCount(set), here));
  const gaps = set.groups.flatMap((g, index) => {
    const missing = g.members.length === 0 ? [] : missingTopics(set, g.members.filter((id) => !absent.has(id)));
    return missing.length === 0 ? [] : [t.page.missingIn(groupLabel(set, index), missing.map((topic) => topicLabel(set, topic)).join(", "))];
  });
  if (gaps.length === 0) return;
  drawWarning(main, t.page.missingTopics(gaps.join("; ")));
}

function drawWarning(main: HTMLElement, message: string): HTMLElement {
  const line = main.createDiv({ cls: "classbinder-groups-state is-warning" });
  setIcon(line.createSpan({ cls: "classbinder-groups-broken", attr: { "aria-hidden": "true" } }), "alert-triangle");
  line.createSpan({ text: message });
  return line;
}

const ADJUST_KEY = "action:adjust";

/** Whether the home groups of a jigsaw still go with the people of today; the teacher decides whether they are adjusted. True when the line stands there. */
export function drawHomesToday(view: GradesView, main: HTMLElement, set: GroupSet, absent: ReadonlySet<string>): boolean {
  const today = homesToday(set, currentIds(view, set.className), absent);
  if (today === null) return false;
  const line = drawWarning(main, [t.page.homesToday(today), today.canAdjust ? "" : t.page.homesLocked].filter(Boolean).join(" "));
  if (!today.canAdjust) return true;
  const adjust = () => {
    view.groupsFocus = ADJUST_KEY;
    void changeSet(view, set.id, (s) => fitHomes(s, mixInput(view, s)), t.status.adjusted);
  };
  actionButton(line, { label: t.page.adjust, icon: "refresh-cw", key: ADJUST_KEY, isPrimary: false, onClick: adjust });
  return true;
}

/** In a jigsaw the kind of groups in which a rule fails, unless it fails in both. */
function ruleText(set: GroupSet, rule: ReturnType<typeof brokenRules>[number]): string {
  const name = t.rules.names[rule.kind];
  const sides = sidesOf(set);
  return sides.length > 1 && rule.at.length === 1 ? t.page.ruleIn(name, t.sides[sides[rule.at[0]!]!]) : name;
}

/** How far the groups are. */
export function drawState(main: HTMLElement, set: GroupSet, count: { open: number; placed: number }): void {
  const [state, hint] = !hasPeople(set) ? [t.page.allOpen, t.page.allOpenHint] : count.open > 0 ? [t.page.someOpen(count.placed, count.open), t.page.someOpenHint] : [t.page.noneOpen, t.page.noneOpenHint];
  const line = main.createDiv({ cls: "classbinder-groups-state" });
  line.createEl("strong", { text: state });
  line.createSpan({ text: hint });
}

/**
 * The constellation rules: the switch, the way to them and whether they are kept. Never whom they are about, so the class
 * may see the line. While they are off the verdict only keeps its place, so nothing moves under the pointer.
 */
export function drawRules(view: GradesView, main: HTMLElement, set: GroupSet, isComplete: boolean, openRules: () => void): void {
  const rules = main.createDiv({ cls: "classbinder-groups-state classbinder-groups-rules" });
  const label = rules.createEl("label", { cls: "classbinder-check" });
  const box = label.createEl("input", { type: "checkbox", attr: { "data-key": "use-rules" } });
  box.checked = set.usesRules;
  label.createSpan({ text: t.page.useRules });
  box.addEventListener("change", () => {
    view.groupsFocus = "use-rules";
    void changeSet(view, set.id, (s) => ({ ...s, usesRules: box.checked }), t.status.mixingSaved);
  });
  rules.createEl("button", { cls: "classbinder-groups-link", text: t.page.rulesLink, attr: { type: "button" } }).addEventListener("click", openRules);
  if (hasPeople(set) && isComplete) drawVerdict(view, rules, set);
}

function drawVerdict(view: GradesView, rules: HTMLElement, set: GroupSet): void {
  const broken = brokenRules(divisionsOf(set), constellationOf(view, set));
  const isKept = broken.length === 0;
  const verdict = rules.createSpan({ cls: `classbinder-groups-verdict${set.usesRules ? "" : " is-off"}` });
  setIcon(verdict.createSpan({ cls: isKept ? "classbinder-groups-kept" : "classbinder-groups-broken", attr: { "aria-hidden": "true" } }), isKept ? "check" : "alert-triangle");
  verdict.createSpan({ text: isKept ? t.page.rulesKept : t.page.rulesBroken(broken.map((rule) => ruleText(set, rule)).join(", ")) });
}
