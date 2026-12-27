import { describe, expect, it } from "vitest";
import * as g from "../../plugin/src/groups.js";

const people = Array.from({ length: 10 }, (_, i) => `P${String(i).padStart(3, "0")}`);
const edit: g.GroupSetEdit = { name: "Projekt", kind: "groups", size: 3, rest: "larger", jobs: ["A", "B"], topics: [] };
const nobody = new Set<string>();
const fresh = (over: Partial<g.GroupSetEdit> = {}) => g.newGroupSet({ ...edit, ...over, id: "gtest1", className: "AX23", date: "2026-09-01" }, people.length);
const [a, b, c, d] = people as [string, string, string, string];
const withPeople = () => {
  let set = fresh();
  set = g.movePerson(set, a, 0, nobody);
  set = g.movePerson(set, b, 0, nobody);
  return g.movePerson(set, c, 1, nobody);
};

describe("groups: how many there are", () => {
  it("starts with empty groups", () => {
    expect(fresh().groups).toEqual([1, 2, 3].map(() => ({ name: "", members: [] })));
    expect(g.groupSetSchema.safeParse(fresh()).success).toBe(true);
  });
  it.each([["larger", 10, 3], ["smaller", 10, 4], ["larger", 9, 3], ["smaller", 9, 3], ["larger", 2, 1], ["smaller", 0, 1]] as const)("%s groups of 3 for %i people: %i", (rest, count, expected) => {
    expect(g.groupCount({ size: 3, rest }, count)).toBe(expected);
  });
  it("never takes away a locked group", () => {
    const set = g.setLocked(withPeople(), 0, true);
    const smaller = g.fitGroups(set, 3);
    expect(smaller.groups).toHaveLength(1);
    expect(smaller.groups[0]!.members).toEqual([a, b]);
  });
});

describe("groups: moving and swapping", () => {
  it("gives a new person the first free job", () => {
    expect(withPeople().roles).toEqual({ [a]: "A", [b]: "B", [c]: "A" });
  });
  it("keeps the job when it is free in the other group, else takes a free one", () => {
    expect(g.movePerson(withPeople(), b, 1, nobody).roles[b]).toBe("B");
    expect(g.movePerson(withPeople(), a, 1, nobody).roles[a]).toBe("B");
  });
  it("keeps a job chosen by hand", () => {
    const set = g.chooseJob(withPeople(), a, "Own");
    expect(g.movePerson(set, a, 1, nobody).roles[a]).toBe("Own");
  });
  it("takes a person out with the job", () => {
    const set = g.movePerson(g.chooseJob(withPeople(), a, "B"), a, null, nobody);
    expect(g.openPeople(set, people)).toContain(a);
    expect(set.roles[a]).toBeUndefined();
    expect(set.byHand).toEqual([]);
  });
  it("swaps places and jobs", () => {
    const set = g.swapPeople(withPeople(), b, c, nobody);
    expect(set.groups.map((x) => x.members)).toEqual([[a, c], [b], []]);
    expect(set.roles).toEqual({ [a]: "A", [c]: "B", [b]: "A" });
  });
  it("swaps with somebody who has no group", () => {
    const set = g.swapPeople(withPeople(), a, d, nobody);
    expect(set.groups[0]!.members).toEqual([d, b]);
    expect(set.roles[d]).toBe("A");
    expect(set.roles[a]).toBeUndefined();
  });
  it("gives absent people no job, and passes theirs on", () => {
    expect(g.movePerson(withPeople(), d, 2, new Set([d])).roles[d]).toBeUndefined();
    const three = g.movePerson(withPeople(), d, 0, nobody);
    expect(three.roles[d]).toBeUndefined();
    expect(g.passJobOn(three, a, new Set([a])).roles).toEqual({ [b]: "B", [c]: "A", [d]: "A" });
  });
});

describe("groups: a locked group", () => {
  const set = g.setLocked(withPeople(), 0, true);
  it("does not change until it is unlocked", () => {
    expect(g.movePerson(set, d, 0, nobody)).toBe(set);
    expect(g.movePerson(set, a, 1, nobody)).toBe(set);
    expect(g.movePerson(set, a, null, nobody)).toBe(set);
    expect(g.swapPeople(set, a, c, nobody)).toBe(set);
    expect(g.chooseJob(set, a, "B")).toBe(set);
    expect(g.passJobOn(set, a, new Set([a]))).toBe(set);
    expect(g.nameGroup(set, 0, "Neu").groups[0]!.name).toBe("");
  });
  it("survives resetting and another size with its people and jobs", () => {
    for (const next of [g.emptied(set), g.editGroupSet(set, { ...edit, size: 5, jobs: [] }, people.length)]) {
      expect(next.groups[0]).toEqual(set.groups[0]);
      expect(next.roles).toEqual({ [a]: "A", [b]: "B" });
      expect(next.groups[1]!.members).toEqual([]);
    }
  });
  it("is an ordinary group again after unlocking", () => {
    expect(g.setLocked(set, 0, false)).toEqual(withPeople());
  });
});

describe("groups: editing", () => {
  it("changes nothing when nothing was changed", () => {
    expect(g.editGroupSet(withPeople(), edit, people.length)).toEqual(withPeople());
  });
  it("keeps the names of the groups when they are reset", () => {
    const set = g.emptied(g.nameGroup(withPeople(), 0, "  Team   Rot "));
    expect(set.groups[0]).toEqual({ name: "Team Rot", members: [] });
    expect(set.roles).toEqual({});
  });
  it("takes away a job that is no longer used", () => {
    expect(g.editGroupSet(withPeople(), { ...edit, jobs: ["A"] }, people.length).roles).toEqual({ [a]: "A", [c]: "A" });
  });
  it("leaves out who is no longer in the class", () => {
    expect(g.forClass(withPeople(), people.slice(1)).groups[0]!.members).toEqual([b]);
    const set = withPeople();
    expect(g.forClass(set, people)).toBe(set);
  });
});

describe("groups: the groups before", () => {
  const other = { ...withPeople(), id: "gtest0", date: "2026-08-20" };
  it("come from the last set of the class that has people", () => {
    const elsewhere = { ...other, id: "gtest9", className: "BY25", date: "2026-08-30" };
    const empty = { ...fresh(), id: "gtest8", date: "2026-08-31" };
    expect(g.groupsBefore(fresh(), [other, elsewhere, empty, fresh()])).toEqual([[a, b], [c], []]);
  });
  it("are the own ones when the same set is arranged again on another day", () => {
    const again = g.arrangedOn(withPeople(), "2026-09-08");
    expect(again.date).toBe("2026-09-08");
    expect(g.groupsBefore(again, [other])).toEqual([[a, b], [c]]);
    expect(g.arrangedOn(withPeople(), "2026-09-01").before).toBeUndefined();
  });
});

describe("groups: jigsaw", () => {
  it("sends one person of every home group to every topic", () => {
    let set = fresh({ kind: "jigsaw", jobs: [], topics: ["X", "Y", "Z"] });
    people.slice(0, 9).forEach((id, i) => (set = g.movePerson(set, id, i % 3, nobody)));
    const experts = g.expertGroups(set);
    expect(experts).toHaveLength(3);
    for (const group of experts) expect(group.map((p) => p.home)).toEqual([0, 1, 2]);
  });
  it("spreads the extra people over the topics", () => {
    expect([0, 1, 2].map((group) => g.topicAt(3, group, 3))).toEqual([0, 1, 2]);
    expect(g.topicCount({ topics: [], size: 4 })).toBe(4);
  });
});
