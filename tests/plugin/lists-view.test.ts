import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { renderListsSection } from "../../plugin/src/lists-view.js";
import { editChecklist, newChecklist, setRemark, toggleDone } from "../../plugin/src/lists.js";
import { FakeEl, installGlobals, settingsOf } from "../support/fake-ui.js";

const t = messages.plugin.lists;
const from = "2020-08-01";
const list = newChecklist({ id: "lview0001", name: "Ausflug", className: "AX23", columns: [{ id: "c1", name: "Geld", amountCents: 1500 }] });

const settingNames = (el: FakeEl) => el.all().flatMap((e) => (settingsOf.get(e) ? [settingsOf.get(e)!.name] : []));
const settingDescriptions = (el: FakeEl) => el.all().flatMap((e) => (settingsOf.get(e) ? [settingsOf.get(e)!.description] : []));
const textOf = (el: FakeEl) => el.all().map((e) => e.textContent).join("|").replace(/\s/g, " ");

function fakeView(lists = [toggleDone(list, "AB123", "c1")], over: { showNames?: boolean; mode?: unknown; filter?: string | null } = {}) {
  const writes: { path: string; content: string | null }[][] = [];
  const view = {
    lists,
    listProblems: [] as string[],
    dismissed: { version: 1, dismissed: [] as string[] },
    makeupCourses: [] as unknown[],
    listFilter: "all",
    listsClass: over.filter === undefined ? null : over.filter,
    listFocus: null as string | null,
    status: null,
    mode: over.mode ?? { kind: "lists" },
    archivedClasses: new Set<string>(),
    names: new Map([["AB123", "Anna Beispiel"], ["CD456", "Ben Muster"]]),
    sortKeys: new Map([["AB123", "Beispiel Anna"], ["CD456", "Muster Ben"]]),
    notesClasses: [{ name: "AX23", members: [{ studentId: "AB123", from }, { studentId: "CD456", from }] }, { name: "BY25", members: [] }],
    store: { root: "Classbinder", courses: { courses: [] } },
    data: { course: { id: "AX23-D", className: "AX23", subject: "D", term: "2026/27-1" } },
    plugin: { settings: { showNames: over.showNames ?? true, closedTerms: [] as string[] } },
    app: {},
    render: vi.fn(),
    write: vi.fn(async (changes: { path: string; content: string | null }[]) => void writes.push(changes)),
  };
  return { view: view as never, writes, raw: view };
}

beforeEach(() => installGlobals());

describe("plugin: the tab Listen", () => {
  it("shows an empty card with the button on the group when there are no lists", () => {
    const root = new FakeEl("div");
    renderListsSection(fakeView([]).view, root as never);
    const texts = root.all().map((e) => e.textContent);
    expect(texts).toContain(t.group);
    expect(texts).toContain(t.add);
    expect(texts).toContain(t.none);
  });

  it("lists the lists of the class with how many are open and a bin in the row", () => {
    const root = new FakeEl("div");
    renderListsSection(fakeView().view, root as never);
    expect(settingNames(root)).toContain("Ausflug");
    expect(settingDescriptions(root)).toContain(t.openCount(1));
    expect(root.all().some((e) => e.attrs["aria-label"] === t.rowDelete("Ausflug"))).toBe(true);
  });

  it("filters by class and names the class in the row while all classes are shown", () => {
    const other = { ...list, id: "lview0002", name: "Buch", className: "BY25" };
    const { view } = fakeView([toggleDone(list, "AB123", "c1"), other], { filter: "BY25" });
    const only = new FakeEl("div");
    renderListsSection(view, only as never);
    expect(settingNames(only)).toEqual(expect.arrayContaining(["Buch"]));
    expect(settingNames(only)).not.toContain("Ausflug");
    const all = new FakeEl("div");
    renderListsSection(fakeView([toggleDone(list, "AB123", "c1"), other], { filter: "*" }).view, all as never);
    expect(settingNames(all)).toEqual(expect.arrayContaining(["Ausflug", "Buch"]));
    expect(settingDescriptions(all).some((d) => d.startsWith(t.rowClass("BY25")))).toBe(true);
  });

  it("keeps the make-up group away until something is open", () => {
    const root = new FakeEl("div");
    renderListsSection(fakeView().view, root as never);
    expect(root.all().map((e) => e.textContent)).not.toContain(messages.plugin.lists.makeup.group);
  });
});

describe("plugin: the page of a list", () => {
  const page = (lists = [toggleDone(list, "AB123", "c1")], over = {}) => fakeView(lists, { mode: { kind: "lists", listId: "lview0001" }, ...over });

  it("draws a box per person and column, and a tick saves at once", async () => {
    const { view, writes } = page();
    const root = new FakeEl("div");
    renderListsSection(view, root as never);
    const boxes = root.all().filter((e) => e.type === "checkbox");
    expect(boxes).toHaveLength(2);
    expect(boxes[0]!.checked).toBe(true);
    expect(boxes[1]!.attrs["aria-label"]).toBe(t.page.tickLabel("Geld", "Ben Muster"));
    boxes[1]!.checked = true;
    boxes[1]!.fire("change");
    await Promise.resolve();
    expect(writes).toHaveLength(1);
    expect(writes[0]![0]!.path).toBe("Classbinder/lists/lview0001.json");
    expect(JSON.parse(writes[0]![0]!.content!).done).toEqual({ AB123: ["c1"], CD456: ["c1"] });
  });

  it("marks a completely ticked row as done, with a text for screen readers", () => {
    const root = new FakeEl("div");
    renderListsSection(page().view, root as never);
    const rows = root.all().filter((e) => e.tag === "tr" && e.parent?.tag === "tbody");
    expect(rows[0]!.classes.has("is-done")).toBe(true);
    expect(rows[1]!.classes.has("is-done")).toBe(false);
    expect(textOf(rows[0]!)).toContain(t.page.rowDone);
  });

  it("has the totals as the last row under the columns, also while only the open ones are shown", () => {
    const { view, raw } = page();
    raw.listFilter = "open";
    const root = new FakeEl("div");
    renderListsSection(view, root as never);
    expect(root.all().filter((e) => e.type === "checkbox")).toHaveLength(1);
    const foot = root.all().find((e) => e.tag === "tfoot")!;
    expect(textOf(foot)).toContain(t.page.total);
    expect(textOf(foot)).toContain("1 von 2");
    expect(textOf(foot)).toMatch(/15 € von 30 €/);
  });

  it("takes a person off the list with the bin in the row; the ticks stay in the file", async () => {
    const { view, writes } = page();
    const root = new FakeEl("div");
    renderListsSection(view, root as never);
    const bin = root.all().find((e) => e.attrs["aria-label"] === t.page.removePerson("Ben Muster"))!;
    bin.fire("click");
    await Promise.resolve();
    const saved = JSON.parse(writes[0]![0]!.content!);
    expect(saved.excluded).toEqual(["CD456"]);
    expect(saved.done).toEqual({ AB123: ["c1"] });
  });

  it("has the remark column only when the list has remarks on", () => {
    const off = new FakeEl("div");
    renderListsSection(page().view, off as never);
    expect(textOf(off)).not.toContain(t.page.remarkHeader);
    const on = new FakeEl("div");
    renderListsSection(page([editChecklist(list, { name: "Ausflug", hasRemarks: true, columns: list.columns, excluded: [] })]).view, on as never);
    expect(textOf(on)).toContain(t.page.remarkHeader);
    const legacy = new FakeEl("div");
    renderListsSection(page([setRemark(list, "AB123", "x")]).view, legacy as never);
    expect(textOf(legacy)).toContain(t.page.remarkHeader);
  });

  it("has a back link and the icon buttons with a name for screen readers", () => {
    const root = new FakeEl("div");
    renderListsSection(page().view, root as never);
    const names = root.all().map((e) => e.attrs["aria-label"]);
    for (const label of [t.page.print, t.page.exportCsv, t.page.archive, t.page.delete]) expect(names).toContain(label);
    expect(root.all().find((e) => e.classes.has("classbinder-back"))!.all().map((e) => e.textContent)).toContain(t.back);
  });

  it("shows codes instead of names while names are hidden", () => {
    const root = new FakeEl("div");
    renderListsSection(page(undefined, { showNames: false }).view, root as never);
    expect(textOf(root)).toContain("AB123");
    expect(textOf(root)).not.toContain("Anna");
  });

  it("goes back to the overview when the list is gone", () => {
    const { view, raw } = fakeView([], { mode: { kind: "lists", listId: "nothere" } });
    renderListsSection(view, new FakeEl("div") as never);
    expect(raw.mode).toEqual({ kind: "lists" });
  });
});
