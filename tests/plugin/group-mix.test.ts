import { describe, expect, it } from "vitest";
import * as r from "../../plugin/src/group-rules.js";
import { chooseJobs, handOutJobs, jobText } from "../../plugin/src/group-jobs.js";
import { canMix, filled, mixed, type MixInput } from "../../plugin/src/group-mix.js";
import { movePerson, newGroupSet, openPeople, setLocked, type GroupSet } from "../../plugin/src/groups.js";

const people = Array.from({ length: 26 }, (_, i) => `P${String(i).padStart(3, "0")}`);
/** Always the same "random" numbers. */
function seeded(seed = 1) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const rules = (over: Partial<r.ClassRules> = {}, before: string[][] = []): r.Constellation => ({ order: r.defaultGroupRules([]).order, people: { apart: [], together: [], spread: [], ...over }, before });
const input = (over: Partial<MixInput> = {}): MixInput => ({ people, absent: new Set(), constellation: rules(), random: seeded(), ...over });
const start = (): GroupSet => newGroupSet({ id: "gmix1", className: "AX23", date: "2026-09-01", name: "P", kind: "groups", size: 4, rest: "larger", jobs: ["A", "B", "C"], topics: [], startsWith: "experts", returns: true }, people.length);
const members = (set: GroupSet) => set.groups.map((x) => x.members);
const groupOf = (set: GroupSet, id: string) => set.groups.findIndex((x) => x.members.includes(id));

describe("mixing", () => {
  it("puts everybody into exactly one group, evenly", () => {
    const set = filled(start(), people, input());
    expect(members(set).flat().sort()).toEqual(people);
    expect(members(set).map((m) => m.length).sort()).toEqual([4, 4, 4, 4, 5, 5]);
  });
  it.each([1, 2, 3, 4, 5])("keeps all rules when that is possible (%i)", (seed) => {
    const constellation = rules({ apart: [people.slice(0, 3)], together: [[people[5]!, people[6]!]], spread: [people.slice(10, 16)] });
    const set = filled(start(), people, input({ constellation, random: seeded(seed) }));
    expect(r.brokenRules([members(set)], constellation)).toEqual([]);
    expect(new Set(people.slice(0, 3).map((id) => groupOf(set, id))).size).toBe(3);
    expect(groupOf(set, people[5]!)).toBe(groupOf(set, people[6]!));
    expect(new Set(people.slice(10, 16).map((id) => groupOf(set, id))).size).toBe(6);
  });
  it("brings people together with others than last time", () => {
    const before = members(filled(start(), people, input()));
    const constellation = rules({}, before);
    const set = filled(start(), people, input({ constellation, random: seeded(7) }));
    expect(r.brokenRules([members(set)], constellation)).toEqual([]);
    // Six groups have room for the five people of a former group, so nobody meets anybody again.
    for (const former of before) expect(new Set(former.map((id) => groupOf(set, id))).size).toBe(former.length);
  });
  it("does not look at the rules when the set goes without them", () => {
    const set = { ...start(), usesRules: false };
    expect(filled(set, people, input({ constellation: rules({ apart: [people.slice(0, 6)] }) }))).toEqual(filled(set, people, input()));
  });
  it("follows the more important rule when two contradict", () => {
    const pair = [people[0]!, people[1]!];
    const constellation = rules({ apart: [pair], together: [pair] });
    expect(r.brokenRules([members(filled(start(), people, input({ constellation })))], constellation).map((b) => b.kind)).toEqual(["together"]);
    const turned = { ...constellation, order: r.moveRule(r.defaultGroupRules([]), 1, -1).order };
    expect(r.brokenRules([members(filled(start(), people, input({ constellation: turned })))], turned).map((b) => b.kind)).toEqual(["apart"]);
  });
  it("leaves absent people without a group", () => {
    const absent = new Set(people.slice(0, 2));
    const set = filled(start(), people.slice(2), input({ absent }));
    expect(openPeople(mixed(set, input({ absent })), people)).toEqual(people.slice(0, 2));
    expect(set.groups).toHaveLength(6);
  });
  it("does not touch a locked group, even with absent people in it", () => {
    let set = start();
    for (const id of people.slice(0, 4)) set = movePerson(set, id, 2, new Set());
    set = setLocked(set, 2, true);
    const next = mixed(filled(set, people.slice(4), input()), input({ absent: new Set([people[0]!]) }));
    expect(next.groups[2]).toEqual(set.groups[2]);
    for (const id of people.slice(0, 4)) expect(next.roles[id]).toEqual(set.roles[id]);
    expect(members(next).flat().sort()).toEqual(people);
  });
  it("is fast enough for a click", () => {
    const pair = [people[0]!, people[1]!];
    const began = performance.now();
    filled(start(), people, input({ constellation: rules({ apart: [pair], together: [pair] }) }));
    expect(performance.now() - began).toBeLessThan(1000);
  });
});

describe("mixing who is in the groups", () => {
  const some = () => people.slice(0, 7).reduce((set, id, i) => movePerson(set, id, i < 5 ? 0 : 1, new Set()), start());
  it("changes who is with whom, but neither the sizes nor who is open", () => {
    const set = some();
    const next = mixed(set, input({ random: seeded(3) }));
    expect(members(next).map((m) => m.length)).toEqual([5, 2, 0, 0, 0, 0]);
    expect(members(next).flat().sort()).toEqual(people.slice(0, 7));
    expect(members(next)).not.toEqual(members(set));
  });
  it("leaves absent people where they are", () => {
    const set = some();
    const absent = new Set([people[0]!, people[6]!]);
    for (const seed of [1, 2, 3]) {
      const next = mixed(set, input({ absent, random: seeded(seed) }));
      expect([groupOf(next, people[0]!), groupOf(next, people[6]!)]).toEqual([0, 1]);
    }
  });
  it("does nothing, and is not offered, while nobody who is here is in an open group", () => {
    expect(mixed(start(), input())).toEqual(start());
    expect(canMix(start(), new Set())).toBe(false);
    expect(canMix(some(), new Set())).toBe(true);
    expect(canMix(some(), new Set(people))).toBe(false);
    expect(canMix(setLocked(setLocked(some(), 0, true), 1, true), new Set())).toBe(false);
  });
});

describe("filling what is open", () => {
  it("moves nobody who is in a group and keeps the jobs", () => {
    let set = start();
    for (const id of people.slice(0, 5)) set = movePerson(set, id, 0, new Set());
    const next = filled(set, people.slice(5), input());
    expect(next.groups[0]!.members.slice(0, 5)).toEqual(people.slice(0, 5));
    expect(next.roles).toMatchObject(set.roles);
    expect(openPeople(next, people)).toEqual([]);
  });
  it("gives absent people a group at the end, but no job", () => {
    const absent = new Set([people[0]!]);
    const next = filled(filled(start(), people, input({ absent })), [people[0]!], input({ absent }));
    expect(groupOf(next, people[0]!)).toBeGreaterThanOrEqual(0);
    expect(next.roles[people[0]!]).toBeUndefined();
  });
  it("does nothing when every group is locked", () => {
    let set = start();
    set.groups.forEach((_, i) => (set = setLocked(set, i, true)));
    expect(filled(set, people, input()).groups).toEqual(set.groups);
  });
});

describe("handing out the jobs", () => {
  it("gives every job once per group and keeps what was chosen by hand", () => {
    const first = filled(start(), people, input());
    const id = first.groups[0]!.members[0]!;
    const set = handOutJobs(chooseJobs(first, id, ["C"]), new Set(), seeded(3));
    expect(set.roles[id]).toEqual(["C"]);
    for (const g of set.groups) expect(g.members.map((m) => jobText(set, m)).filter(Boolean).sort()).toEqual(["A", "B", "C"]);
  });
});

describe("the rules themselves", () => {
  const base = r.defaultGroupRules(["Zeitwache"]);
  it("are valid from the start and need two people per entry", () => {
    expect(r.groupRulesSchema.safeParse(base).success).toBe(true);
    expect(r.addEntry(base, "AX23", "apart", ["P001"])).toBeNull();
    const one = r.addEntry(base, "AX23", "apart", ["P001", "P002"])!;
    expect(r.entryCount(one, "AX23")).toBe(1);
    expect(r.entryCount(one, "BY25")).toBe(0);
    expect(r.entryCount(r.removeEntry(one, "AX23", "apart", 0), "AX23")).toBe(0);
  });
  it("refuse an order in which a kind is missing or stands twice", () => {
    expect(r.groupRulesSchema.safeParse({ ...base, order: base.order.slice(1) }).success).toBe(false);
    expect(r.groupRulesSchema.safeParse({ ...base, order: [...base.order, base.order[0]] }).success).toBe(false);
  });
  it("do not count when switched off", () => {
    const off = r.switchRule(base, "apart", false);
    const constellation = { ...rules({ apart: [["P001", "P002"]] }), order: off.order };
    expect(r.costOf([[["P001", "P002"]]], constellation)).toBe(0);
  });
  it("cannot be moved beyond the ends", () => {
    expect(r.moveRule(base, 0, -1)).toBe(base);
    expect(r.moveRule(base, 0, 1).order.map((o) => o.kind)).toEqual(["together", "apart", "spread", "fresh"]);
  });
  it("know every job once", () => {
    expect(r.addJob(base, " zeitwache ")).toBeNull();
    expect(r.addJob(base, "  ")).toBeNull();
    expect(r.addJob(base, "Technik")!.jobs).toEqual(["Zeitwache", "Technik"]);
    expect(r.removeJob(base, "Zeitwache").jobs).toEqual([]);
  });
});
