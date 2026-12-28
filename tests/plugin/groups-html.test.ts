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
    expect(experts).toContain(`<div class="station">${t.expertTitle("Klassen")}</div>`);
    expect(experts).toContain(`<div class="way">${t.then("Team Rot")}</div><div class="way">${t.last(t.expertGroup("Klassen"))}</div>`);
    const mixed = print(set, "cards", ["homes"]);
    expect(mixed).toContain('<div class="station">Team Rot</div>');
    expect(mixed).toContain(`<div class="way">${t.last(t.expertGroup("Klassen"))}</div>`);
    expect(mixed).not.toContain("Danach");
    expect(count(print(set, "cards"), 'class="card"')).toBe(24);
  });
  it("follows the order of the lesson and says nothing about going back when nobody does", () => {
    const set: GroupSet = { ...build("jigsaw", ["Klassen", "Vererbung"]), startsWith: "homes", returns: false };
    expect(print(set, "cards", ["homes"])).toContain(`<div class="way">${t.then(t.expertGroup("Klassen"))}</div>`);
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
  it("names the topic behind every name of a home group, and letters only where no topic was entered", () => {
    const set = build("jigsaw", ["Klassen", "Vererbung"]);
    for (const what of ["cards", "tents", "overview"] as const) expect(print(set, what)).not.toContain("Experten A");
    expect(print(set, "tents", ["homes"])).toContain('Name P000 <span class="job">(Klassen)</span>');
    expect(print(set, "overview", ["homes"])).toContain('<span>Name P000</span><span class="job">Klassen</span>');
    expect(print(build("jigsaw"), "tents", ["homes"])).toContain('<span class="job">(Experten A)</span>');
    expect(print(build("jigsaw"), "cards", ["experts"])).toContain('<div class="station">Experten A</div>');
  });
  it("sets a long topic smaller on the cards", () => {
    const html = print(build("jigsaw", ["Klassen", "Vererbung und Schnittstellen in Projekten"]), "cards", ["experts"]);
    expect(count(html, 'class="station long"')).toBe(6);
    expect(count(html, 'class="station"')).toBe(6);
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
  const typed = { name: " Projekt  A ", kind: "groups", size: "3", topicCount: "2", rest: "smaller", topics: "", jobs: "A\nB", ownJobs: "Technik\n", absent: "P001" };
  const known = { edit: newEdit("P"), jobs: ["A", "B", "Moderation"], isNew: true, people: Array.from({ length: 9 }, (_, i) => [`P00${i}`, "N"] as const) };
  it("reads what was typed", () => {
    expect(readGroupsForm(typed, known)).toEqual({ edit: { name: "Projekt A", kind: "groups", size: 3, rest: "smaller", jobs: ["A", "B", "Technik"], topics: [], startsWith: "experts", returns: false }, absent: new Set(["P001"]), renamed: [] });
  });
  it("gives a jigsaw topics instead of jobs, and as many topics as lines, whatever was chosen", () => {
    const read = (topics: string, over = {}) => readGroupsForm({ ...typed, kind: "jigsaw", topics, ...over }, known);
    expect(read("X\n\n Y \nZ")).toMatchObject({ edit: { jobs: [], size: 3, topics: ["X", "Y", "Z"] } });
    expect(read("")).toMatchObject({ edit: { size: 2, topics: [] } });
    expect(read("1")).toEqual({ field: "topics", message: t.form.topicsTooFew(2) });
    expect(read("1\n2\n3\n4\n5")).toEqual({ field: "topics", message: t.form.topicsTooMany(4, 8) });
  });
  it("refuses a topic that is there twice, by name, instead of dropping it", () => {
    const read = (topics: string) => readGroupsForm({ ...typed, kind: "jigsaw", topics }, known);
    expect(read("Wasserfall\nDevOps\nScrum\nKanban\nscrum ")).toEqual({ field: "topics", message: t.form.topicRepeated("Scrum", 2) });
    expect(t.form.topicRepeated("Scrum", 2)).toBe("„Scrum“ steht zweimal da. Gib jedem Thema einen eigenen Namen.");
    expect(t.form.topicRepeated("Scrum", 3)).toContain("3-mal");
  });
  it("keeps the number of topics within what the people who are here allow", () => {
    const read = (topicCount: string, over = {}, absent = "") => readGroupsForm({ ...typed, kind: "jigsaw", topicCount, absent }, { ...known, ...over });
    expect(read("4")).toMatchObject({ edit: { size: 4 } });
    expect(read("5")).toMatchObject({ field: "topicCount", message: t.form.topicsTooMany(4, 9) });
    expect(read("", {}, "P000\nP001\nP002\nP003\nP004\nP005")).toMatchObject({ field: "topicCount", message: t.form.jigsawTooFew(4, 3) });
    // A set that is there already can be saved with its number, however many are absent.
    expect(read("5", { isNew: false, edit: { ...newEdit("P"), kind: "jigsaw", size: 5 } })).toMatchObject({ edit: { size: 5 } });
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
    const before = { ...known, edit: { ...newEdit("P"), jobs: ["A", "X", "Y", "Z"] }, jobs: ["A"] };
    expect(readJobs({ jobs: "A", ownJobs: "X\n\nZett\nNeu" }, before.edit.jobs, before.jobs)).toEqual({ jobs: ["A", "X", "Zett", "Neu"], renamed: [["Z", "Zett"]] });
  });
  it("needs a name", () => {
    expect(readGroupsForm({ ...typed, name: "  " }, known)).toMatchObject({ field: "name" });
    expect(linesOf(undefined)).toEqual([]);
  });
});
