/**
 * The two kinds of groups of a jigsaw: home groups (the groups of the set) and expert groups (everybody with the same topic).
 * Stored is the topic of every person; the expert groups follow from it. Pure functions.
 */
import type { GroupSet } from "./groups.js";

/** Which groups of a set are meant. A set that is no jigsaw has home groups only. */
export type GroupSide = GroupSet["startsWith"];

export const otherSide = (side: GroupSide): GroupSide => (side === "experts" ? "homes" : "experts");
/** The two kinds in the order of the lesson. */
export const sidesOf = (set: GroupSet): GroupSide[] => (set.kind === "jigsaw" ? [set.startsWith, otherSide(set.startsWith)] : ["homes"]);

/** How many topics the expert groups work on. */
export const topicCount = (set: Pick<GroupSet, "topics" | "size">): number => set.topics.length || set.size;

const isTopic = (set: GroupSet, topic: number | undefined): topic is number => topic !== undefined && topic < topicCount(set);

export const topicsIn = (set: GroupSet, members: readonly string[]): number[] => members.map((id) => set.topicOf[id]).filter((topic) => isTopic(set, topic));

/** The expert groups: per topic the people with the home group they belong to. */
export const expertGroups = (set: GroupSet): { id: string; home: number }[][] =>
  Array.from({ length: topicCount(set) }, (_, topic) => set.groups.flatMap((g, home) => g.members.filter((id) => set.topicOf[id] === topic).map((id) => ({ id, home }))));

/** All divisions people work in, in the order of the lesson. */
export const divisionsOf = (set: GroupSet): string[][][] => sidesOf(set).map((side) => membersOf(set, side));

/** The groups of a side as lists of people. */
export const membersOf = (set: GroupSet, side: GroupSide): string[][] => (side === "experts" ? expertGroups(set).map((g) => g.map((p) => p.id)) : set.groups.map((g) => g.members));

/** Topics nobody in the home group stands for. */
export function missingTopics(set: GroupSet, members: readonly string[]): number[] {
  const there = new Set(topicsIn(set, members));
  return Array.from({ length: topicCount(set) }, (_, topic) => topic).filter((topic) => !there.has(topic));
}

export const withTopic = (set: GroupSet, id: string, topic: number): GroupSet => ({ ...set, topicOf: { ...set.topicOf, [id]: topic } });

/** The topic for one more person in a home group: one that is missing there, else any; of these the one with the fewest experts. */
export function topicFor(set: GroupSet, members: readonly string[]): number {
  const missing = missingTopics(set, members);
  const candidates = missing.length > 0 ? missing : Array.from({ length: topicCount(set) }, (_, topic) => topic);
  const experts = topicsIn(set, set.groups.flatMap((g) => g.members));
  const count = (topic: number) => experts.filter((other) => other === topic).length;
  return candidates.reduce((best, topic) => (count(topic) < count(best) ? topic : best));
}

/** Gives a topic to everybody in a group who has none of the topics there are. Nobody else's changes. */
export function withFirstTopics(set: GroupSet): GroupSet {
  if (set.kind !== "jigsaw") return set;
  let next = set;
  for (const g of set.groups) for (const id of g.members) if (!isTopic(set, set.topicOf[id])) next = withTopic(next, id, topicFor(next, g.members));
  return next;
}

/**
 * Gives every person of a jigsaw a topic there is, and a missing topic to somebody whose own one is there twice.
 * Who has a fitting topic keeps it, and so does everybody `mayChange` leaves out.
 */
export function withTopics(set: GroupSet, mayChange: (id: string) => boolean = () => true): GroupSet {
  if (set.kind !== "jigsaw") return set;
  let next = withFirstTopics(set);
  for (const g of set.groups.filter((group) => !group.isLocked)) {
    for (const topic of missingTopics(next, g.members)) {
      const topics = topicsIn(next, g.members);
      const double = [...g.members].reverse().find((id) => mayChange(id) && topics.filter((other) => other === next.topicOf[id]).length > 1);
      if (double !== undefined) next = withTopic(next, double, topic);
    }
  }
  return next;
}
