import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { renderListPage, renderListsGroup } from "../../plugin/src/lists-view.js";
import { renderMakeupPage } from "../../plugin/src/makeup-view.js";
import { newChecklist, toggleDone } from "../../plugin/src/lists.js";
import { FakeEl, installGlobals, settingsOf } from "../support/fake-ui.js";

const settingDescriptions = (el: FakeEl) => el.all().flatMap((e) => (settingsOf.get(e) ? [settingsOf.get(e)!.description] : []));
const settingNames = (el: FakeEl) => el.all().flatMap((e) => (settingsOf.get(e) ? [settingsOf.get(e)!.name] : []));

const t = messages.plugin.lists;
const from = "2020-08-01";
const list = newChecklist({ id: "lview0001", name: "Ausflug", className: "AX23", year: "2026-27", columns: [{ id: "c1", name: "Geld", amountCents: 1500 }] });

function fakeView(lists = [toggleDone(list, "AB123", "c1")], showNames = true) {
  const writes: { path: string; content: string | null }[][] = [];
  const view = {
    lists,
    listProblems: [] as string[],
    dismissed: { version: 1, dismissed: [] as string[] },
    makeupCourses: [],
    makeupScope: "class",
    listFilter: "all",
    listFocus: null as string | null,
    status: null,
    mode: { kind: "notes" } as unknown,
    names: new Map([["AB123", "Anna Beispiel"], ["CD456", "Ben Muster"]]),
    sortKeys: new Map([["AB123", "Beispiel Anna"], ["CD456", "Muster Ben"]]),
    notesClasses: [{ name: "AX23", members: [{ studentId: "AB123", from }, { studentId: "CD456", from }] }],
    store: { root: "Classbinder", courses: { courses: [] } },
    data: { course: { id: "AX23-D", className: "AX23", subject: "D", term: "2026/27-1" } },
    plugin: { settings: { showNames, closedTerms: [] as string[] } },
    app: {},
    render: vi.fn(),
    write: vi.fn(async (changes: { path: string; content: string | null }[]) => void writes.push(changes)),
  };
  return { view: view as never, writes, raw: view };
}

beforeEach(() => installGlobals());

describe("plugin: the lists in the notes tab", () => {
  it("shows the lists of the class with how many are open, and says so when there are none", () => {
    const { view } = fakeView();
    const main = new FakeEl("div");
    renderListsGroup(view, main as never);
    const texts = main.all().map((e) => e.textContent);
    expect(texts).toContain(t.group);
    expect(settingDescriptions(main)).toContain(t.openCount(1));
    expect(main.all().filter((e) => e.classes.has("classbinder-row-link"))).toHaveLength(1);
    expect(settingNames(main)).toContain("Ausflug");
    const empty = new FakeEl("div");
    renderListsGroup(fakeView([]).view, empty as never);
    expect(empty.all().map((e) => e.textContent)).toContain(t.none);
  });

  it("draws the page with a box per person and column, and a tick saves at once", async () => {
    const { view, writes } = fakeView();
    const root = new FakeEl("div");
    renderListPage(view, root as never, "lview0001");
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
    expect(root.all().map((e) => e.textContent).some((x) => x.includes(`${t.page.footer(1, 2)}`))).toBe(true);
  });

  it("shows codes instead of names while names are hidden", () => {
    const root = new FakeEl("div");
    renderListPage(fakeView(undefined, false).view, root as never, "lview0001");
    const text = root.all().map((e) => e.textContent).join("|");
    expect(text).toContain("AB123");
    expect(text).not.toContain("Anna");
  });

  it("filters the open ones and shows the sum of money", () => {
    const { view, raw } = fakeView();
    raw.listFilter = "open";
    const root = new FakeEl("div");
    renderListPage(view, root as never, "lview0001");
    expect(root.all().filter((e) => e.type === "checkbox")).toHaveLength(1);
    expect(root.all().map((e) => e.textContent).join("|").replace(/\s/g, " ")).toMatch(/15 € von 30 €/);
  });

  it("goes back to the notes page when the list is gone", () => {
    const { view, raw } = fakeView();
    renderListPage(view, new FakeEl("div") as never, "nothere");
    expect(raw.mode).toEqual({ kind: "notes" });
  });

  it("shows the make-up page empty with its explanation", () => {
    const root = new FakeEl("div");
    renderMakeupPage(fakeView().view, root as never);
    const texts = root.all().map((e) => e.textContent);
    expect(texts).toContain(messages.plugin.lists.makeup.empty);
    expect(texts).toContain(messages.plugin.lists.makeup.title);
  });
});
