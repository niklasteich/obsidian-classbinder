import type { Hint } from "../errors.js";
import { entryNames } from "../grading/entry-names.js";
import { messages } from "../messages.js";
import type { Entry } from "../schemas/entries.js";
import type { Category } from "../schemas/profile.js";
import { OPEN_END, type Membership } from "../schemas/records.js";

/** Hints for dated entries outside the memberships of one student in one course: after the last day, or before the first. */
export function membershipHints(entries: readonly Entry[], periods: readonly Membership[], categories: readonly Category[]): Hint[] {
  if (periods.length === 0) return [];
  const isCovered = (date: string) => periods.some((p) => p.from <= date && date <= (p.to ?? OPEN_END));
  const before = new Map<string, Entry[]>();
  const after = new Map<string, Entry[]>();
  for (const entry of entries) {
    const { date } = entry;
    if (date === undefined || isCovered(date)) continue;
    const lastDay = periods.map((p) => p.to ?? OPEN_END).filter((to) => to < date).sort().at(-1);
    const [groups, day] = lastDay === undefined ? [before, periods.map((p) => p.from).sort()[0]!] : [after, lastDay];
    groups.set(day, [...(groups.get(day) ?? []), entry]);
  }
  const hintsOf = (groups: Map<string, Entry[]>, say: (names: string[], day: string) => string): Hint[] =>
    [...groups].map(([day, found]) => ({ code: "W06", message: say(entryNames(found, categories), messages.format.date(day)) }));
  return [...hintsOf(before, messages.hints.beforeJoining), ...hintsOf(after, messages.hints.afterLeaving)];
}
