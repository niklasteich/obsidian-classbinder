import { describe, expect, it } from "vitest";
import { absentToday, ABSENCES_KEY, saveAbsent } from "../../plugin/src/absences.js";
import { dailySnapshot } from "../../plugin/src/backup.js";
import { applyChanges } from "../../plugin/src/changes.js";
import { addEntry, defaultGroupRules } from "../../plugin/src/group-rules.js";
import { groupRulesChange, groupSetChange, loadGroups } from "../../plugin/src/groups-store.js";
import { movePerson, newGroupSet } from "../../plugin/src/groups.js";
import { loadStore } from "../../plugin/src/store.js";
import { trackedFiles } from "../../plugin/src/tracked-files.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const vault = () => MemoryFiles.fromFolder("fixtures/store", ROOT);
const set = movePerson(newGroupSet({ id: "gstore1", className: "AX23", date: "2026-09-01", name: "Projekt", kind: "groups", size: 3, rest: "larger", jobs: ["A"], topics: [], startsWith: "experts", returns: true }, 6), "AB123", 0, new Set());

describe("groups in the data store", () => {
  it("writes a set into its own file and reads it back, with codes only", async () => {
    const files = vault();
    const before = new Map(files.files);
    await applyChanges(files, [groupSetChange(ROOT, set.id, set)]);
    expect((await loadGroups(files, ROOT)).sets).toEqual([set]);
    expect(files.files.get(`${ROOT}/groups/gstore1.json`)).not.toMatch(/Anna|Beispiel/);
    for (const [path, content] of before) expect(files.files.get(path)).toBe(content);
  });
  it("uses the standard rules until some are saved", async () => {
    const files = vault();
    expect((await loadGroups(files, ROOT)).rules.jobs).toHaveLength(5);
    const rules = addEntry(defaultGroupRules(["X"]), "AX23", "apart", ["AB123", "CD456"])!;
    await applyChanges(files, [groupRulesChange(ROOT, rules)]);
    const loaded = await loadGroups(files, ROOT);
    expect(loaded.rules).toEqual(rules);
    expect(loaded.sets).toEqual([]);
  });
  it("names files it cannot read, leaves them alone and reads the others", async () => {
    const files = vault();
    await applyChanges(files, [groupSetChange(ROOT, set.id, set)]);
    files.files.set(`${ROOT}/groups/gbroken1.json`, "{ no");
    files.files.set(`${ROOT}/groups/rules.json`, JSON.stringify({ version: 9 }));
    const loaded = await loadGroups(files, ROOT);
    expect(loaded.sets).toEqual([set]);
    expect(loaded.areRulesBroken).toBe(true);
    expect(loaded.problems).toHaveLength(2);
    expect(files.files.get(`${ROOT}/groups/gbroken1.json`)).toBe("{ no");
  });
  it("notices rules that another device has saved meanwhile, also the first ones", async () => {
    const disk = vault();
    const files = trackedFiles(disk);
    await loadGroups(files, ROOT);
    disk.files.set(`${ROOT}/groups/rules.json`, JSON.stringify(defaultGroupRules(["Other"])));
    const path = groupRulesChange(ROOT, defaultGroupRules(["Mine"])).path;
    expect(await files.changedOutside([path])).toEqual([path]);
  });
  it("is part of the backup and does not disturb the rest of the store", async () => {
    const files = vault();
    await applyChanges(files, [groupSetChange(ROOT, set.id, set)]);
    await dailySnapshot(files, ROOT, "2026-09-02");
    expect([...files.files.keys()].some((p) => p.includes("2026-09-02") && p.includes("groups/gstore1"))).toBe(true);
    await expect(loadStore(files, ROOT)).resolves.toBeTruthy();
  });
});

describe("who is absent today", () => {
  const device = () => {
    const kept = new Map<string, unknown>();
    return { kept, loadLocalStorage: (k: string) => kept.get(k) ?? null, saveLocalStorage: (k: string, v: unknown) => void (v === null ? kept.delete(k) : kept.set(k, v)) };
  };
  it("counts only on the day it was noted", () => {
    const d = device();
    saveAbsent(d, "2026-09-01", "gone1", new Set(["AB123"]));
    expect([...absentToday(d, "2026-09-01", "gone1")]).toEqual(["AB123"]);
    expect(absentToday(d, "2026-09-02", "gone1").size).toBe(0);
  });
  it("leaves nothing behind when nobody is absent, and survives damaged data", () => {
    const d = device();
    saveAbsent(d, "2026-09-01", "gone1", new Set(["AB123"]));
    saveAbsent(d, "2026-09-01", "gone1", new Set());
    expect(d.kept.size).toBe(0);
    d.kept.set(ABSENCES_KEY, "nonsense");
    expect(absentToday(d, "2026-09-01", "gone1").size).toBe(0);
  });
  it("holds for one set of groups, not for the others of the day", () => {
    const d = device();
    saveAbsent(d, "2026-09-01", "gone1", new Set(["AB123"]));
    saveAbsent(d, "2026-09-01", "gone2", new Set(["CD456"]));
    expect([...absentToday(d, "2026-09-01", "gone1")]).toEqual(["AB123"]);
    expect([...absentToday(d, "2026-09-01", "gone2")]).toEqual(["CD456"]);
    expect(absentToday(d, "2026-09-01", "gone3").size).toBe(0);
  });
  it("still counts for every set without its own list when it was noted for the whole day", () => {
    const d = device();
    d.kept.set(ABSENCES_KEY, { day: "2026-09-01", people: ["AB123"] });
    expect([...absentToday(d, "2026-09-01", "gone1")]).toEqual(["AB123"]);
    saveAbsent(d, "2026-09-01", "gone1", new Set());
    expect(absentToday(d, "2026-09-01", "gone1").size).toBe(0);
    expect(absentToday(d, "2026-09-01", "gone2").size).toBe(1);
    expect(absentToday(d, "2026-09-02", "gone2").size).toBe(0);
  });
});
