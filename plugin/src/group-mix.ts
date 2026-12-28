/** Mixing the groups and filling what is open. */
import { coverJobs, handOutJobs, jobForNewcomer } from "./group-jobs.js";
import { costOf, type Constellation } from "./group-rules.js";
import { emptied, fitGroups, isAssigned, readyForPeople, type GroupSet } from "./groups.js";
import { divisionsOf, withTopics } from "./jigsaw.js";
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

/** Places for `count` more people, each in the smallest open group; in a jigsaw every place has its topic. */
function openPlaces(set: GroupSet, count: number, random: Random): GroupSet {
  const open = shuffled(set.groups.flatMap((g, i) => (g.isLocked ? [] : [i])), random);
  let next = set;
  for (let n = 0; n < count; n++) {
    const smallest = open.reduce((best, i) => (next.groups[i]!.members.length < next.groups[best]!.members.length ? i : best));
    next = { ...next, groups: next.groups.map((g, i) => (i === smallest ? { ...g, members: [...g.members, placeId(n)] } : g)) };
  }
  return withTopics(next, isPlace);
}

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

/** The groups with these people added, as well as the rules allow; whoever is in a group already stays there. */
export function placed(set: GroupSet, people: readonly string[], input: MixInput): GroupSet {
  if (people.length === 0 || set.groups.every((g) => g.isLocked)) return set;
  const cost = (divisions: string[][][]) => (set.usesRules ? costOf(divisions, input.constellation) : 0);
  let best: { set: GroupSet; cost: number } | null = null;
  for (let n = 0; n < STARTS && best?.cost !== 0; n++) {
    const next = tryPlaces(openPlaces(set, people.length, input.random), people, cost, input.random);
    if (best === null || next.cost < best.cost) best = next;
  }
  return best!.set;
}

/** What the wheel is going to show: everybody who is here has a place, and whoever had one before still has it. */
export function plannedFor(set: GroupSet, input: MixInput): GroupSet {
  const here = input.people.filter((id) => !input.absent.has(id));
  const ready = readyForPeople(set, input.people.length, here.length);
  return placed(ready, here.filter((id) => !isAssigned(ready, id)), input);
}

/** Everybody who is here is mixed anew, except in locked groups; absent people wait without a group and are assigned at the end. */
export function mixed(set: GroupSet, input: MixInput): GroupSet {
  const here = input.people.filter((id) => !input.absent.has(id));
  const fresh = fitGroups({ ...emptied(set), byHand: set.byHand, roles: set.roles }, input.people.length, here.length);
  const next = placed(fresh, here.filter((id) => !isAssigned(fresh, id)), input);
  const inGroup = (id: string) => isAssigned(next, id);
  const kept = { ...next, byHand: next.byHand.filter(inGroup), roles: Object.fromEntries(Object.entries(next.roles).filter(([id]) => inGroup(id))) };
  return handOutJobs(kept, input.absent, input.random);
}

/** Adds these people to the groups; those in a group keep their jobs unless somebody has several, and no job is left over. */
export function filled(set: GroupSet, people: readonly string[], input: MixInput): GroupSet {
  const next = placed(set, people, input);
  const withNew = shuffled(people, input.random).reduce((now, id) => (isAssigned(now, id) ? jobForNewcomer(now, id, input.absent) : now), next);
  return coverJobs(withNew, input.absent, input.random);
}
