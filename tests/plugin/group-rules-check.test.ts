import { describe, expect, it } from "vitest";
import { entryProblem, savedEntryProblem } from "../../plugin/src/group-rules-check.js";
import type { ClassRules, PeopleKind } from "../../plugin/src/group-rules.js";

const rules = (over: Partial<ClassRules> = {}): ClassRules => ({ apart: [], together: [], spread: [], ...over });
const check = (over: Partial<ClassRules>, kind: PeopleKind, ...people: string[]) => entryProblem(rules(over), kind, people);
const double = { isDouble: true };
const against = (kind: PeopleKind, ...people: string[]) => ({ isDouble: false, against: kind, people });

describe("an entry that is there already", () => {
  it.each(["apart", "together", "spread"] as const)("is found in any order (%s)", (kind) => {
    expect(check({ [kind]: [["A", "B", "C"]] }, kind, "C", "A", "B")).toEqual(double);
    expect(check({ [kind]: [["A", "B"]] }, kind, "A", "C")).toBeNull();
  });
  it("is found within larger or connected entries when it says nothing new", () => {
    expect(check({ apart: [["A", "B", "C"]] }, "apart", "A", "C")).toEqual(double);
    expect(check({ apart: [["A", "B"], ["B", "C"], ["A", "C"]] }, "apart", "A", "B", "C")).toEqual(double);
    expect(check({ apart: [["A", "B"], ["B", "C"]] }, "apart", "A", "C")).toBeNull();
    expect(check({ together: [["A", "B"], ["B", "C"]] }, "together", "A", "C")).toEqual(double);
    expect(check({ spread: [["A", "B", "C"]] }, "spread", "A", "B")).toBeNull();
  });
  it("may be wider than the one there is", () => {
    expect(check({ apart: [["A", "B"]] }, "apart", "A", "B", "C")).toBeNull();
    expect(check({ together: [["A", "B"]] }, "together", "A", "B", "C")).toBeNull();
  });
});

describe("entries that contradict each other", () => {
  it("are found between together and apart, in either order", () => {
    expect(check({ together: [["A", "B"]] }, "apart", "B", "A")).toEqual(against("together", "B", "A"));
    expect(check({ apart: [["A", "B"]] }, "together", "A", "B")).toEqual(against("apart", "A", "B"));
  });
  it("are found through others", () => {
    expect(check({ together: [["A", "B"], ["B", "C"]] }, "apart", "A", "C")).toEqual(against("together", "A", "C"));
    expect(check({ together: [["C", "D"], ["A", "B"]], apart: [["A", "D"]] }, "together", "B", "C")).toEqual(against("apart", "A", "D"));
    expect(check({ together: [["A", "B"]], apart: [["C", "D"]] }, "together", "B", "C")).toBeNull();
  });
  it("are found with people who are to be spread, only when all of them belong together", () => {
    expect(check({ together: [["A", "B", "C"]] }, "spread", "A", "C")).toEqual(against("together", "A", "C"));
    expect(check({ together: [["A", "B"]] }, "spread", "A", "B", "C")).toBeNull();
    expect(check({ spread: [["A", "B"]] }, "together", "A", "B", "C")).toEqual(against("spread", "A", "B"));
  });
});

describe("entries that are saved already", () => {
  it("are each compared with the others", () => {
    const saved = rules({ apart: [["A", "B"], ["B", "A"], ["C", "D"], ["E", "F"]], together: [["C", "D"]] });
    expect([0, 1, 2, 3].map((i) => savedEntryProblem(saved, "apart", i))).toEqual([double, double, against("together", "C", "D"), null]);
    expect(savedEntryProblem(saved, "together", 0)).toEqual(against("apart", "C", "D"));
  });
});
