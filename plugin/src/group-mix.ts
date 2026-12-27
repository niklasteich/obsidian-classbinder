/** Mixing the groups, filling what is open and handing out jobs. The random numbers come from the caller, so a test can pass its own. */
import { costOf, type Constellation } from "./group-rules.js";
import { emptied, fitGroups, isAssigned, readyForPeople, type GroupSet } from "./groups.js";
import { divisionsOf, withTopics } from "./jigsaw.js";

export type Random = () => number;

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

const pick = (n: number, random: Random): number => Math.min(n - 1, Math.floor(random() * n));

export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = pick(i + 1, random);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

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

/** Hands the jobs out anew in every group that is not locked. What was chosen by hand stays; absent people get none. */
export function handOutJobs(set: GroupSet, absent: ReadonlySet<string>, random: Random): GroupSet {
  const roles = { ...set.roles };
  for (const group of set.groups.filter((g) => !g.isLocked)) {
    const byHand = group.members.filter((id) => set.byHand.includes(id) && !absent.has(id));
    const free = shuffled(set.jobs.filter((j) => !byHand.some((id) => set.roles[id] === j)), random);
    for (const id of group.members) {
      if (byHand.includes(id)) continue;
      const job = absent.has(id) ? undefined : free.shift();
      if (job === undefined) delete roles[id];
      else roles[id] = job;
    }
  }
  return { ...set, roles };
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

/** Adds these people to the groups; those in a group keep their job, the new ones get one that is free. */
export function filled(set: GroupSet, people: readonly string[], input: MixInput): GroupSet {
  const next = placed(set, people, input);
  const roles = { ...next.roles };
  for (const id of people) {
    const mates = next.groups.find((g) => g.members.includes(id))?.members ?? [];
    const job = input.absent.has(id) ? undefined : set.jobs.find((j) => !mates.some((m) => roles[m] === j));
    if (mates.length > 0 && job !== undefined) roles[id] = job;
  }
  return { ...next, roles };
}
