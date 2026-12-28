/** Changing the groups from the view: always from the state saved last, with undo, and without losing the place on the page. */
import { absentToday, saveAbsent } from "./absences.js";
import type { WriteOutcome } from "./dialog-save.js";
import { passJobsOn } from "./group-jobs.js";
import type { MixInput } from "./group-mix.js";
import { rulesOfClass, type Constellation, type GroupRules } from "./group-rules.js";
import { arrangedOn, forClass, groupsBefore, hasPeople, type GroupSet } from "./groups.js";
import { groupRulesChange, groupSetChange } from "./groups-store.js";
import { currentIds } from "./lists-people.js";
import { messages } from "../../src/core/index.js";
import { Notice } from "obsidian";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";
import { inOrder } from "./view-write.js";

const t = messages.plugin.groups;

/** The set as it stands for the class of today; undefined when it is gone. */
export function setOf(view: GradesView, id: string): GroupSet | undefined {
  const set = view.groups.sets.find((s) => s.id === id);
  return set && forClass(set, currentIds(view, set.className));
}

export const absentNow = (view: GradesView): Set<string> => absentToday(view.app, today());

export const constellationOf = (view: GradesView, set: GroupSet): Constellation => ({ order: view.groups.rules.order, people: rulesOfClass(view.groups.rules, set.className), before: groupsBefore(set, view.groups.sets) });

export const mixInput = (view: GradesView, set: GroupSet): MixInput => ({ people: currentIds(view, set.className), absent: absentNow(view), constellation: constellationOf(view, set), random: Math.random });

/** The first people of an empty set make it one of today; a later correction does not. */
export const begunToday = (set: GroupSet): GroupSet => (hasPeople(set) ? set : arrangedOn(set, today()));

/** Changes a set as it is saved now, not as it was drawn; what changes nothing is not written. */
export function changeSet(view: GradesView, id: string, change: (set: GroupSet) => GroupSet, status: string): Promise<WriteOutcome> {
  return inOrder(view, async () => {
    const set = setOf(view, id);
    if (!set) return "stale";
    const next = change(set);
    if (JSON.stringify(next) === JSON.stringify(set)) return "saved";
    return keepingPlace(view, () => view.write([groupSetChange(view.store!.root, id, next)], status));
  });
}

/** Where the groups begin: who is still open stands above them and comes and goes. */
const lineOf = (view: GradesView): number => view.contentEl.querySelector<HTMLElement>(".classbinder-groups-line")?.offsetTop ?? 0;

/** Further down the page the groups stay where they are on the screen, even when the open people above them are gone. */
async function keepingPlace<T>(view: GradesView, action: () => Promise<T>): Promise<T> {
  const top = view.contentEl.scrollTop;
  const line = lineOf(view);
  const result = await action();
  view.contentEl.scrollTop = top === 0 ? 0 : top + lineOf(view) - line;
  return result;
}

/** The page is drawn again without a change to a file (a person chosen, somebody absent). */
export function redraw(view: GradesView, status?: string): void {
  const top = view.contentEl.scrollTop;
  if (status !== undefined) view.status = { message: status, canUndo: false };
  view.render();
  view.contentEl.scrollTop = top;
}

export function changeRules(view: GradesView, change: (rules: GroupRules) => GroupRules | null): Promise<WriteOutcome> {
  return inOrder(view, async () => {
    if (view.groups.areRulesBroken) {
      new Notice(t.rulesLocked);
      return "failed";
    }
    const next = change(view.groups.rules);
    return next === null ? "saved" : keepingPlace(view, () => view.write([groupRulesChange(view.store!.root, next)], t.status.rulesSaved));
  });
}

/** Notes who of the class is absent today. In the open set, whoever is missing hands the job on. */
export async function setAbsent(view: GradesView, setId: string, absent: ReadonlySet<string>): Promise<WriteOutcome> {
  const before = absentNow(view);
  const set = setOf(view, setId);
  const inClass = new Set(set ? currentIds(view, set.className) : []);
  const all = new Set([...[...before].filter((id) => !inClass.has(id)), ...absent]);
  saveAbsent(view.app, today(), all);
  const missing = [...absent].filter((id) => !before.has(id));
  const outcome = missing.length === 0 ? "saved" : await changeSet(view, setId, (s) => missing.reduce((next, id) => passJobsOn(next, id, all), s), t.status.absent);
  redraw(view, outcome === "saved" && !view.status?.canUndo ? t.status.absent : undefined);
  return outcome;
}
