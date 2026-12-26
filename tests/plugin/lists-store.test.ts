import { describe, expect, it } from "vitest";
import { applyChanges } from "../../plugin/src/changes.js";
import { dailySnapshot, restoreChanges } from "../../plugin/src/backup.js";
import { listChange, loadLists } from "../../plugin/src/lists-store.js";
import { newChecklist, toggleDone } from "../../plugin/src/lists.js";
import { loadClasses, loadCourse, loadStore } from "../../plugin/src/store.js";
import { migrateStoreIfNeeded } from "../../plugin/src/migrate-store.js";
import { trackedFiles } from "../../plugin/src/tracked-files.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const vault = () => MemoryFiles.fromFolder("fixtures/store", ROOT);
const list = newChecklist({ id: "lcollect1", name: "Ausflug", className: "AX23", columns: [{ id: "c1", name: "Betrag", amountCents: 1500 }] });

describe("plugin: lists in the data store", () => {
  it("writes a list into its own file and reads it back", async () => {
    const files = vault();
    await applyChanges(files, [listChange(ROOT, list.id, toggleDone(list, "AB123", "c1"))]);
    expect([...files.files.keys()].filter((p) => p.includes("/lists/"))).toEqual([`${ROOT}/lists/lcollect1.json`]);
    expect((await loadLists(files, ROOT)).lists).toEqual([toggleDone(list, "AB123", "c1")]);
  });

  it("holds no name in the file", async () => {
    const files = vault();
    await applyChanges(files, [listChange(ROOT, list.id, toggleDone(list, "AB123", "c1"))]);
    expect(files.files.get(`${ROOT}/lists/lcollect1.json`)).toMatch(/AB123/);
    expect(files.files.get(`${ROOT}/lists/lcollect1.json`)).not.toMatch(/Anna|Beispiel/);
  });

  it("leaves a file it cannot read where it is, names it, and reads the others", async () => {
    const files = vault();
    await applyChanges(files, [listChange(ROOT, list.id, list)]);
    files.files.set(`${ROOT}/lists/lbroken1.json`, "{ not json");
    files.files.set(`${ROOT}/lists/lwrong01.json`, JSON.stringify({ ...list, columns: [] }));
    const { lists, problems } = await loadLists(files, ROOT);
    expect(lists.map((l) => l.id)).toEqual(["lcollect1"]);
    expect(problems.map((p) => p.match(/l(broken1|wrong01)\.json/)?.[0])).toEqual(["lbroken1.json", "lwrong01.json"]);
    expect(files.files.get(`${ROOT}/lists/lbroken1.json`)).toBe("{ not json");
  });

  it("passes over the file makeup.json of a development build without a message", async () => {
    const files = vault();
    files.files.set(`${ROOT}/lists/makeup.json`, "{}");
    expect(await loadLists(files, ROOT)).toEqual({ lists: [], problems: [] });
  });

  it("does not disturb a reader of version 1.5: the folder lists/ is unknown to the store, the classes and the courses", async () => {
    const files = vault();
    const before = await loadStore(files, ROOT);
    await applyChanges(files, [listChange(ROOT, list.id, list)]);
    files.files.set(`${ROOT}/lists/makeup.json`, "{}");
    const after = await loadStore(files, ROOT);
    expect(after.courses).toEqual(before.courses);
    expect(after.idProblems).toEqual(before.idProblems);
    expect((await loadCourse(files, after, "BY25-M")).result.students).toHaveLength(20);
    expect((await loadClasses(files, ROOT, after.courses)).map((c) => c.name)).not.toContain("lists");
    expect((await migrateStoreIfNeeded(files, ROOT)).migrated).toBe(false);
  });

  it("is part of the daily snapshot and of its restoring", async () => {
    const files = vault();
    await applyChanges(files, [listChange(ROOT, list.id, toggleDone(list, "AB123", "c1"))]);
    await dailySnapshot(files, ROOT, "2026-12-20");
    expect(files.files.has(`${ROOT}/.backups/2026-12-20/lists/lcollect1.json`)).toBe(true);
    await applyChanges(files, [listChange(ROOT, list.id, list)]);
    await applyChanges(files, await restoreChanges(files, ROOT, "2026-12-20"));
    expect((await loadLists(files, ROOT)).lists[0]!.done).toEqual({ AB123: ["c1"] });
  });

  it("notices that another device changed or removed a list since it was read, so the older state is not saved over it", async () => {
    const files = vault();
    await applyChanges(files, [listChange(ROOT, list.id, list)]);
    const mine = trackedFiles(files);
    await loadLists(mine, ROOT);
    const path = `${ROOT}/lists/${list.id}.json`;
    await files.write(path, JSON.stringify(toggleDone(list, "CD456", "c1")));
    expect(await mine.changedOutside([path])).toEqual([path]);
    files.files.delete(path);
    expect(await mine.changedOutside([path])).toEqual([path]);
  });

  it("keeps the lists of two devices apart: each writes its own file, and both are read", async () => {
    const files = vault();
    const other = newChecklist({ id: "lother0001", name: "Buch", className: "AX23", columns: [{ id: "c1", name: "A" }] });
    await applyChanges(files, [listChange(ROOT, list.id, list)]);
    await applyChanges(files, [listChange(ROOT, other.id, other)]);
    expect((await loadLists(files, ROOT)).lists.map((l) => l.id)).toEqual([list.id, other.id].sort());
  });

  it("reads a file of a development build that still has a school year; a tick leaves the year alone, only editing the list drops it", async () => {
    const files = vault();
    files.files.set(`${ROOT}/lists/${list.id}.json`, JSON.stringify({ ...list, year: "2026-27" }));
    const loaded = (await loadLists(files, ROOT)).lists;
    expect(loaded).toHaveLength(1);
    await applyChanges(files, [listChange(ROOT, list.id, loaded[0]!)]);
    expect(files.files.get(`${ROOT}/lists/${list.id}.json`)).toContain('"year"');
  });

  it("removes the file of a deleted list, and the undo step writes it back", async () => {
    const files = vault();
    const path = `${ROOT}/lists/${list.id}.json`;
    const undo = await applyChanges(files, [listChange(ROOT, list.id, list)]);
    expect(files.files.has(path)).toBe(true);
    const removal = await applyChanges(files, [listChange(ROOT, list.id, null)]);
    expect(files.files.has(path)).toBe(false);
    expect(removal).toEqual([{ path, content: expect.stringContaining(list.id) }]);
    expect(undo).toEqual([{ path, content: null }]);
  });
});
