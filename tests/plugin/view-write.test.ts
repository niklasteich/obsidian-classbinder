import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { trackedFiles } from "../../plugin/src/tracked-files.js";
import { undoLast, writeChanges } from "../../plugin/src/view-write.js";
import type { GradesView } from "../../plugin/src/view.js";
import { MemoryFiles } from "./memory-files.js";
import { renderListsSection } from "../../plugin/src/lists-view.js";
import { newChecklist } from "../../plugin/src/lists.js";
import { FakeEl } from "../support/fake-ui.js";
import { ENTRIES, openGradesView, settle } from "../support/grades-view.js";
import { setMark } from "../../plugin/src/view-lesson.js";

/** The parts of the grades view the writing needs, over a memory disk. */
function fakeView(disk: MemoryFiles, closed = false) {
  const files = trackedFiles(disk);
  const calls: string[] = [];
  const view = {
    store: { root: "Store" },
    plugin: { files },
    mode: { kind: "table" },
    undoSteps: [] as { path: string; content: string | null }[][],
    status: null as { message: string; canUndo: boolean } | null,
    isReadOnly: closed,
    reload: async () => void calls.push("reload"),
    reloadAfter: async () => void calls.push("reloadAfter"),
    render: () => void calls.push("render"),
  };
  return { view: view as unknown as GradesView & typeof view, calls, files };
}

describe("plugin: writing from the grades view", () => {
  it("does not write into a closed term, but does write a list", async () => {
    const disk = new MemoryFiles();
    const { view } = fakeView(disk, true);
    await writeChanges(view, [{ path: "Store/courses/a/entries.json", content: "1" }], "x");
    expect(disk.files.size).toBe(0);
    await writeChanges(view, [{ path: "Store/lists/l1.json", content: "2" }], "x");
    expect(disk.files.get("Store/lists/l1.json")).toBe("2");
  });

  it("does not overwrite a file another device changed since it was read, and reads everything again", async () => {
    const disk = new MemoryFiles();
    disk.files.set("Store/a.json", "old");
    const { view, calls, files } = fakeView(disk);
    await files.read("Store/a.json");
    disk.files.set("Store/a.json", "from another device");
    await writeChanges(view, [{ path: "Store/a.json", content: "mine" }], "x");
    expect(disk.files.get("Store/a.json")).toBe("from another device");
    expect(calls).toEqual(["reload"]);
    expect(view.undoSteps).toEqual([]);
  });

  it("says so when a write fails, leaves the files as they were and records no step to undo", async () => {
    const disk = new MemoryFiles();
    disk.files.set("Store/a.json", "1");
    const { view } = fakeView(disk);
    const write = disk.write.bind(disk);
    disk.write = async (path, content) => (path === "Store/b.json" ? Promise.reject(new Error("Datei gesperrt")) : write(path, content));
    await writeChanges(view, [{ path: "Store/a.json", content: "2" }, { path: "Store/b.json", content: "new" }], "x");
    expect([...disk.files]).toEqual([["Store/a.json", "1"]]);
    expect(view.undoSteps).toEqual([]);
    expect((Notice as unknown as { shown: string[] }).shown.at(-1)).toContain("Datei gesperrt");
  });

  it("keeps the step for another try when taking it back fails half way, and leaves the files as they were", async () => {
    const disk = new MemoryFiles();
    disk.files.set("Store/a.json", "1");
    const { view, files } = fakeView(disk);
    await files.read("Store/a.json");
    await writeChanges(view, [{ path: "Store/a.json", content: "2" }, { path: "Store/b.json", content: "new" }], "x");
    expect([...disk.files]).toEqual([["Store/a.json", "2"], ["Store/b.json", "new"]]);
    const write = disk.write.bind(disk);
    let failing = true;
    disk.write = async (path, content) => (failing && path === "Store/a.json" ? Promise.reject(new Error("voll")) : write(path, content));
    await undoLast(view);
    expect((Notice as unknown as { shown: string[] }).shown.at(-1)).toContain("voll");
    expect([...disk.files]).toEqual([["Store/a.json", "2"], ["Store/b.json", "new"]]);
    expect(view.undoSteps).toHaveLength(1);
    failing = false;
    await undoLast(view);
    expect([...disk.files]).toEqual([["Store/a.json", "1"]]);
  });

  describe("with the real view", () => {
    const shown = (Notice as unknown as { shown: string[] }).shown;
    const lesson = { courseId: "AX23-D", categoryId: "participation", date: "2027-01-11" };

    it("does not take a step back over what another device wrote, also after the view was read again", async () => {
      const t = await openGradesView();
      await setMark(t.view, t.row("GV390"), lesson, 1, false);
      t.elsewhere(ENTRIES, (c) => c.replace(/("id": "e019",[^}]*"value": )4/, "$11"));
      const theirs = t.disk.files.get(ENTRIES);
      await t.view.reload(false);
      shown.length = 0;
      await t.view.undo();
      expect(t.disk.files.get(ENTRIES)).toBe(theirs);
      expect(shown).toHaveLength(1);
      expect(t.view.undoSteps).toEqual([]);
    });

    it("does not take a step back in a term that was closed since", async () => {
      const t = await openGradesView();
      await setMark(t.view, t.row("GV390"), lesson, 1, false);
      const saved = t.disk.files.get(ENTRIES);
      await t.view.setTermClosed("2026/27-1", true);
      await t.view.undo();
      expect(t.disk.files.get(ENTRIES)).toBe(saved);
      await t.view.setTermClosed("2026/27-1", false);
      await t.view.undo();
      expect(t.entries().some((e) => e.lessonId === "lesson-2027-01-11")).toBe(false);
    });

    it("keeps every tick of a list when they are set faster than the disk writes", async () => {
      const t = await openGradesView();
      const list = newChecklist({ id: "lquick0001", name: "Ausflug", className: "AX23", columns: [{ id: "c1", name: "Geld" }, { id: "c2", name: "Zettel" }] });
      await t.view.write([{ path: "Store/lists/lquick0001.json", content: JSON.stringify(list) }], "x");
      t.view.mode = { kind: "lists", listId: "lquick0001" };
      const root = new FakeEl("div");
      renderListsSection(t.view, root as never);
      for (const key of ["GV390|c1", "GV390|c2", "TZ547|c1"]) {
        const box = root.all().find((e) => e.attrs["data-key"] === key)!;
        box.checked = true;
        box.fire("change");
      }
      await settle();
      expect(JSON.parse(t.disk.files.get("Store/lists/lquick0001.json")!).done).toEqual({ GV390: ["c1", "c2"], TZ547: ["c1"] });
    });

    it("says so when the file cannot even be read before saving", async () => {
      const t = await openGradesView();
      const before = t.disk.files.get(ENTRIES);
      shown.length = 0;
      t.disk.failRead.set(ENTRIES, "Datei nicht geladen");
      await setMark(t.view, t.row("GV390"), lesson, 1, false);
      expect(shown.join()).toContain("Datei nicht geladen");
      expect(t.disk.files.get(ENTRIES)).toBe(before);
    });

    it("keeps the step for another try when the file cannot be read while taking it back", async () => {
      const t = await openGradesView();
      const before = t.disk.files.get(ENTRIES);
      await setMark(t.view, t.row("GV390"), lesson, 1, false);
      t.disk.failRead.set(ENTRIES, "Datei nicht geladen");
      await t.view.undo();
      t.disk.failRead.clear();
      await t.view.undo();
      expect(t.disk.files.get(ENTRIES)).toBe(before);
    });
  });
});
