import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { overdueCount, renderListsSection } from "../../plugin/src/lists-view.js";
import { editChecklist, newChecklist, setRemark, toggleDone } from "../../plugin/src/lists.js";
import { FakeEl, FakeModal, installGlobals, settingsOf } from "../support/fake-ui.js";

const t = messages.plugin.lists;
const dayFromToday = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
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
    write: vi.fn(async (changes: { path: string; content: string | null }[]) => (writes.push(changes), "saved")),
  };
  return { view: view as never, writes, raw: view };
}

const clickLabel = (modal: FakeModal, label: string) => modal.contentEl.all().find((e) => e.tag === "button" && e.textContent === label)!.listeners.get("click")![0]!({});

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

  describe("the icons in the row of the overview", () => {
    const rowOf = (root: FakeEl, name: string) => [...root.all()].find((e) => settingsOf.get(e)?.name === name)!;
    const iconsOf = (root: FakeEl, name: string) => settingsOf.get(rowOf(root, name))!.controlEl.children.map((c) => c.attrs["aria-label"]);

    it("has copy, export, archive and the bin before the arrow, as the grading keys do", () => {
      const root = new FakeEl("div");
      renderListsSection(fakeView().view, root as never);
      expect(iconsOf(root, "Ausflug").filter(Boolean)).toEqual([t.rowCopy("Ausflug"), t.rowExport("Ausflug"), messages.plugin.archive.rowArchive("Ausflug"), t.rowDelete("Ausflug")]);
      expect(settingsOf.get(rowOf(root, "Ausflug"))!.controlEl.children.at(-1)!.classes.has("classbinder-row-chevron")).toBe(true);
    });

    it("has them in the archive card too", () => {
      const root = new FakeEl("div");
      renderListsSection(fakeView([{ ...list, isArchived: true }]).view, root as never);
      expect(iconsOf(root, "Ausflug").filter(Boolean)).toEqual([t.rowCopy("Ausflug"), t.rowExport("Ausflug"), messages.plugin.archive.rowUnarchive("Ausflug"), t.rowDelete("Ausflug")]);
    });

    it("opens the form of a copy without opening the list", () => {
      const { view, raw } = fakeView();
      const root = new FakeEl("div");
      renderListsSection(view, root as never);
      FakeModal.opened.length = 0;
      const copy = root.all().find((e) => e.attrs["aria-label"] === t.rowCopy("Ausflug"))!;
      copy.fire("click", { target: copy });
      rowOf(root, "Ausflug").fire("click", { target: copy });
      expect(FakeModal.opened[0]!.titleText).toBe(t.form.copyTitle);
      expect(raw.mode).toEqual({ kind: "lists" });
    });

    it("opens the export dialog without opening the list", () => {
      const { view, raw } = fakeView();
      const root = new FakeEl("div");
      renderListsSection(view, root as never);
      FakeModal.opened.length = 0;
      const exportIcon = root.all().find((e) => e.attrs["aria-label"] === t.rowExport("Ausflug"))!;
      exportIcon.fire("click", { target: exportIcon });
      rowOf(root, "Ausflug").fire("click", { target: exportIcon });
      // Without the desktop's file dialog the export says so; that is the proof that the export ran.
      expect((Notice as unknown as { shown: string[] }).shown).toContain(t.page.csvDesktopOnly);
      expect(raw.mode).toEqual({ kind: "lists" });
    });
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

  it("archives a list in its row and brings it back there", async () => {
    const { archive } = messages.plugin;
    for (const [stored, label, isArchived] of [[list, archive.rowArchive("Ausflug"), true], [{ ...list, isArchived: true }, archive.rowUnarchive("Ausflug"), undefined]] as const) {
      const { view, writes } = fakeView([stored]);
      const root = new FakeEl("div");
      renderListsSection(view, root as never);
      root.all().find((e) => e.attrs["aria-label"] === label)!.fire("click");
      await vi.waitFor(() => expect(writes).toHaveLength(1));
      expect((JSON.parse(writes[0]![0]!.content!) as { isArchived?: boolean }).isArchived).toBe(isArchived);
    }
  });

  it("puts archived lists in their own card below the lists, only when there are some", () => {
    const none = new FakeEl("div");
    renderListsSection(fakeView().view, none as never);
    expect(none.all().map((e) => e.textContent)).not.toContain(t.archiveCard);
    const root = new FakeEl("div");
    renderListsSection(fakeView([toggleDone(list, "AB123", "c1"), { ...list, id: "lview0003", name: "Alt", isArchived: true }]).view, root as never);
    const texts = root.all().map((e) => e.textContent);
    expect(texts).toContain(t.archiveCard);
    expect(texts.indexOf(t.archiveCard)).toBeGreaterThan(texts.indexOf(t.group));
    expect(settingNames(root)).toContain("Alt");
  });

  it("shows when a list is due and marks an overdue one with a sign and words", () => {
    const later = { ...list, id: "lview0004", name: "Spaeter", due: dayFromToday(5) };
    const today = { ...list, id: "lview0005", name: "Heute", due: dayFromToday(0) };
    const late = { ...list, id: "lview0006", name: "Zu spaet", due: dayFromToday(-3) };
    const root = new FakeEl("div");
    renderListsSection(fakeView([later, today, late]).view, root as never);
    const descriptions = settingDescriptions(root).join("|");
    expect(descriptions).toContain(t.dueToday);
    expect(descriptions).toContain(t.dueIn(""));
    expect(textOf(root)).toContain(t.overdueSince(3));
    expect(settingNames(root).filter((n) => ["Spaeter", "Heute", "Zu spaet"].includes(n))).toEqual(["Zu spaet", "Heute", "Spaeter"]);
  });

  it("counts overdue lists of classes in use for the warning on the tab, never finished or archived ones", () => {
    const late = { ...list, id: "lview0007", name: "A", due: dayFromToday(-1) };
    const done = toggleDone(toggleDone({ ...late, id: "lview0008", name: "B" }, "AB123", "c1"), "CD456", "c1");
    const archived = { ...late, id: "lview0009", name: "C", isArchived: true };
    const { view } = fakeView([late, done, archived]);
    expect(overdueCount(view)).toBe(1);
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

  it("has a circle before every name that completes the row, or clears it when all is ticked", async () => {
    const { view, writes } = page();
    const root = new FakeEl("div");
    renderListsSection(view, root as never);
    const circles = root.all().filter((e) => e.classes.has("classbinder-list-circle"));
    expect(circles).toHaveLength(2);
    expect(circles.map((c) => c.attrs["aria-pressed"])).toEqual(["true", "false"]);
    circles[1]!.fire("click");
    circles[0]!.fire("click");
    // One after the other: the second waits until the first is saved.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(JSON.parse(writes[0]![0]!.content!).done).toEqual({ AB123: ["c1"], CD456: ["c1"] });
    expect(JSON.parse(writes[1]![0]!.content!).done).toEqual({});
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

  // Leaving the remark field for "Edit" or the bin saves the remark; the dialog is open before that is done.
  it.each<[string, (root: FakeEl) => void, object | null]>([
    ["editing keeps it", (root) => {
      root.all().find((e) => e.tag === "button" && textOf(e).includes(t.page.edit))!.fire("click");
      clickLabel(FakeModal.opened[0]!, t.form.save);
    }, { remarks: { AB123: "Montag" }, done: { AB123: ["c1"] } }],
    ["deleting is not undone by it", (root) => {
      root.all().find((e) => e.attrs["aria-label"] === t.page.delete)!.fire("click");
      clickLabel(FakeModal.opened[0]!, t.page.deleteConfirm);
    }, null],
  ])("a remark still being saved: %s", async (_name, act, expected) => {
    const { view, raw } = page([{ ...toggleDone(list, "AB123", "c1"), hasRemarks: true }]);
    let wait = 10;
    raw.write = vi.fn(async (changes) => {
      // The first write is the slow one.
      const ms = wait;
      wait = 1;
      await new Promise((resolve) => setTimeout(resolve, ms));
      raw.lists = changes[0]!.content === null ? [] : [JSON.parse(changes[0]!.content!)];
      return "saved";
    });
    const root = new FakeEl("div");
    renderListsSection(view, root as never);
    FakeModal.opened.length = 0;
    const remark = root.all().find((e) => e.attrs["aria-label"] === t.page.remarkLabel("Anna Beispiel"))!;
    remark.value = "Montag";
    remark.fire("change");
    act(root);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(raw.lists).toEqual(expected === null ? [] : [expect.objectContaining(expected)]);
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
    for (const label of [t.page.print, t.page.exportCsv, t.page.delete]) expect(names).toContain(label);
    expect(names).not.toContain(t.rowCopy("Ausflug"));
    expect(root.all().find((e) => e.classes.has("classbinder-back"))!.all().map((e) => e.textContent)).toContain(t.back);
  });

  describe("copying a list", () => {
    const copyButton = (root: FakeEl) => root.all().find((e) => e.attrs["aria-label"] === t.rowCopy("Ausflug"))!;
    it("has the icon on the page of an active and of an archived list", () => {
      for (const l of [toggleDone(list, "AB123", "c1"), { ...list, isArchived: true }]) {
        const root = new FakeEl("div");
        renderListsSection(fakeView([l]).view, root as never);
        expect(copyButton(root)).toBeDefined();
      }
    });

    it("opens the form filled from the list, and saves nothing before Create", () => {
      const { view, writes } = fakeView([toggleDone({ ...list, due: dayFromToday(3) }, "AB123", "c1")]);
      const root = new FakeEl("div");
      renderListsSection(view, root as never);
      FakeModal.opened.length = 0;
      copyButton(root).fire("click");
      const modal = FakeModal.opened[0]!;
      expect(modal.titleText).toBe(t.form.copyTitle);
      expect(modal.contentEl.all().some((e) => e.type === "text" && e.value === "Ausflug")).toBe(true);
      clickLabel(modal, messages.plugin.cancel);
      expect(writes).toEqual([]);
    });

    it("creates a new list without ticks and remarks, leaves the original alone and opens the copy", async () => {
      const original = setRemark(toggleDone({ ...list, due: dayFromToday(-2) }, "AB123", "c1"), "AB123", "Montag");
      const { view, writes, raw } = fakeView([original]);
      const root = new FakeEl("div");
      renderListsSection(view, root as never);
      FakeModal.opened.length = 0;
      copyButton(root).fire("click");
      clickLabel(FakeModal.opened[0]!, t.form.create);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(writes).toHaveLength(1);
      const change = writes[0]![0]!;
      const copy = JSON.parse(change.content!);
      expect(change.path).not.toBe("Classbinder/lists/lview0001.json");
      expect(copy).toMatchObject({ name: "Ausflug", className: "AX23", columns: [{ id: "c1", name: "Geld", amountCents: 1500 }], done: {}, remarks: {} });
      expect(copy).not.toHaveProperty("due");
      expect(copy).not.toHaveProperty("isArchived");
      expect(copy.id).not.toBe("lview0001");
      expect(raw.mode).toEqual({ kind: "lists", listId: copy.id });
      expect(raw.lists[0]).toBe(original);
    });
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
