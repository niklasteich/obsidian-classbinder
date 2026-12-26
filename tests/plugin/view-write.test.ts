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
});
