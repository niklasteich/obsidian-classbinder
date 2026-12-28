/** Adjusting the home groups of a jigsaw to the people who are here today, with as few people moved as possible. */
import { costOf } from "./group-rules.js";
import type { MixInput } from "./group-mix.js";
import { hasPeople, type GroupSet } from "./groups.js";
import { divisionsOf, missingTopics, topicCount, topicsIn, withTopics } from "./jigsaw.js";
import { homeCount } from "./jigsaw-plan.js";

export interface HomesToday {
  here: number;
  topics: number;
  /** How many home groups fit the people of today, and how many there are. */
  wanted: number;
  existing: number;
  /** False when locked groups are in the way. */
  canAdjust: boolean;
}

/** Null when the number of home groups fits, nobody is in one yet, or there are too few people for the topics. */
export function homesToday(set: GroupSet, people: readonly string[], absent: ReadonlySet<string>): HomesToday | null {
  const here = people.filter((id) => !absent.has(id)).length;
  const topics = topicCount(set);
  if (set.kind !== "jigsaw" || !hasPeople(set) || here < topics) return null;
  const [wanted, existing] = [homeCount(here, topics), set.groups.length];
  if (wanted === existing) return null;
  const open = set.groups.filter((g) => !g.isLocked).length;
  return { here, topics, wanted, existing, canAdjust: open > (existing > wanted ? 1 : 0) };
}

type Input = Pick<MixInput, "people" | "absent" | "constellation">;

const present = (members: readonly string[], input: Input): string[] => members.filter((id) => !input.absent.has(id));

const moved = (set: GroupSet, id: string, to: number): GroupSet => ({ ...set, groups: set.groups.map((g, i) => ({ ...g, members: i === to ? [...g.members.filter((m) => m !== id), id] : g.members.filter((m) => m !== id) })) });

/** The entry with the lowest rank, compared number by number. */
function lowest<T>(all: readonly T[], rank: (one: T) => number[]): T | undefined {
  const ranked = all.map((one) => ({ one, rank: rank(one) }));
  ranked.sort((a, b) => a.rank.map((n, i) => n - b.rank[i]!).find((n) => n !== 0) ?? 0);
  return ranked[0]?.one;
}

const ruleCost = (set: GroupSet, input: Input): number => (set.usesRules ? costOf(divisionsOf(set), input.constellation) : 0);

/** Puts people without a group where their topic is missing, else into the smallest group. */
function rehomed(set: GroupSet, people: readonly string[], input: Input): GroupSet {
  let next = set;
  const left = [...people];
  const isMissing = (id: string, i: number) => !input.absent.has(id) && missingTopics(next, present(next.groups[i]!.members, input)).includes(next.topicOf[id]!);
  while (left.length > 0) {
    const seats = left.flatMap((id) => next.groups.flatMap((g, to) => (g.isLocked ? [] : [{ id, to }])));
    const seat = lowest(seats, ({ id, to }) => [isMissing(id, to) ? 0 : 1, input.absent.has(id) ? 1 : 0, present(next.groups[to]!.members, input).length, next.groups[to]!.members.length, ruleCost(moved(next, id, to), input)])!;
    next = moved(next, seat.id, seat.to);
    left.splice(left.indexOf(seat.id), 1);
  }
  return next;
}

/** Takes away the open group with the fewest people; one with a name stays rather than one without. */
function withoutOne(set: GroupSet, input: Input): GroupSet {
  const at = lowest(set.groups.flatMap((g, i) => (g.isLocked ? [] : [i])), (i) => [present(set.groups[i]!.members, input).length, set.groups[i]!.members.length, set.groups[i]!.name === "" ? 0 : 1, -i])!;
  return rehomed({ ...set, groups: set.groups.filter((_, i) => i !== at) }, set.groups[at]!.members, input);
}

/** Fills groups that have fewer people than topics from those that can spare somebody, as far as those who are still open will not do. */
function balanced(set: GroupSet, open: number, input: Input): GroupSet {
  const topics = topicCount(set);
  const hereIn = (now: GroupSet, i: number) => present(now.groups[i]!.members, input);
  const places = set.groups.flatMap((g, i) => (g.isLocked ? [] : [i]));
  const lacking = places.reduce((sum, i) => sum + Math.max(0, topics - hereIn(set, i).length), 0);
  let next = set;
  for (let n = open; n < lacking; n++) {
    const to = lowest(places, (i) => [hereIn(next, i).length])!;
    const missing = missingTopics(next, hereIn(next, to));
    const spare = places.filter((i) => hereIn(next, i).length > topics).flatMap((i) => hereIn(next, i).map((id) => ({ id, size: hereIn(next, i).length, isDouble: isDouble(next, hereIn(next, i), id) })));
    const mover = lowest(spare, (one) => [one.isDouble ? 0 : 1, missing.includes(next.topicOf[one.id]!) ? 0 : 1, -one.size, ruleCost(moved(next, one.id, to), input)]);
    if (mover === undefined) break;
    next = moved(next, mover.id, to);
  }
  return next;
}

const isDouble = (set: GroupSet, members: readonly string[], id: string): boolean => topicsIn(set, members).filter((topic) => topic === set.topicOf[id]).length > 1;

/** Topics that are missing among the people who are here go to somebody whose own one is there twice. */
function withTopicsHere(set: GroupSet, input: Input): GroupSet {
  const here = withTopics({ ...set, groups: set.groups.map((g) => ({ ...g, members: present(g.members, input) })) });
  return { ...set, topicOf: { ...set.topicOf, ...here.topicOf } };
}

/** As many home groups as fit the people of today. Locked groups, names and, wherever possible, the expert groups stay. */
export function fitHomes(set: GroupSet, input: Input): GroupSet {
  const today = homesToday(set, input.people, input.absent);
  if (!today?.canAdjust) return set;
  let next = set;
  while (next.groups.length > today.wanted && next.groups.filter((g) => !g.isLocked).length > 1) next = withoutOne(next, input);
  while (next.groups.length < today.wanted) next = { ...next, groups: [...next.groups, { name: "", members: [] }] };
  const open = input.people.filter((id) => !input.absent.has(id) && !set.groups.some((g) => g.members.includes(id))).length;
  return withTopicsHere(balanced(next, open, input), input);
}
