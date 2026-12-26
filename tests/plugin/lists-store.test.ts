import { describe, expect, it } from "vitest";
import { applyChanges } from "../../plugin/src/changes.js";
import { dailySnapshot, restoreChanges } from "../../plugin/src/backup.js";
import { listChange, loadLists } from "../../plugin/src/lists-store.js";
import { newChecklist, toggleDone } from "../../plugin/src/lists.js";
import { loadClasses, loadCourse, loadStore } from "../../plugin/src/store.js";
import { migrateStoreIfNeeded } from "../../plugin/src/migrate-store.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const vault = () => MemoryFiles.fromFolder("fixtures/store", ROOT);
const list = newChecklist({ id: "lcollect1", name: "Ausflug", className: "AX23", year: "2026-27", columns: [{ id: "c1", name: "Betrag", amountCents: 1500 }] });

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

  it("is not read as a list when it is the make-up file", async () => {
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
});
