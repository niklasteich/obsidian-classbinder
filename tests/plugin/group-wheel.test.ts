import { describe, expect, it } from "vitest";
import { defaultGroupRules, type Constellation } from "../../plugin/src/group-rules.js";
import type { MixInput } from "../../plugin/src/group-mix.js";
import { currentGroup, drawNext, nextPerson, startWheel, stopAngle, type Wheel } from "../../plugin/src/group-wheel.js";
import { firstNames } from "../../plugin/src/first-names.js";
import { movePerson, newGroupSet, type GroupSet } from "../../plugin/src/groups.js";
import { colorOf } from "../../plugin/src/wheel-drawing.js";

const people = Array.from({ length: 11 }, (_, i) => `P${String(i).padStart(3, "0")}`);
const constellation: Constellation = { order: defaultGroupRules([]).order, people: { apart: [[people[0]!, people[1]!]], together: [], spread: [] }, before: [] };
const input = (over: Partial<MixInput> = {}): MixInput => ({ people, absent: new Set(), constellation, random: Math.random, ...over });
const empty = () => newGroupSet({ id: "gwheel1", className: "AX23", date: "2026-09-01", name: "P", kind: "groups", size: 4, rest: "smaller", jobs: [], topics: [], startsWith: "experts", returns: true }, people.length);
const place = (set: GroupSet, ids: string[], to: number) => ids.reduce((s, id) => movePerson(s, id, to, new Set()), set);

function turnAll(start: Wheel): { turns: number; placed: Map<string, number>; wheel: Wheel } {
  const placed = new Map<string, number>();
  let wheel = start;
  let turns = 0;
  while (nextPerson(wheel) !== undefined) {
    const next = drawNext(wheel);
    for (const p of next.appeared) placed.set(p.id, p.index);
    expect(next.wheel.left).toHaveLength(wheel.left.length - next.appeared.length);
    wheel = next.wheel;
    turns++;
  }
  return { turns, placed, wheel };
}

describe("the wheel", () => {
  it("plans no place for who is absent, so the groups of the others come out even", () => {
    const absent = new Set(people.slice(0, 3));
    const { plan } = startWheel(empty(), input({ absent }))!;
    expect(plan.groups.flatMap((g) => g.members).sort()).toEqual(people.slice(3));
  });
  it("draws everybody once, group by group, and the last group without turning", () => {
    const { turns, placed, wheel } = turnAll(startWheel(empty(), input())!);
    expect([...placed.keys()].sort()).toEqual(people);
    expect(turns).toBe(people.length - wheel.groups.at(-1)!.members.length);
    expect(placed.get(people[0]!)).not.toBe(placed.get(people[1]!));
    expect(currentGroup(wheel)).toBe(-1);
    expect(wheel.left).toEqual([]);
  });
  it("shows people who have a group in that group and draws the others", () => {
    const set = place(empty(), people.slice(2, 5), 1);
    const { placed } = turnAll(startWheel(set, input())!);
    for (const id of people.slice(2, 5)) expect(placed.get(id)).toBe(1);
    expect(placed.size).toBe(people.length);
  });
  it("leaves out absent people, in a group or not", () => {
    const absent = new Set([people[2]!, people[9]!]);
    const { placed } = turnAll(startWheel(place(empty(), people.slice(2, 5), 1), input({ absent }))!);
    expect([...placed.keys()].sort()).toEqual(people.filter((id) => !absent.has(id)));
  });
  it("has nothing to show when nobody is there", () => {
    expect(startWheel(empty(), input({ absent: new Set(people) }))).toBeNull();
    expect(startWheel(empty(), input({ people: [] }))).toBeNull();
  });
  it("turns for every name when there is only one group", () => {
    const one = newGroupSet({ ...empty(), size: 6, rest: "larger" }, 3);
    const { turns } = turnAll(startWheel(one, input({ people: people.slice(0, 3) }))!);
    expect(turns).toBeGreaterThan(0);
  });
});

describe("the drawing of the wheel", () => {
  it("stops with the pointer inside the slice that is drawn", () => {
    for (const slices of [1, 2, 7, 30]) {
      for (let slice = 0; slice < slices; slice++) {
        const atPointer = (((-stopAngle(slice, slices, 4, Math.random)) % 360) + 360) % 360;
        expect(Math.floor(atPointer / (360 / slices))).toBe(slice);
      }
    }
  });
  it("turns further when it takes longer", () => {
    expect(stopAngle(0, 5, 10, () => 0.5) - stopAngle(0, 5, 2, () => 0.5)).toBe(8 * 360);
  });
  it("never puts the same colour next to itself", () => {
    for (let slices = 2; slices <= 34; slices++) {
      for (let k = 0; k < slices; k++) expect(colorOf(k, slices)).not.toBe(colorOf((k + 1) % slices, slices));
    }
  });
});

describe("first names", () => {
  const p = (id: string, firstName: string, lastName: string) => ({ id, firstName, lastName });
  it("get letters of the last name only where they are needed", () => {
    const names = firstNames([p("1", "Mia", "Muster"), p("2", "Ben", "Beispiel"), p("3", "Ben", "Berg"), p("4", "", "Nur")]);
    expect([...names.values()]).toEqual(["Mia", "Ben Bei.", "Ben Ber.", "Nur"]);
  });
});
