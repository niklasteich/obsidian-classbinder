import { describe, expect, it, vi } from "vitest";
vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});
import { messages } from "../../src/core/index.js";
import { groupsHtml, type GroupsPrintWhat } from "../../plugin/src/groups-html.js";
import type { GroupSide } from "../../plugin/src/jigsaw.js";
import { linesOf, newEdit, readGroupsForm, readJobs } from "../../plugin/src/groups-form.js";
import { movePerson, nameGroup, newGroupSet, type GroupSet } from "../../plugin/src/groups.js";

const t = messages.plugin.groups;
const people = Array.from({ length: 12 }, (_, i) => `P${String(i).padStart(3, "0")}`);
const build = (kind: GroupSet["kind"], topics: string[] = []) => {
  let set = newGroupSet({ id: "gprint1", className: "AX23", date: "2026-09-01", name: "Projekt <b>", kind, size: 4, rest: "larger", jobs: kind === "jigsaw" ? [] : ["Zeitwache"], topics, startsWith: "experts", returns: true }, people.length);
  people.forEach((id, i) => (set = movePerson(set, id, i % 3, new Set())));
  return nameGroup(set, 0, "Team Rot");
};
const print = (set: GroupSet, what: GroupsPrintWhat, sides: GroupSide[] = ["experts", "homes"]) => groupsHtml({ set, what, sides, labelOf: (id) => `Name ${id}`, language: "de" });
const count = (html: string, part: string) => html.split(part).length - 1;

describe("printing the groups", () => {
  it("puts one card per person, eight per sheet", () => {
    const html = print(build("groups"), "cards");
    expect(count(html, 'class="card"')).toBe(12);
    expect(count(html, 'class="page cards"')).toBe(2);
    expect(html).toContain("Team Rot");
    expect(count(html, ">Zeitwache<")).toBe(3);
  });
  it("prints both sides of a sign per group", () => {
    const html = print(build("groups"), "tents");
    expect(count(html, 'class="page tent"')).toBe(3);
    expect(count(html, "Name P000")).toBe(2);
  });
  it("sets the letters of a sign smaller when many people are on it", () => {
    let set = build("groups");
    expect(print(set, "tents")).not.toContain("side front many");
    for (const id of people) set = movePerson(set, id, 0, new Set());
    expect(count(print(set, "tents"), "side front many")).toBe(1);
  });
  it("prints cards of their own for the expert groups and the home groups", () => {
    const set = build("jigsaw", ["Klassen", "Vererbung"]);
    const experts = print(set, "cards", ["experts"]);
    expect(count(experts, 'class="card"')).toBe(12);
    expect(experts).toContain('<div class="station">Experten A: Klassen</div>');
    expect(experts).toContain(`<div class="way">${t.then("Team Rot")}</div><div class="way">${t.last("Experten A")}</div>`);
    const mixed = print(set, "cards", ["homes"]);
    expect(mixed).toContain('<div class="station">Team Rot</div>');
    expect(mixed).toContain(`<div class="way">${t.last("Experten A")}</div>`);
    expect(mixed).not.toContain("Danach");
    expect(count(print(set, "cards"), 'class="card"')).toBe(24);
  });
  it("follows the order of the lesson and says nothing about going back when nobody does", () => {
    const set: GroupSet = { ...build("jigsaw", ["Klassen", "Vererbung"]), startsWith: "homes", returns: false };
    expect(print(set, "cards", ["homes"])).toContain(`<div class="way">${t.then("Experten A")}</div>`);
    expect(print(set, "cards", ["experts"])).not.toContain('class="way"');
    const html = print(set, "overview");
    expect(html.indexOf(t.first(t.sides.homes))).toBeGreaterThan(0);
    expect(html.indexOf(t.then(t.sides.experts))).toBeGreaterThan(html.indexOf(t.first(t.sides.homes)));
  });
  it("prints signs and overview for one kind of groups or both", () => {
    const set = build("jigsaw", ["Klassen", "Vererbung"]);
    expect(count(print(set, "tents"), 'class="page tent"')).toBe(5);
    expect(count(print(set, "tents", ["experts"]), 'class="page tent"')).toBe(2);
    expect(count(print(set, "overview"), "Name P000")).toBe(2);
    expect(print(set, "overview", ["homes"])).toContain(`<h2>${t.sides.homes}</h2>`);
  });
  it("escapes what was typed", () => {
    expect(print(build("groups"), "overview")).toContain("Projekt &lt;b&gt;");
  });
  it("leaves out empty groups", () => {
    const set = { ...build("groups") };
    expect(count(print({ ...set, groups: [...set.groups, { name: "Leer", members: [] }] }, "tents"), "Leer")).toBe(0);
  });
});

describe("the form for groups", () => {
  const typed = { name: " Projekt  A ", kind: "groups", size: "3", rest: "smaller", topics: "", jobs: "A\nB", ownJobs: "Technik\n", absent: "P001" };
  const known = { edit: newEdit("P"), jobs: ["A", "B", "Moderation"] };
  it("reads what was typed", () => {
    expect(readGroupsForm(typed, known)).toEqual({ edit: { name: "Projekt A", kind: "groups", size: 3, rest: "smaller", jobs: ["A", "B", "Technik"], topics: [], startsWith: "experts", returns: false }, absent: new Set(["P001"]), renamed: [] });
  });
  it("gives a jigsaw topics instead of jobs, at most one per place", () => {
    expect(readGroupsForm({ ...typed, kind: "jigsaw", topics: "X\n\nY\nX" }, known)).toMatchObject({ edit: { jobs: [], topics: ["X", "Y"] } });
    expect(readGroupsForm({ ...typed, kind: "jigsaw", topics: "1\n2\n3\n4" }, known)).toMatchObject({ field: "topics" });
    expect(readGroupsForm({ ...typed, kind: "jigsaw", topics: "1" }, known)).toMatchObject({ field: "topics" });
  });
  it("reads the order of a jigsaw", () => {
    expect(readGroupsForm({ ...typed, kind: "jigsaw", startsWith: "homes", returns: "returns" }, known)).toMatchObject({ edit: { startsWith: "homes", returns: true } });
  });
  it("starts without any job ticked", () => {
    expect(newEdit("P").jobs).toEqual([]);
  });
  it("takes several own jobs, each once, and one of the list under its own name", () => {
    expect(readGroupsForm({ ...typed, ownJobs: "Technik\n  Foto  graf \ntechnik\nmoderation\na" }, known)).toMatchObject({ edit: { jobs: ["A", "B", "Technik", "Foto graf", "Moderation"] } });
  });
  it("tells an own job that was typed over from one that was removed", () => {
    const before = { edit: { ...newEdit("P"), jobs: ["A", "X", "Y", "Z"] }, jobs: ["A"] };
    expect(readJobs({ jobs: "A", ownJobs: "X\n\nZett\nNeu" }, before.edit.jobs, before.jobs)).toEqual({ jobs: ["A", "X", "Zett", "Neu"], renamed: [["Z", "Zett"]] });
  });
  it("needs a name", () => {
    expect(readGroupsForm({ ...typed, name: "  " }, known)).toMatchObject({ field: "name" });
    expect(linesOf(undefined)).toEqual([]);
  });
});
