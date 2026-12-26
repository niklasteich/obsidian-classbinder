/** Who stands on a list and how they are shown: a name while names are shown, else the code. */
import { participantsOf, type Checklist, type Participant } from "./lists.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

export const membersOf = (view: GradesView, className: string) => view.notesClasses.find((c) => c.name === className)?.members ?? [];

export const labelOf = (view: GradesView, id: string): string => (view.plugin.settings.showNames ? (view.names.get(id) ?? id) : id);

const sortKeyOf = (view: GradesView, id: string) => (view.plugin.settings.showNames ? (view.sortKeys.get(id) ?? labelOf(view, id)) : id);
export const byPerson = (view: GradesView) => (a: string, b: string) => sortKeyOf(view, a).localeCompare(sortKeyOf(view, b), "de");

/** The class today: who has joined and not left. */
export function currentIds(view: GradesView, className: string): string[] {
  const now = today();
  return membersOf(view, className).filter((m) => m.from <= now && (m.to === undefined || m.to >= now)).map((m) => m.studentId).sort(byPerson(view));
}

/** Who is on the list today, in the order of the class list. */
export function peopleOf(view: GradesView, list: Checklist): Participant[] {
  const order = byPerson(view);
  return participantsOf(list, membersOf(view, list.className), today()).sort((a, b) => order(a.studentId, b.studentId));
}
