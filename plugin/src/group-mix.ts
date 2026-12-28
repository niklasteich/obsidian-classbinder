/** Mixing the groups and filling what is open. */
import { coverJobs, handOutJobs, jobForNewcomer } from "./group-jobs.js";
import { costOf, type Constellation } from "./group-rules.js";
import { isAssigned, readyForPeople, type GroupSet } from "./groups.js";
import { divisionsOf, missingTopics, topicFor, withTopic } from "./jigsaw.js";
import { pick, shuffled, type Random } from "./random.js";

export interface MixInput {
  /** Everybody in the class now. */
  people: readonly string[];
  absent: ReadonlySet<string>;
  constellation: Constellation;
  random: Random;
}

/** New starts of the search and exchanges tried in each; a class of 30 takes some milliseconds. */
const STARTS = 8;
const EXCHANGES = 1500;

/** Places for more people, each in the smallest open group. */
function openPlaces(set: GroupSet, people: readonly string[], absent: ReadonlySet<string>, random: Random): GroupSet {
  if (set.kind === "jigsaw") return placesWithTopics(set, people, absent, random);
  const open = openGroups(set, random);
  return people.reduce((next, _, n) => withPlace(next, smallestOf(open, (i) => next.groups[i]!.members.length), n), set);
}

/**
 * In a jigsaw every place has its topic: groups that lack one come first, then the smallest, and of the topics the one with the fewest experts.
 * Who is absent stands for no topic today, so only the people who are here are counted, unless it is the absent who are placed.
 */
function placesWithTopics(set: GroupSet, people: readonly string[], absent: ReadonlySet<string>, random: Random): GroupSet {
  const open = openGroups(set, random);
  const counts = people.every((id) => absent.has(id)) ? () => true : (id: string) => !absent.has(id);
  const counted = (now: GroupSet): GroupSet => ({ ...now, groups: now.groups.map((g) => ({ ...g, members: g.members.filter(counts) })) });
  return people.reduce((now, _, n) => {
    const here = counted(now);
    const membersIn = (i: number) => here.groups[i]!.members;
    const at = smallestOf(open, (i) => (missingTopics(here, membersIn(i)).length > 0 ? 0 : MANY * MANY) + membersIn(i).length * MANY + now.groups[i]!.members.length);
    return withTopic(withPlace(now, at, n), placeId(n), topicFor(here, membersIn(at)));
  }, set);
}

const openGroups = (set: GroupSet, random: Random): number[] => shuffled(set.groups.flatMap((g, i) => (g.isLocked ? [] : [i])), random);
const smallestOf = (groups: readonly number[], size: (index: number) => number): number => groups.reduce((best, i) => (size(i) < size(best) ? i : best));
const withPlace = (set: GroupSet, at: number, n: number): GroupSet => ({ ...set, groups: set.groups.map((g, i) => (i === at ? { ...g, members: [...g.members, placeId(n)] } : g)) });

/** More than a group can have people. */
const MANY = 1000;
const PLACE = "place-";
const placeId = (n: number): string => `${PLACE}${n}`;
const isPlace = (id: string): boolean => id.startsWith(PLACE);

/** Sets the people on the places. */
function seated(set: GroupSet, people: readonly string[]): GroupSet {
  const who = (id: string) => (isPlace(id) ? people[Number(id.slice(PLACE.length))]! : id);
  return { ...set, groups: set.groups.map((g) => ({ ...g, members: g.members.map(who) })), topicOf: Object.fromEntries(Object.entries(set.topicOf).map(([id, topic]) => [who(id), topic])) };
}

/** Exchanges two people as long as no rule gets worse. Nobody else moves, and the sizes and topics of the groups stay. */
function tryPlaces(places: GroupSet, people: readonly string[], cost: (divisions: string[][][]) => number, random: Random): { set: GroupSet; cost: number } {
  const order = shuffled(people, random);
  const divisions = divisionsOf(seated(places, order));
  const at = new Map(order.map((id) => [id, divisions.map((groups) => groups.findIndex((g) => g.includes(id)))]));
  const exchange = (a: string, b: string) => {
    const [from, to] = [at.get(a)!, at.get(b)!];
    divisions.forEach((groups, d) => {
      if (from[d] === to[d]) return;
      const [i, j] = [groups[from[d]!]!.indexOf(a), groups[to[d]!]!.indexOf(b)];
      groups[from[d]!]![i] = b;
      groups[to[d]!]![j] = a;
    });
    at.set(a, to).set(b, from);
    const [i, j] = [order.indexOf(a), order.indexOf(b)];
    order[i] = b;
    order[j] = a;
  };
  let best = cost(divisions);
  for (let n = 0; n < EXCHANGES && best > 0 && order.length > 1; n++) {
    const [a, b] = [order[pick(order.length, random)]!, order[pick(order.length, random)]!];
    if (at.get(a)!.every((group, d) => group === at.get(b)![d])) continue;
    exchange(a, b);
    const next = cost(divisions);
    if (next <= best) best = next;
    else exchange(b, a);
  }
  return { set: seated(places, order), cost: best };
}

/** Seats the people on places, as well as the rules allow. */
function arranged(set: GroupSet, people: readonly string[], input: MixInput, places: () => GroupSet): GroupSet {
  const cost = (divisions: string[][][]) => (set.usesRules ? costOf(divisions, input.constellation) : 0);
  let best: { set: GroupSet; cost: number } | null = null;
  for (let n = 0; n < STARTS && best?.cost !== 0; n++) {
    const next = tryPlaces(places(), people, cost, input.random);
    if (best === null || next.cost < best.cost) best = next;
  }
  return best!.set;
}

/** The groups with these people added; whoever is in a group already stays there. */
function placed(set: GroupSet, people: readonly string[], input: MixInput): GroupSet {
  if (people.length === 0 || set.groups.every((g) => g.isLocked)) return set;
  return arranged(set, people, input, () => openPlaces(set, people, input.absent, input.random));
}

const isHere = (input: MixInput) => (id: string) => !input.absent.has(id);
const ready = (set: GroupSet, input: MixInput) => readyForPeople(set, input.people.length, input.people.filter(isHere(input)).length);

/** What the wheel is going to show: everybody who is here has a place, and whoever had one before still has it. */
export function plannedFor(set: GroupSet, input: MixInput): GroupSet {
  const start = ready(set, input);
  return placed(start, input.people.filter((id) => isHere(input)(id) && !isAssigned(start, id)), input);
}

/** Who changes places when the groups are mixed: everybody in an open group who is here. */
const movable = (set: GroupSet, absent: ReadonlySet<string>): string[] => set.groups.flatMap((g) => (g.isLocked ? [] : g.members.filter((id) => !absent.has(id))));
export const canMix = (set: GroupSet, absent: ReadonlySet<string>): boolean => movable(set, absent).length > 0;

/** The people in the groups change places. Every group keeps its size, its topics and who is absent; who is open stays open. */
export function mixed(set: GroupSet, input: MixInput): GroupSet {
  const people = movable(set, input.absent);
  if (people.length === 0) return set;
  const place = new Map(people.map((id, n) => [id, placeId(n)]));
  const onPlace = (id: string) => place.get(id) ?? id;
  const places = { ...set, groups: set.groups.map((g) => ({ ...g, members: g.members.map(onPlace) })), topicOf: Object.fromEntries(Object.entries(set.topicOf).map(([id, topic]) => [onPlace(id), topic])) };
  return handOutJobs(arranged(set, people, input, () => places), input.absent, input.random);
}

/** Adds these people to the groups; those in a group keep their jobs unless somebody has several, and no job is left over. */
export function filled(set: GroupSet, people: readonly string[], input: MixInput): GroupSet {
  const next = placed(ready(set, input), people, input);
  const withNew = shuffled(people, input.random).reduce((now, id) => (isAssigned(now, id) ? jobForNewcomer(now, id, input.absent) : now), next);
  return coverJobs(withNew, input.absent, input.random);
}
