/** Whether an entry of the constellation rules says something new and fits the others of its class. Pure functions. */
import { PEOPLE_KINDS, type ClassRules, type PeopleKind } from "./group-rules.js";

/** What is wrong with an entry: another one says the same, or these people stand against an entry of another kind. */
export type EntryProblem = { isDouble: true } | { isDouble: false; against: PeopleKind; people: string[] };

type Entry = readonly string[];
const shares = (a: Entry, b: Entry): boolean => a.some((id) => b.includes(id));

/** Everybody who ends up in one group with these people: whoever belongs to one of them belongs to all. */
function bound(together: readonly Entry[], people: Entry): string[] {
  const all = new Set(people);
  let left = [...together];
  for (let next = left.filter((e) => shares(e, [...all])); next.length > 0; next = left.filter((e) => shares(e, [...all]))) {
    for (const id of next.flat()) all.add(id);
    left = left.filter((e) => !next.includes(e));
  }
  return [...all];
}

/** The first two of these people who belong into one group; null when there are none. */
function boundPair(together: readonly Entry[], people: Entry): string[] | null {
  for (const id of people) {
    const group = bound(together, [id]);
    const other = people.find((p) => p !== id && group.includes(p));
    if (other !== undefined) return [id, other];
  }
  return null;
}

const DOUBLE: Record<PeopleKind, (entries: readonly Entry[], people: Entry) => boolean> = {
  apart: (entries, people) => people.every((a, i) => people.slice(i + 1).every((b) => entries.some((e) => e.includes(a) && e.includes(b)))),
  together: (entries, people) => people.every((id) => bound(entries, people.slice(0, 1)).includes(id)),
  // Part of a larger entry still says something of its own here.
  spread: (entries, people) => entries.some((e) => e.length === people.length && people.every((id) => e.includes(id))),
};

/** The problem of an entry with the others; null when there is none. */
export function entryProblem(others: ClassRules, kind: PeopleKind, people: Entry): EntryProblem | null {
  const against = (rule: PeopleKind, who: string[] | null | undefined): EntryProblem | null => (who ? { isDouble: false, against: rule, people: who } : null);
  const isBound = (entry: Entry, group: Entry) => entry.every((id) => group.includes(id));
  if (kind === "together") {
    const group = bound(others.together, people);
    const apart = others.apart.map((e) => e.filter((id) => group.includes(id))).find((e) => e.length > 1);
    const conflict = against("apart", apart) ?? against("spread", others.spread.find((e) => isBound(e, group)));
    if (conflict) return conflict;
  }
  if (DOUBLE[kind](others[kind], people)) return { isDouble: true };
  if (kind === "apart") return against("together", boundPair(others.together, people));
  if (kind === "spread" && isBound(people, bound(others.together, people.slice(0, 1)))) return against("together", [...people]);
  return null;
}

/** The problem of an entry that is saved already, among all others. */
export function savedEntryProblem(rules: ClassRules, kind: PeopleKind, index: number): EntryProblem | null {
  const others = Object.fromEntries(PEOPLE_KINDS.map((k) => [k, k === kind ? rules[k].filter((_, i) => i !== index) : rules[k]])) as ClassRules;
  return entryProblem(others, kind, rules[kind][index]!);
}
