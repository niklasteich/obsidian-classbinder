/** Mixing the groups, filling what is open and handing out jobs. The random numbers come from the caller, so a test can pass its own. */
import { costOf, type Constellation } from "./group-rules.js";
import { emptied, fitGroups, isAssigned, type GroupSet } from "./groups.js";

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

interface Places {
  groups: string[][];
  cost: number;
}

/** Puts the people one by one into the smallest open group, then exchanges two of them as long as no rule gets worse. */
function tryPlaces(set: GroupSet, people: readonly string[], cost: (groups: string[][]) => number, random: Random): Places {
  const groups = set.groups.map((g) => [...g.members]);
  const open = shuffled(set.groups.flatMap((g, i) => (g.isLocked ? [] : [i])), random);
  const at = new Map<string, number>();
  for (const id of shuffled(people, random)) {
    const smallest = open.reduce((best, i) => (groups[i]!.length < groups[best]!.length ? i : best));
    groups[smallest]!.push(id);
    at.set(id, smallest);
  }
  const put = (from: string, to: string, group: number) => (groups[group]![groups[group]!.indexOf(from)] = to);
  let best = cost(groups);
  for (let n = 0; n < EXCHANGES && best > 0 && people.length > 1; n++) {
    const [a, b] = [people[pick(people.length, random)]!, people[pick(people.length, random)]!];
    const [i, j] = [at.get(a)!, at.get(b)!];
    if (i === j) continue;
    put(a, b, i);
    put(b, a, j);
    const next = cost(groups);
    if (next <= best) {
      best = next;
      at.set(a, j).set(b, i);
    } else {
      put(b, a, i);
      put(a, b, j);
    }
  }
  return { groups, cost: best };
}

/** The groups with these people added, as well as the rules allow; whoever is in a group already stays there. */
export function placed(set: GroupSet, people: readonly string[], input: MixInput): string[][] {
  if (people.length === 0 || set.groups.every((g) => g.isLocked)) return set.groups.map((g) => g.members);
  const cost = (groups: string[][]) => (set.usesRules ? costOf(groups, input.constellation) : 0);
  let best: Places | null = null;
  for (let n = 0; n < STARTS && best?.cost !== 0; n++) {
    const next = tryPlaces(set, people, cost, input.random);
    if (best === null || next.cost < best.cost) best = next;
  }
  return best!.groups;
}

const withMembers = (set: GroupSet, groups: readonly string[][]): GroupSet => ({ ...set, groups: set.groups.map((g, i) => (g.isLocked ? g : { ...g, members: groups[i]! })) });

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

/** Everybody who is here is mixed anew, except in locked groups; absent people wait without a group and are assigned at the end. */
export function mixed(set: GroupSet, input: MixInput): GroupSet {
  const fresh = fitGroups({ ...emptied(set), byHand: set.byHand, roles: set.roles }, input.people.length);
  const pool = input.people.filter((id) => !input.absent.has(id) && !isAssigned(fresh, id));
  const next = withMembers(fresh, placed(fresh, pool, input));
  const inGroup = (id: string) => isAssigned(next, id);
  const kept = { ...next, byHand: next.byHand.filter(inGroup), roles: Object.fromEntries(Object.entries(next.roles).filter(([id]) => inGroup(id))) };
  return handOutJobs(kept, input.absent, input.random);
}

/** Adds these people to the groups; those in a group keep their job, the new ones get one that is free. */
export function filled(set: GroupSet, people: readonly string[], input: MixInput): GroupSet {
  const next = withMembers(set, placed(set, people, input));
  const roles = { ...next.roles };
  for (const id of people) {
    const mates = next.groups.find((g) => g.members.includes(id))?.members ?? [];
    const job = input.absent.has(id) ? undefined : set.jobs.find((j) => !mates.some((m) => roles[m] === j));
    if (mates.length > 0 && job !== undefined) roles[id] = job;
  }
  return { ...next, roles };
}
