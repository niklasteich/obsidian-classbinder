import { describe, expect, it } from "vitest";
import { filled, mixed, type MixInput } from "../../plugin/src/group-mix.js";
import { brokenRules, defaultGroupRules, type ClassRules, type Constellation } from "../../plugin/src/group-rules.js";
import { drawNext, nextPerson, shownWheel, startWheel } from "../../plugin/src/group-wheel.js";
import * as g from "../../plugin/src/groups.js";
import { divisionsOf, expertGroups, missingTopics, sidesOf } from "../../plugin/src/jigsaw.js";

const people = Array.from({ length: 26 }, (_, i) => `P${String(i).padStart(3, "0")}`);
const nobody = new Set<string>();
function seeded(seed = 1) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const rules = (over: Partial<ClassRules> = {}, before: string[][] = []): Constellation => ({ order: defaultGroupRules([]).order, people: { apart: [], together: [], spread: [], ...over }, before });
const input = (over: Partial<MixInput> = {}): MixInput => ({ people, absent: nobody, constellation: rules(), random: seeded(), ...over });
const edit: g.GroupSetEdit = { name: "P", kind: "jigsaw", size: 4, rest: "smaller", jobs: [], topics: [], startsWith: "experts", returns: true };
const start = (over: Partial<g.GroupSetEdit> = {}, count = people.length) => g.newGroupSet({ ...edit, ...over, id: "gjig1", className: "AX23", date: "2026-09-01" }, count);
const gaps = (set: g.GroupSet) => set.groups.flatMap((group) => missingTopics(set, group.members));

describe("jigsaw: every topic in every home group", () => {
  it.each([[30, 5, 6], [16, 5, 3], [26, 4, 6], [23, 3, 7], [7, 4, 1]])("%i people, %i topics: %i home groups", (count, size, groups) => {
    const some = Array.from({ length: count }, (_, i) => `P${String(i).padStart(3, "0")}`);
    const set = filled(start({ size }, count), some, input({ people: some }));
    expect(set.groups).toHaveLength(groups);
    expect(gaps(set)).toEqual([]);
    expect(expertGroups(set).flat().map((p) => p.id).sort()).toEqual(some);
    const sizes = expertGroups(set).map((x) => x.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });
  it("forms fewer groups when many are absent, and gives the absent a topic at the end", () => {
    const absent = new Set(people.slice(0, 6));
    const set = filled(start(), people.filter((id) => !absent.has(id)), input({ absent }));
    expect(set.groups).toHaveLength(5);
    expect(gaps(set)).toEqual([]);
    const all = filled(set, [...absent], input({ absent }));
    expect(expertGroups(all).flat()).toHaveLength(people.length);
  });
  it("leaves no gap for those who are here when the absent are placed first", () => {
    const absent = new Set(people.slice(0, 6));
    const first = filled(start({}), [...absent], input({ absent }));
    const set = filled(first, people.slice(6), input({ absent }));
    for (const group of set.groups) expect(missingTopics(set, group.members.filter((id) => !absent.has(id)))).toEqual([]);
  });
  it("fills missing topics first, and then the smallest groups and expert groups", () => {
    let set = filled(start({ size: 5 }, 22), people.slice(0, 22), input({ people: people.slice(0, 22) }));
    const out = [set.groups[0]!.members[0]!, set.groups[1]!.members[0]!, set.groups[3]!.members[0]!];
    for (const id of out) set = g.movePerson(set, id, null, nobody);
    const next = filled(set, out, input({ people: people.slice(0, 22), random: seeded(9) }));
    expect(gaps(next)).toEqual([]);
    const sizes = (all: { length: number }[]) => all.map((x) => x.length).sort((x, y) => y - x);
    expect(sizes(next.groups.map((x) => x.members))).toEqual([6, 6, 5, 5]);
    expect(sizes(expertGroups(next))).toEqual([5, 5, 4, 4, 4]);
  });
  it("puts somebody into a larger group when a topic is missing there, also when only an absent person has it", () => {
    const [a, b, c, d, e, f, late] = people as [string, string, string, string, string, string, string];
    const group = (...members: string[]) => ({ name: "", members });
    const set: g.GroupSet = { ...start({ size: 2 }), groups: [group(a, b), group(c, d, e)], topicOf: { [a]: 0, [b]: 1, [c]: 0, [d]: 0, [e]: 0 } };
    const next = filled(set, [late], input());
    expect(next.groups[1]!.members).toContain(late);
    expect(next.topicOf[late]).toBe(1);
    const away: g.GroupSet = { ...set, groups: [group(a, b), group(c, d, e, f)], topicOf: { ...set.topicOf, [f]: 1 } };
    const again = filled(away, [late], input({ absent: new Set([f]) }));
    expect(again.groups[1]!.members).toContain(late);
    expect(again.topicOf[late]).toBe(1);
  });
  it("has gaps only when there are fewer people than topics", () => {
    const some = people.slice(0, 3);
    expect(gaps(filled(start({}, 3), some, input({ people: some })))).toHaveLength(1);
  });
});

describe("jigsaw: mixing", () => {
  it("lets people change places, while every group keeps its size and its topics", () => {
    const set = filled(start(), people.slice(0, 20), input());
    const next = mixed(set, input({ random: seeded(6) }));
    const topics = (one: g.GroupSet) => one.groups.map((x) => x.members.map((id) => one.topicOf[id]).sort());
    expect(topics(next)).toEqual(topics(set));
    expect(next.groups.map((x) => x.members)).not.toEqual(set.groups.map((x) => x.members));
    expect(g.openPeople(next, people)).toEqual(people.slice(20));
  });
});

describe("jigsaw: changes by hand", () => {
  const set = filled(start(), people, input());
  const one = set.groups[0]!.members[0]!;
  it("names the topic that is missing after a move", () => {
    const [group, id] = set.groups.map((x, i) => [i, x.members.length === 4 ? x.members[0]! : null] as const).find(([, m]) => m !== null) as [number, string];
    const next = g.movePerson(set, id, (group + 1) % set.groups.length, nobody);
    expect(missingTopics(next, next.groups[group]!.members)).toEqual([set.topicOf[id]]);
  });
  it("takes the topic along when somebody is taken out, and gives the missing one back", () => {
    const [group, id] = set.groups.map((x, i) => [i, x.members.length === 4 ? x.members[0]! : null] as const).find(([, m]) => m !== null) as [number, string];
    const out = g.movePerson(set, id, null, nobody);
    expect(out.topicOf[id]).toBeUndefined();
    expect(g.movePerson(out, id, group, nobody).topicOf[id]).toBe(set.topicOf[id]);
  });
  it("puts a person into an expert group; without a home group one is found", () => {
    expect(g.moveToTopic(set, one, 3, nobody).topicOf[one]).toBe(3);
    const first = g.moveToTopic(start(), people[0]!, 2, nobody);
    const second = g.moveToTopic(first, people[1]!, 2, nobody);
    expect(second.groups.map((x) => x.members.length).slice(0, 3)).toEqual([1, 1, 0]);
    expect(expertGroups(second)[2]!.map((p) => p.id)).toEqual([people[0], people[1]]);
  });
  it("leaves a locked group alone", () => {
    const locked = g.setLocked(set, 0, true);
    expect(g.moveToTopic(locked, one, 3, nobody)).toBe(locked);
    const next = mixed(locked, input({ random: seeded(5) }));
    for (const id of set.groups[0]!.members) expect(next.topicOf[id]).toBe(set.topicOf[id]);
    expect(gaps(next)).toEqual([]);
  });
  it("keeps the arrangement when only the order of the lesson changes", () => {
    const next = g.editGroupSet(set, { ...edit, startsWith: "homes", returns: false }, people.length);
    expect(next).toEqual({ ...set, startsWith: "homes", returns: false });
    expect(sidesOf(next)).toEqual(["homes", "experts"]);
  });
  it("empties the groups when the number of topics changes, and makes as many as fit the people who are here", () => {
    const next = g.editGroupSet(set, { ...edit, size: 5 }, people.length, 18);
    expect(next.groups.map((x) => x.members)).toEqual([[], [], []]);
    expect(next.topicOf).toEqual({});
  });
  it("gives everybody a topic when plain groups become a jigsaw", () => {
    const plain = people.reduce((next, id, i) => g.movePerson(next, id, i % 6, nobody), start({ kind: "groups", rest: "larger" }));
    const next = g.editGroupSet(plain, { ...edit, rest: "larger" }, people.length);
    expect(next.groups.map((x) => x.members)).toEqual(plain.groups.map((x) => x.members));
    expect(gaps(next)).toEqual([]);
  });
  it("reads a file from before the topics were stored", () => {
    const { topicOf: _topics, startsWith: _start, returns: _returns, ...old } = set;
    const read = g.forClass(g.groupSetSchema.parse(old), people);
    expect(read).toMatchObject({ startsWith: "experts", returns: true });
    expect(expertGroups(read).flat()).toHaveLength(people.length);
  });
});

describe("jigsaw: the rules hold in both kinds of groups", () => {
  it.each([1, 2, 3, 4, 5])("keeps people apart in both and together in one of them (%i)", (seed) => {
    const constellation = rules({ apart: [people.slice(0, 2), people.slice(2, 4)], together: [people.slice(5, 7)], spread: [people.slice(10, 16)] });
    const set = filled(start(), people, input({ constellation, random: seeded(seed) }));
    expect(brokenRules(divisionsOf(set), constellation)).toEqual([]);
    expect(gaps(set)).toEqual([]);
  });
  it("can bring everybody together with others than last time", () => {
    const first = filled(start(), people, input());
    const constellation = rules({}, divisionsOf(first).flat());
    expect(brokenRules(divisionsOf(filled(start(), people, input({ constellation, random: seeded(4) }))), constellation)).toEqual([]);
  });
  it("says in which groups a rule fails", () => {
    // Five people cannot be apart in four expert groups, but they can in six home groups.
    const constellation = rules({ apart: [people.slice(0, 5)] });
    const set = filled(start(), people, input({ constellation }));
    expect(brokenRules(divisionsOf(set), constellation)).toEqual([{ kind: "apart", at: [0] }]);
  });
});

describe("jigsaw: the wheel", () => {
  const turnAll = (set: g.GroupSet, over: Partial<MixInput> = {}) => {
    const first = startWheel(set, input(over))!;
    let wheel = first;
    let saved = g.readyForPeople(set, people.length, people.length - (over.absent?.size ?? 0));
    while (nextPerson(wheel) !== undefined) {
      const next = drawNext(wheel);
      for (const p of next.appeared) saved = g.isAssigned(saved, p.id) ? saved : g.takeSeat(saved, wheel.plan, p.id, nobody);
      wheel = next.wheel;
    }
    return { wheel, saved };
  };
  it.each(["experts", "homes"] as const)("fills the first groups of the lesson (%s) and settles the others too", (startsWith) => {
    const { wheel, saved } = turnAll(start({ startsWith }));
    expect(wheel.side).toBe(startsWith);
    expect(wheel.groups).toHaveLength(startsWith === "experts" ? 4 : 6);
    expect(gaps(saved)).toEqual([]);
    expect(saved.topicOf).toEqual(wheel.plan.topicOf);
    expect(expertGroups(saved).map((x) => x.map((p) => p.id))).toHaveLength(4);
  });
  it("keeps who was put into an expert group before", () => {
    const set = g.moveToTopic(g.moveToTopic(start(), people[0]!, 2, nobody), people[1]!, 2, nobody);
    const { wheel, saved } = turnAll(set);
    expect(wheel.groups[2]!.shown).toEqual(expect.arrayContaining([people[0], people[1]]));
    expect(gaps(saved)).toEqual([]);
  });
  it("shows either kind of groups without those who are absent", () => {
    const set = filled(start(), people, input());
    const shown = shownWheel(set, "homes", new Set([people[0]!]));
    expect(shown.groups.flatMap((x) => x.shown).sort()).toEqual(people.slice(1));
    expect(nextPerson(shown)).toBeUndefined();
  });
});
