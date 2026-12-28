/**
 * Who has which job in a group. Every job of the set belongs once into each group; where there are more jobs than people,
 * some take several. Pure functions; a locked group is left alone by all of them but the new name of a job.
 */
import type { GroupSet } from "./groups.js";
import { shuffled, type Random } from "./random.js";

type Jobs = GroupSet["roles"];

const jobsOf = (set: GroupSet, id: string): readonly string[] => set.roles[id] ?? [];
/** "Moderation, Zeitwache"; empty without a job. */
export const jobText = (set: GroupSet, id: string): string => jobsOf(set, id).join(", ");

const membersWith = (set: GroupSet, id: string): readonly string[] => set.groups.find((g) => !g.isLocked && g.members.includes(id))?.members ?? [];
const openMembers = (set: GroupSet): string[] => set.groups.flatMap((g) => (g.isLocked ? [] : g.members));

/** The jobs of a person; without any the person has no entry. */
function withJobs(roles: Jobs, id: string, jobs: readonly string[]): Jobs {
  const { [id]: _before, ...rest } = roles;
  return jobs.length === 0 ? rest : { ...rest, [id]: [...jobs] };
}

/** More than anybody can have, so a job chosen by hand gets company only when there is nobody else. */
const BY_HAND = 1000;

/** Each job goes to whoever has the fewest, the first of equals. */
function deal(set: GroupSet, people: readonly string[], jobs: readonly string[]): GroupSet {
  if (people.length === 0) return set;
  const load = (roles: Jobs, id: string) => (roles[id]?.length ?? 0) + (set.byHand.includes(id) ? BY_HAND : 0);
  const roles = jobs.reduce((now, job) => {
    const id = people.reduce((best, p) => (load(now, p) < load(now, best) ? p : best));
    return withJobs(now, id, [...(now[id] ?? []), job]);
  }, set.roles);
  return { ...set, roles };
}

/** Gives out the jobs nobody in a group has yet; all others stay. */
export function coverJobs(set: GroupSet, absent: ReadonlySet<string>, random: Random): GroupSet {
  return set.groups.filter((g) => !g.isLocked).reduce((next, { members }) => {
    const missing = set.jobs.filter((job) => !members.some((id) => jobsOf(next, id).includes(job)));
    return deal(next, shuffled(members.filter((id) => !absent.has(id)), random), shuffled(missing, random));
  }, set);
}

/** Hands the jobs out anew in every open group. What was chosen by hand stays; absent people get none. */
export function handOutJobs(set: GroupSet, absent: ReadonlySet<string>, random: Random): GroupSet {
  const cleared = openMembers(set).filter((id) => absent.has(id) || !set.byHand.includes(id));
  const roles = cleared.reduce((next, id) => withJobs(next, id, []), set.roles);
  return coverJobs({ ...set, roles, byHand: set.byHand.filter((id) => !cleared.includes(id)) }, absent, random);
}

/** With few people the same jobs may come out again; the button must be seen to do something. */
const TRIES = 20;

/** The button: everybody in an open group gets new jobs, also where one was chosen by hand. */
export function jobsAnew(set: GroupSet, absent: ReadonlySet<string>, random: Random): GroupSet {
  const open = openMembers(set);
  const start = { ...set, byHand: set.byHand.filter((id) => !open.includes(id)) };
  const isSame = (next: GroupSet) => open.every((id) => [...jobsOf(next, id)].sort().join("\n") === [...jobsOf(set, id)].sort().join("\n"));
  let next = handOutJobs(start, absent, random);
  for (let n = 1; n < TRIES && isSame(next); n++) next = handOutJobs(start, absent, random);
  return next;
}

/** Somebody new in a group keeps the own job if it is free there, else takes a free one, else one from whoever has several. */
export function jobForNewcomer(set: GroupSet, id: string, absent: ReadonlySet<string>): GroupSet {
  if (set.byHand.includes(id) || absent.has(id)) return set;
  const mates = membersWith(set, id).filter((m) => m !== id);
  const isFree = (job: string) => !mates.some((m) => jobsOf(set, m).includes(job));
  const free = jobsOf(set, id).find(isFree) ?? set.jobs.find(isFree);
  if (free !== undefined) return { ...set, roles: withJobs(set.roles, id, [free]) };
  const roles = withJobs(set.roles, id, []);
  const busiest = mates.filter((m) => !set.byHand.includes(m)).sort((a, b) => jobsOf(set, b).length - jobsOf(set, a).length)[0];
  const jobs = busiest === undefined ? [] : jobsOf(set, busiest);
  if (busiest === undefined || jobs.length < 2) return { ...set, roles };
  return { ...set, roles: withJobs(withJobs(roles, busiest, jobs.slice(0, -1)), id, jobs.slice(-1)) };
}

/** Whoever leaves the group or is missing today hands the jobs on to those who stay. */
export function passJobsOn(set: GroupSet, id: string, absent: ReadonlySet<string>): GroupSet {
  const mates = membersWith(set, id).filter((m) => m !== id);
  if (jobsOf(set, id).length === 0 || !openMembers(set).includes(id)) return set;
  const jobs = jobsOf(set, id).filter((job) => !mates.some((m) => jobsOf(set, m).includes(job)));
  const next = { ...set, roles: withJobs(set.roles, id, []), byHand: set.byHand.filter((m) => m !== id) };
  return deal(next, mates.filter((m) => !absent.has(m)), jobs);
}

/** The jobs a person gets by hand; none is a choice too. */
export function chooseJobs(set: GroupSet, id: string, jobs: readonly string[]): GroupSet {
  if (!openMembers(set).includes(id)) return set;
  return { ...set, roles: withJobs(set.roles, id, jobs), byHand: [...new Set([...set.byHand, id])] };
}

/** Takes jobs away that are no longer used, from everybody outside a locked group. */
export function withoutJobs(set: GroupSet, dropped: readonly string[]): GroupSet {
  const holders = openMembers(set).filter((id) => jobsOf(set, id).some((job) => dropped.includes(job)));
  const roles = holders.reduce((next, id) => withJobs(next, id, jobsOf(set, id).filter((job) => !dropped.includes(job))), set.roles);
  return { ...set, roles, byHand: set.byHand.filter((id) => !holders.includes(id) || roles[id] !== undefined) };
}

/** The same job under another name, in locked groups too: nobody gets another one. */
export function renameJob(set: GroupSet, from: string, to: string): GroupSet {
  const renamed = (jobs: readonly string[]) => [...new Set(jobs.map((job) => (job === from ? to : job)))];
  if (!set.jobs.includes(from) && !Object.values(set.roles).some((jobs) => jobs.includes(from))) return set;
  return { ...set, jobs: renamed(set.jobs), roles: Object.fromEntries(Object.entries(set.roles).map(([id, jobs]) => [id, renamed(jobs)])) };
}
