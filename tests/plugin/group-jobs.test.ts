import { describe, expect, it } from "vitest";
import * as j from "../../plugin/src/group-jobs.js";
import { filled, mixed, type MixInput } from "../../plugin/src/group-mix.js";
import { defaultGroupRules } from "../../plugin/src/group-rules.js";
import { groupSetSchema, movePerson, newGroupSet, setLocked, type GroupSet } from "../../plugin/src/groups.js";

const people = Array.from({ length: 11 }, (_, i) => `P${String(i).padStart(3, "0")}`);
const nobody = new Set<string>();
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const input = (over: Partial<MixInput> = {}): MixInput => ({ people, absent: nobody, constellation: { order: defaultGroupRules([]).order, people: { apart: [], together: [], spread: [] }, before: [] }, random: seeded(1), ...over });
const largestFirst = (set: GroupSet): GroupSet => ({ ...set, groups: [...set.groups].sort((a, b) => b.members.length - a.members.length) });
/** Groups of 4, 4 and 3 people. */
const start = (...jobs: string[]): GroupSet => largestFirst(filled(newGroupSet({ id: "gjobs1", className: "AX23", date: "2026-09-01", name: "P", kind: "groups", size: 4, rest: "smaller", jobs, topics: [], startsWith: "experts", returns: true }, people.length), people, input()));
const inGroups = (set: GroupSet) => set.groups.map((g) => g.members.flatMap((id) => set.roles[id] ?? []).sort());
const loads = (set: GroupSet, group: number) => set.groups[group]!.members.map((id) => set.roles[id]?.length ?? 0).sort();

describe("handing the jobs out", () => {
  it.each([[["A"]], [["A", "B", "C", "D"]], [["A", "B", "C", "D", "E", "F"]]])("gives %j once to every group, whatever its size", (jobs) => {
    const set = j.jobsAnew(start(...jobs), nobody, seeded(2));
    for (const inGroup of inGroups(set)) expect(inGroup).toEqual(jobs);
  });
  it("spreads more jobs than people evenly", () => {
    const set = j.jobsAnew(start("A", "B", "C", "D", "E", "F"), nobody, seeded(2));
    expect(loads(set, 0)).toEqual([1, 1, 2, 2]);
  });
  it("gives a single job to anybody, not always to the first of the group", () => {
    let set = start("A");
    const places = new Set<number>();
    const random = seeded(4);
    for (let n = 0; n < 40; n++) {
      set = j.jobsAnew(set, nobody, random);
      places.add(set.groups[0]!.members.findIndex((id) => set.roles[id] !== undefined));
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3]);
  });
  it("comes out differently every time as long as it can", () => {
    let set = start("A");
    const random = seeded(5);
    for (let n = 0; n < 30; n++) {
      const next = j.jobsAnew(set, nobody, random);
      expect(next.roles).not.toEqual(set.roles);
      set = next;
    }
  });
  it("gives absent people nothing and leaves a locked group alone", () => {
    const set = start("A", "B", "C", "D");
    const absent = new Set([set.groups[1]!.members[0]!]);
    const next = j.jobsAnew(setLocked(set, 0, true), absent, seeded(3));
    for (const id of set.groups[0]!.members) expect(next.roles[id]).toEqual(set.roles[id]);
    expect(next.roles[[...absent][0]!]).toBeUndefined();
    expect(inGroups(next)[1]).toEqual(["A", "B", "C", "D"]);
  });
  it("starts anew where a job was chosen by hand, while mixing keeps it", () => {
    const [first, second] = start("A").groups[0]!.members as [string, string];
    const both = j.chooseJobs(j.chooseJobs(start("A"), first, ["A"]), second, ["A"]);
    expect(inGroups(j.jobsAnew(both, nobody, seeded(3)))[0]).toEqual(["A"]);
    expect(j.jobsAnew(both, nobody, seeded(3)).byHand).toEqual([]);
    const byHand = j.chooseJobs(start("A"), first, ["Own"]);
    expect(mixed(byHand, input({ random: seeded(8) })).roles[first]).toEqual(["Own"]);
  });
});

describe("jobs when people come and go", () => {
  it("stay in the group somebody leaves, and a newcomer relieves whoever has two", () => {
    const set = start("A", "B", "C", "D");
    const who = set.groups[0]!.members[0]!;
    const without = movePerson(set, who, null, nobody);
    expect(inGroups(without)[0]).toEqual(["A", "B", "C", "D"]);
    expect(loads(without, 0)).toEqual([1, 1, 2]);
    const back = movePerson(without, who, 0, nobody);
    expect(inGroups(back)[0]).toEqual(["A", "B", "C", "D"]);
    expect(loads(back, 0)).toEqual([1, 1, 1, 1]);
  });
  it("stay in the group of somebody who is missing", () => {
    const set = start("A", "B", "C", "D");
    const who = set.groups[0]!.members[0]!;
    const next = j.passJobsOn(set, who, new Set([who]));
    expect(next.roles[who]).toBeUndefined();
    expect(inGroups(next)[0]).toEqual(["A", "B", "C", "D"]);
  });
  it("are all there once the rest is distributed", () => {
    const empty = { ...start("A", "B", "C", "D", "E"), roles: {}, byHand: [] };
    const none = { ...empty, groups: empty.groups.map(() => ({ name: "", members: [] })) };
    for (const inGroup of inGroups(filled(none, people, input()))) expect(inGroup).toEqual(["A", "B", "C", "D", "E"]);
  });
});

describe("the name of a job", () => {
  it("changes everywhere without anybody getting another job, in locked groups too", () => {
    const set = setLocked(start("A", "B"), 0, true);
    const next = j.renameJob(set, "A", "Uhr");
    expect(next.jobs).toEqual(["Uhr", "B"]);
    for (const id of people) expect(j.jobText(next, id)).toBe(j.jobText(set, id).replace("A", "Uhr"));
    expect(j.renameJob(set, "Z", "Uhr")).toBe(set);
  });
  it("counts once when the new name was there already", () => {
    const next = j.renameJob(start("A", "B"), "A", "B");
    expect(next.jobs).toEqual(["B"]);
  });
});

describe("stored groups", () => {
  it("are read with one job per person as text, as saved before", () => {
    const set = start("A");
    const old = { ...set, roles: Object.fromEntries(Object.entries(set.roles).map(([id, jobs]) => [id, jobs[0]])) };
    expect(groupSetSchema.parse(old)).toEqual(set);
  });
});
