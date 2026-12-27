/**
 * The groups of a class ("Projekt Schnittstellen"): who is with whom, who has which job.
 * One file per set of groups in the store (groups/<id>.json), codes only, never names. Pure functions; mixing lives in group-mix.ts.
 * A locked group is left alone by everything here: its name, its people and their jobs stay until it is unlocked.
 */
import { z } from "zod";
import { studentId } from "../../src/core/index.js";
import { JOB_MAX } from "./group-rules.js";

export const SET_NAME_MAX = 80;
export const GROUP_NAME_MAX = 40;
export const TOPIC_MAX = 60;
export const SIZES = [2, 3, 4, 5, 6] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const groupSchema = z.strictObject({
  /** Empty: "Gruppe 1", by its place. */
  name: z.string().max(GROUP_NAME_MAX),
  members: z.array(studentId),
  isLocked: z.boolean().optional(),
});

export const groupSetSchema = z.strictObject({
  version: z.literal(1),
  id: z.string().regex(/^g[a-z0-9]{4,24}$/),
  name: z.string().trim().min(1).max(SET_NAME_MAX),
  className: z.string().min(1),
  kind: z.enum(["groups", "jigsaw"]),
  size: z.number().int().min(SIZES[0]).max(SIZES[SIZES.length - 1]!),
  /** Where the class does not divide evenly: fewer, larger groups or more, smaller ones. */
  rest: z.enum(["larger", "smaller"]),
  usesRules: z.boolean(),
  jobs: z.array(z.string().trim().min(1).max(JOB_MAX)),
  /** Topics of the expert groups of a jigsaw; empty: one per place in a group. */
  topics: z.array(z.string().trim().min(1).max(TOPIC_MAX)),
  isArchived: z.boolean().optional(),
  /** Day the people were last arranged. */
  date: day,
  /** The groups before the last mixing on another day, for the rule "other groups than last time". */
  before: z.array(z.array(studentId)).optional(),
  groups: z.array(groupSchema),
  /** Student → job. */
  roles: z.record(z.string(), z.string().max(JOB_MAX)),
  /** Whose job was chosen by hand: handing out the jobs leaves it alone. */
  byHand: z.array(studentId),
});

export type GroupSet = z.infer<typeof groupSetSchema>;
export type Group = GroupSet["groups"][number];

/** What the form sets. */
export type GroupSetEdit = Pick<GroupSet, "name" | "kind" | "size" | "rest" | "jobs" | "topics">;

/** A fresh id from the time and a random number; both come from the caller, so a test can pass fixed ones. */
export const newGroupSetId = (now: number, random: number): string => `g${now.toString(36)}${Math.floor(random * 36 ** 3).toString(36)}`;

export const isAssigned = (set: GroupSet, id: string): boolean => set.groups.some((g) => g.members.includes(id));
export const isLockedPerson = (set: GroupSet, id: string): boolean => set.groups.some((g) => g.isLocked === true && g.members.includes(id));
export const hasPeople = (set: GroupSet): boolean => set.groups.some((g) => g.members.length > 0);
export const allLocked = (set: GroupSet): boolean => set.groups.length > 0 && set.groups.every((g) => g.isLocked);
/** Who of the class is in no group yet. */
export const openPeople = (set: GroupSet, people: readonly string[]): string[] => people.filter((id) => !isAssigned(set, id));

/** How many groups the class needs; absent people count, as they get a group in the end. */
export const groupCount = (set: Pick<GroupSet, "size" | "rest">, people: number): number => Math.max(1, set.rest === "larger" ? Math.floor(people / set.size) : Math.ceil(people / set.size));

/** The right number of groups: new ones at the end, surplus ones without a lock go from the end. */
export function fitGroups(set: GroupSet, people: number): GroupSet {
  const wanted = groupCount(set, people);
  const groups = [...set.groups];
  while (groups.length < wanted) groups.push({ name: "", members: [] });
  for (let i = groups.length - 1; i >= 0 && groups.length > wanted; i--) if (!groups[i]!.isLocked) groups.splice(i, 1);
  return { ...set, groups };
}

const without = (roles: Record<string, string>, gone: ReadonlySet<string>): Record<string, string> => Object.fromEntries(Object.entries(roles).filter(([id]) => !gone.has(id)));

/** Takes everybody out of the groups that are not locked, with their jobs; the names of the groups stay. */
export function emptied(set: GroupSet): GroupSet {
  const gone = new Set(set.groups.filter((g) => !g.isLocked).flatMap((g) => g.members));
  return { ...set, groups: set.groups.map((g) => (g.isLocked ? g : { ...g, members: [] })), roles: without(set.roles, gone), byHand: set.byHand.filter((id) => !gone.has(id)) };
}

/** New groups start without people, so the first mixing or the wheel fills them. */
export function newGroupSet(input: GroupSetEdit & { id: string; className: string; date: string }, people: number): GroupSet {
  return fitGroups({ version: 1, ...input, usesRules: true, groups: [], roles: {}, byHand: [] }, people);
}

/** The people who are in the class now: who has left is in no group any more. */
export function forClass(set: GroupSet, people: readonly string[]): GroupSet {
  const current = new Set(people);
  if (set.groups.every((g) => g.members.every((id) => current.has(id)))) return set;
  return { ...set, groups: set.groups.map((g) => ({ ...g, members: g.members.filter((id) => current.has(id)) })) };
}

/** A person in a group without a job gets the first one nobody in the group has. A job chosen by hand stays, and absent people get none. */
function withJobFor(set: GroupSet, id: string, absent: ReadonlySet<string>): GroupSet {
  const mates = set.groups.find((g) => g.members.includes(id))?.members.filter((m) => m !== id) ?? [];
  const taken = new Set(mates.map((m) => set.roles[m]));
  if (set.byHand.includes(id) || absent.has(id)) return set;
  const own = set.roles[id];
  if (own !== undefined && !taken.has(own)) return set;
  const job = set.jobs.find((j) => !taken.has(j));
  const roles = without(set.roles, new Set([id]));
  return { ...set, roles: job === undefined ? roles : { ...roles, [id]: job } };
}

/** Puts a person into a group, or back among those without one (null). A locked group neither takes nor gives anybody. */
export function movePerson(set: GroupSet, id: string, to: number | null, absent: ReadonlySet<string>): GroupSet {
  const target = to === null ? null : set.groups[to];
  if (target === undefined || target?.isLocked || target?.members.includes(id) || isLockedPerson(set, id)) return set;
  const groups = set.groups.map((g, i) => {
    const members = g.members.filter((m) => m !== id);
    return i === to ? { ...g, members: [...members, id] } : members.length === g.members.length ? g : { ...g, members };
  });
  if (to === null) return { ...set, groups, roles: without(set.roles, new Set([id])), byHand: set.byHand.filter((m) => m !== id) };
  return withJobFor({ ...set, groups }, id, absent);
}

/** Two people change places and, unless one was chosen by hand, jobs. */
export function swapPeople(set: GroupSet, a: string, b: string, absent: ReadonlySet<string>): GroupSet {
  if (a === b || isLockedPerson(set, a) || isLockedPerson(set, b)) return set;
  const other = (id: string) => (id === a ? b : id === b ? a : id);
  const swapped = { ...set, groups: set.groups.map((g) => ({ ...g, members: g.members.map(other) })) };
  if ([a, b].some((id) => set.byHand.includes(id) || absent.has(id))) return swapped;
  const roles = without(set.roles, new Set([a, b]));
  if (set.roles[a] !== undefined) roles[b] = set.roles[a];
  if (set.roles[b] !== undefined) roles[a] = set.roles[b];
  return { ...swapped, roles };
}

/** Whoever is missing today hands the job to somebody in the group who has none. */
export function passJobOn(set: GroupSet, id: string, absent: ReadonlySet<string>): GroupSet {
  const group = set.groups.find((g) => g.members.includes(id));
  const job = set.roles[id];
  if (!group || group.isLocked || job === undefined) return set;
  const roles = without(set.roles, new Set([id]));
  const next = group.members.find((m) => m !== id && !absent.has(m) && set.roles[m] === undefined && !set.byHand.includes(m));
  return { ...set, roles: next === undefined ? roles : { ...roles, [next]: job }, byHand: set.byHand.filter((m) => m !== id) };
}

export function chooseJob(set: GroupSet, id: string, job: string): GroupSet {
  if (isLockedPerson(set, id)) return set;
  const roles = without(set.roles, new Set([id]));
  return { ...set, roles: job === "" ? roles : { ...roles, [id]: job }, byHand: [...new Set([...set.byHand, id])] };
}

const changeGroup = (set: GroupSet, index: number, change: (g: Group) => Group): GroupSet => ({ ...set, groups: set.groups.map((g, i) => (i === index ? change(g) : g)) });

export function nameGroup(set: GroupSet, index: number, name: string): GroupSet {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, GROUP_NAME_MAX).trim();
  return changeGroup(set, index, (g) => (g.isLocked ? g : { ...g, name: clean }));
}

export const setLocked = (set: GroupSet, index: number, isLocked: boolean): GroupSet => changeGroup(set, index, ({ isLocked: _was, ...g }) => (isLocked ? { ...g, isLocked } : g));

/** Whether the edit changes the groups themselves: another size takes the people out again. */
export const needsNewGroups = (set: GroupSet, edit: GroupSetEdit): boolean => set.size !== edit.size || set.rest !== edit.rest;

/** Saving the form unchanged changes nothing. Jobs that are no longer used are taken from everybody outside a locked group. */
export function editGroupSet(set: GroupSet, edit: GroupSetEdit, people: number): GroupSet {
  const next = { ...set, ...edit };
  if (needsNewGroups(set, edit)) return fitGroups(emptied(next), people);
  const dropped = set.jobs.filter((j) => !edit.jobs.includes(j));
  if (dropped.length === 0) return next;
  const gone = new Set(set.groups.filter((g) => !g.isLocked).flatMap((g) => g.members).filter((id) => dropped.includes(set.roles[id] ?? "")));
  return { ...next, roles: without(set.roles, gone), byHand: set.byHand.filter((id) => !gone.has(id)) };
}

/** The groups the people of this class were in before: of the set itself before its last mixing, or of the set arranged last before it. */
export function groupsBefore(set: GroupSet, all: readonly GroupSet[]): string[][] {
  if (set.before) return set.before;
  const stamp = (s: GroupSet) => `${s.date} ${s.id}`;
  const earlier = all.filter((s) => s.id !== set.id && s.className === set.className && hasPeople(s) && stamp(s) < stamp(set)).sort((a, b) => stamp(b).localeCompare(stamp(a)));
  return earlier[0]?.groups.map((g) => g.members) ?? [];
}

/** Marks that the people are arranged anew today; on another day the groups so far become "last time". */
export function arrangedOn(set: GroupSet, today: string): GroupSet {
  if (set.date === today) return set;
  return { ...set, date: today, ...(hasPeople(set) ? { before: set.groups.map((g) => g.members).filter((m) => m.length > 0) } : {}) };
}

/** How many topics the expert groups work on. */
export const topicCount = (set: Pick<GroupSet, "topics" | "size">): number => set.topics.length || set.size;

/** The topic of the person at a place of a group. More people than topics: the extra ones go to a different topic in every group. */
export const topicAt = (place: number, group: number, topics: number): number => (place < topics ? place : (place + group) % topics);

/** The expert groups of a jigsaw: per topic the people with the group they go to afterwards. */
export const expertGroups = (set: GroupSet): { id: string; home: number }[][] =>
  Array.from({ length: topicCount(set) }, (_, topic) => set.groups.flatMap((g, home) => g.members.map((id, place) => ({ id, home, topic: topicAt(place, home, topicCount(set)) })).filter((p) => p.topic === topic).map(({ id }) => ({ id, home }))));
