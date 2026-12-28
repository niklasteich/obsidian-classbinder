import { describe, expect, it } from "vitest";
import { filled, type MixInput } from "../../plugin/src/group-mix.js";
import { defaultGroupRules } from "../../plugin/src/group-rules.js";
import * as g from "../../plugin/src/groups.js";
import { fitHomes, homesToday } from "../../plugin/src/jigsaw-fit.js";
import { missingTopics } from "../../plugin/src/jigsaw.js";

const people = Array.from({ length: 22 }, (_, i) => `P${String(i).padStart(3, "0")}`);
const nobody = new Set<string>();
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const input = (absent: ReadonlySet<string> = nobody, seed = 1): MixInput => ({ people, absent, constellation: { order: defaultGroupRules([]).order, people: { apart: [], together: [], spread: [] }, before: [] }, random: seeded(seed) });
const start = (here = people.length) => g.newGroupSet({ name: "P", kind: "jigsaw", size: 5, rest: "larger", jobs: [], topics: [], startsWith: "experts", returns: true, id: "gfit1", className: "AX23", date: "2026-09-01" }, people.length, here);
/** Everybody of the 22 in four home groups. */
const whole = (seed = 1) => filled(start(), people, input(nobody, seed));
const homeOf = (set: g.GroupSet) => Object.fromEntries(set.groups.flatMap((x) => x.members.map((id) => [id, x.name])));
const named = (set: g.GroupSet) => set.groups.reduce((next, _, i) => g.nameGroup(next, i, `Team ${i}`), set);
const movedPeople = (a: g.GroupSet, b: g.GroupSet) => Object.entries(homeOf(a)).filter(([id, home]) => homeOf(b)[id] !== home).map(([id]) => id);
const hereIn = (set: g.GroupSet, absent: ReadonlySet<string>) => set.groups.map((x) => x.members.filter((id) => !absent.has(id)));
const hasGap = (set: g.GroupSet, absent: ReadonlySet<string>) => hereIn(set, absent).some((members) => missingTopics(set, members).length > 0);

describe("whether the home groups go with the people of today", () => {
  it("says how many fit and how many there are", () => {
    expect(homesToday(whole(), people, nobody)).toBeNull();
    expect(homesToday(whole(), people, new Set(people.slice(0, 4)))).toEqual({ here: 18, topics: 5, wanted: 3, existing: 4, canAdjust: true });
  });
  it("says nothing about empty or plain groups, or when there are fewer people than topics", () => {
    const absent = new Set(people.slice(0, 4));
    expect(homesToday(start(), people, absent)).toBeNull();
    expect(homesToday({ ...whole(), kind: "groups" }, people, absent)).toBeNull();
    expect(homesToday(whole(), people, new Set(people.slice(4)))).toBeNull();
  });
  it("cannot take a group away when at most one is open", () => {
    const locked = [0, 1, 2].reduce((set, i) => g.setLocked(set, i, true), whole());
    const absent = new Set(people.slice(0, 4));
    expect(homesToday(locked, people, absent)).toMatchObject({ canAdjust: false });
    expect(fitHomes(locked, input(absent))).toBe(locked);
  });
});

describe("adjusting the home groups", () => {
  it.each([1, 2, 3, 4, 5, 6])("dissolves one group and moves nobody else (%i)", (seed) => {
    const before = named(whole(seed));
    const absent = new Set([0, 5, 9, 14].map((i) => people[(i + seed) % people.length]!));
    const after = fitHomes(before, input(absent, seed));
    expect(after.groups).toHaveLength(3);
    const gone = before.groups.find((x) => !after.groups.some((y) => y.name === x.name))!;
    expect(movedPeople(before, after).sort()).toEqual([...gone.members].sort());
    expect(after.groups.flatMap((x) => x.members).sort()).toEqual(people);
    expect(hasGap(after, absent)).toBe(false);
    expect(hereIn(after, absent).map((x) => x.length)).toEqual([6, 6, 6]);
    expect(people.filter((id) => after.topicOf[id] !== before.topicOf[id]).length).toBeLessThanOrEqual(2);
    expect(homesToday(after, people, absent)).toBeNull();
  });
  it("adds a group for those who are back, and takes as few as possible from the others", () => {
    const late = new Set(people.slice(18));
    const begun = filled(start(18), people.slice(0, 18), input(late));
    expect(begun.groups).toHaveLength(3);
    // The four are still open: with them the new group needs one more.
    const before = named(begun);
    const after = fitHomes(before, input());
    expect(after.groups).toHaveLength(4);
    expect(movedPeople(before, after)).toHaveLength(1);
    const done = filled(after, people.slice(18), input());
    expect(done.groups.map((x) => x.members.length).sort()).toEqual([5, 5, 6, 6]);
    expect(hasGap(done, nobody)).toBe(false);
    // The four are in the groups already: five people move into the new one.
    const full = named(filled(begun, people.slice(18), input(late)));
    const next = fitHomes(full, input());
    expect(movedPeople(full, next)).toHaveLength(5);
    expect(next.groups.map((x) => x.members.length).sort()).toEqual([5, 5, 6, 6]);
    expect(hasGap(next, nobody)).toBe(false);
  });
  it("brings somebody where the own topic is missing", () => {
    const [a, b, c, d, e] = people as [string, string, string, string, string];
    const group = (...members: string[]) => ({ name: "", members });
    const set: g.GroupSet = { ...start(), size: 2, groups: [group(a, b), group(c, d), group(e)], topicOf: { [a]: 0, [b]: 1, [c]: 0, [d]: 0, [e]: 1 } };
    const after = fitHomes(set, { ...input(), people: [a, b, c, d, e] });
    expect(after.groups.map((x) => x.members)).toEqual([[a, b], [c, d, e]]);
    expect(after.topicOf).toEqual(set.topicOf);
  });
  it("leaves every topic in every group, wherever the absent people were", () => {
    for (const seed of Array.from({ length: 60 }, (_, i) => i + 1)) {
      const random = seeded(seed);
      const absent = new Set(people.filter(() => random() < 0.3));
      const after = fitHomes(whole(seed), input(absent, seed));
      if (homesToday(whole(seed), people, absent) !== null) expect(hasGap(after, absent)).toBe(false);
    }
  });
  it("leaves a locked group as it is", () => {
    const before = g.setLocked(named(whole()), 1, true);
    const absent = new Set(before.groups[1]!.members.slice(0, 4));
    const after = fitHomes(before, input(absent));
    expect(after.groups).toHaveLength(3);
    expect(after.groups.find((x) => x.name === "Team 1")).toEqual(before.groups[1]);
    for (const id of before.groups[1]!.members) expect(after.topicOf[id]).toBe(before.topicOf[id]);
  });
  it("dissolves a group without a name rather than one that has one", () => {
    let set = whole();
    const sizes = set.groups.map((x) => x.members.length);
    const small = sizes.flatMap((n, i) => (n === 5 ? [i] : []));
    set = g.nameGroup(set, small[1]!, "Rot");
    const absent = new Set(set.groups.flatMap((x) => (x.members.length === 6 ? x.members.slice(0, 1) : [])).concat(small.map((i) => set.groups[i]!.members[0]!)));
    expect(fitHomes(set, input(absent)).groups.map((x) => x.name)).toContain("Rot");
  });
  it("follows the constellation rules where it can choose", () => {
    const before = whole();
    const absent = new Set(people.slice(0, 4));
    const free = fitHomes(before, input(absent));
    const [a, b] = people.slice(4).flatMap((id) => people.slice(4).filter((m) => m > id && free.groups.some((x) => x.members.includes(id) && x.members.includes(m)) && !before.groups.some((x) => x.members.includes(id) && x.members.includes(m))).map((m) => [id, m] as const))[0]!;
    const base = input(absent);
    const after = fitHomes(before, { ...base, constellation: { ...base.constellation, people: { apart: [[a, b]], together: [], spread: [] } } });
    expect(after.groups.some((x) => x.members.includes(a) && x.members.includes(b))).toBe(false);
    expect(hasGap(after, absent)).toBe(false);
  });
});
