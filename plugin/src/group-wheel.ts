/**
 * What the wheel shows, name by name: who is in a group already appears there, who is open is drawn into one.
 * The groups are worked out before the first turn, so the rules can hold; the page never says so.
 */
import { plannedFor, type MixInput } from "./group-mix.js";
import type { GroupSet } from "./groups.js";
import { membersOf, sidesOf, type GroupSide } from "./jigsaw.js";
import { shuffled, type Random } from "./random.js";

export interface WheelGroup {
  /** Its place in the set. */
  index: number;
  /** Who is in it, in the order the names appear. */
  members: string[];
  shown: string[];
}

export interface Wheel {
  /** The kind of groups it fills: in a jigsaw the first ones of the lesson. */
  side: GroupSide;
  /** Where everybody is going to be. */
  plan: GroupSet;
  groups: WheelGroup[];
  /** The names still on the wheel, in the order of its slices. */
  left: string[];
}

export interface Drawn {
  wheel: Wheel;
  /** Who appeared: one person, or with the last name of the last but one group the whole last group. */
  appeared: { id: string; index: number }[];
}

const groupsOf = (set: GroupSet, side: GroupSide, absent: ReadonlySet<string>) =>
  membersOf(set, side).map((members, index) => ({ index, members: members.filter((id) => !absent.has(id)) })).filter((g) => g.members.length > 0);

/** Null when there is nobody to show. */
export function startWheel(set: GroupSet, input: MixInput): Wheel | null {
  const plan = plannedFor(set, input);
  const side = sidesOf(set)[0]!;
  const groups = groupsOf(plan, side, input.absent).map((g) => ({ index: g.index, members: shuffled(g.members, input.random), shown: [] }));
  return groups.length === 0 ? null : { side, plan, groups, left: shuffled(groups.flatMap((g) => g.members), input.random) };
}

/** The groups as they are, all names shown. */
export const shownWheel = (set: GroupSet, side: GroupSide, absent: ReadonlySet<string>): Wheel => ({ side, plan: set, groups: groupsOf(set, side, absent).map((g) => ({ ...g, shown: g.members })), left: [] });

/** The group being filled; -1 when all are full. */
export const currentGroup = (wheel: Wheel): number => wheel.groups.findIndex((g) => g.shown.length < g.members.length);

/** Who comes next; undefined when all are shown. */
export function nextPerson(wheel: Wheel): string | undefined {
  const group = wheel.groups[currentGroup(wheel)];
  return group?.members[group.shown.length];
}

const show = (wheel: Wheel, at: number, ids: readonly string[]): Wheel => ({ ...wheel, groups: wheel.groups.map((g, i) => (i === at ? { ...g, shown: [...g.shown, ...ids] } : g)), left: wheel.left.filter((id) => !ids.includes(id)) });

/** The next name goes to its group. A last group nobody has been drawn for is clear by then and fills without turning. */
export function drawNext(wheel: Wheel): Drawn {
  const at = currentGroup(wheel);
  const id = nextPerson(wheel);
  if (id === undefined) return { wheel, appeared: [] };
  const appeared = [{ id, index: wheel.groups[at]!.index }];
  const next = show(wheel, at, [id]);
  const last = currentGroup(next);
  const rest = next.groups[last];
  if (rest === undefined || last !== next.groups.length - 1 || rest.shown.length > 0) return { wheel: next, appeared };
  return { wheel: show(next, last, rest.members), appeared: [...appeared, ...rest.members.map((m) => ({ id: m, index: rest.index }))] };
}

const FULL_TURN = 360;
/** The pointer stops inside the slice, never near its edge. */
const EDGE = 0.2;

/** The angle at which the pointer (at the top) stands on the slice; longer turns go round more often, so the speed looks the same. */
export function stopAngle(slice: number, slices: number, seconds: number, random: Random): number {
  return FULL_TURN * (1 + seconds) - (slice + EDGE + random() * (1 - 2 * EDGE)) * (FULL_TURN / slices);
}

/** First names; where two are the same, as many letters of the last name as it takes to tell them apart. */
export function firstNames(people: readonly { id: string; firstName: string; lastName: string }[]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const p of people) {
    const first = p.firstName || p.lastName;
    const same = people.filter((o) => o.id !== p.id && (o.firstName || o.lastName) === first);
    const alike = (n: number) => same.some((o) => o.lastName.slice(0, n).toLowerCase() === p.lastName.slice(0, n).toLowerCase());
    let letters = same.length === 0 || p.firstName === "" ? 0 : 1;
    while (letters > 0 && letters < p.lastName.length && alike(letters)) letters++;
    const rest = p.lastName.slice(0, letters);
    labels.set(p.id, letters === 0 ? first : `${first} ${rest}${letters < p.lastName.length ? "." : ""}`);
  }
  return labels;
}
