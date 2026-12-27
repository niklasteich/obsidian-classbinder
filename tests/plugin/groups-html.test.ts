import { describe, expect, it, vi } from "vitest";
vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});
import { messages } from "../../src/core/index.js";
import { groupsHtml, type GroupsPrintWhat } from "../../plugin/src/groups-html.js";
import { linesOf, readGroupsForm } from "../../plugin/src/groups-form.js";
import { movePerson, nameGroup, newGroupSet, type GroupSet } from "../../plugin/src/groups.js";

const t = messages.plugin.groups;
const people = Array.from({ length: 12 }, (_, i) => `P${String(i).padStart(3, "0")}`);
const build = (kind: GroupSet["kind"], topics: string[] = []) => {
  let set = newGroupSet({ id: "gprint1", className: "AX23", date: "2026-09-01", name: "Projekt <b>", kind, size: 4, rest: "larger", jobs: kind === "jigsaw" ? [] : ["Zeitwache"], topics }, people.length);
  people.forEach((id, i) => (set = movePerson(set, id, i % 3, new Set())));
  return nameGroup(set, 0, "Team Rot");
};
const print = (set: GroupSet, what: GroupsPrintWhat) => groupsHtml({ set, what, labelOf: (id) => `Name ${id}`, language: "de" });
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
  it("names both stations of a jigsaw", () => {
    const set = build("jigsaw", ["Klassen", "Vererbung"]);
    expect(print(set, "cards")).toContain(t.print.first(`${t.print.experts("A")} (Klassen)`));
    expect(print(set, "cards")).toContain(t.print.then("Team Rot"));
    expect(count(print(set, "tents"), 'class="page tent"')).toBe(5);
    expect(count(print(set, "overview"), "Name P000")).toBe(2);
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
  const typed = { name: " Projekt  A ", kind: "groups", size: "3", rest: "smaller", topics: "", jobs: "A\nB", ownJob: "Technik", absent: "P001" };
  it("reads what was typed", () => {
    expect(readGroupsForm(typed)).toEqual({ edit: { name: "Projekt A", kind: "groups", size: 3, rest: "smaller", jobs: ["A", "B", "Technik"], topics: [] }, absent: new Set(["P001"]) });
  });
  it("gives a jigsaw topics instead of jobs, at most one per place", () => {
    expect(readGroupsForm({ ...typed, kind: "jigsaw", topics: "X\n\nY\nX" })).toMatchObject({ edit: { jobs: [], topics: ["X", "Y"] } });
    expect(readGroupsForm({ ...typed, kind: "jigsaw", topics: "1\n2\n3\n4" })).toMatchObject({ field: "topics" });
    expect(readGroupsForm({ ...typed, kind: "jigsaw", topics: "1" })).toMatchObject({ field: "topics" });
  });
  it("needs a name", () => {
    expect(readGroupsForm({ ...typed, name: "  " })).toMatchObject({ field: "name" });
    expect(linesOf(undefined)).toEqual([]);
  });
});
