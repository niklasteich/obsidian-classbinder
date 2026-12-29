import { describe, expect, it } from "vitest";
import { dailySnapshot, restoreChanges, storeFilesOf } from "../../plugin/src/backup.js";
import { applyChanges } from "../../plugin/src/changes.js";
import { loadGroups } from "../../plugin/src/groups-store.js";
import { loadLists } from "../../plugin/src/lists-store.js";
import { loadStore } from "../../plugin/src/store.js";
import { storeState } from "../../plugin/src/store-setup.js";
import { draftOf, isUnsaved, newDraft, talkToSave, withTalk } from "../../plugin/src/talk-draft.js";
import { loadTalks, talkChanges } from "../../plugin/src/talks-store.js";
import { byLongestPause, byNewest, hasContent, newTalkId, talkBefore, talkFileSchema, toggleTopic, type Talk } from "../../plugin/src/talks.js";
import { textListChange, TOPICS_FILE } from "../../plugin/src/text-list-store.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const vault = () => MemoryFiles.fromFolder("fixtures/store", ROOT);
const talk = (id: string, date: string, over: Partial<Talk> = {}): Talk => ({ id, date, topics: ["Noten"], notes: "Mitgeschrieben", goals: "Jede Woche üben", ...over });
const grades: Talk["grades"] = { on: "2026-11-12", subjects: [{ subject: "D", final: 2, exact: "2.3" }, { subject: "IT", final: null, exact: "81.4", isPercent: true }] };
const [autumn, winter, summer] = [talk("tautumn", "2026-11-12", { grades }), talk("twinter", "2027-02-10"), talk("tsummer", "2027-08-20")];

describe("a talk", () => {
  const file = (talks: unknown[]) => ({ version: 1, studentId: "AB123", schoolYear: "2026-27", talks });
  it("is read with and without grades", () => {
    expect(talkFileSchema.safeParse(file([autumn, winter])).success).toBe(true);
  });
  it.each<[string, unknown]>([
    ["a name instead of a code", { ...file([autumn]), studentId: "Erika" }],
    ["an unknown field", file([{ ...autumn, mood: "good" }])],
    ["the same id twice", file([autumn, autumn])],
    ["no talk at all", file([])],
    ["a date that does not exist", file([{ ...autumn, date: "2026-02-30" }])],
    ["grades without a subject", file([{ ...autumn, grades: { on: "2026-11-12", subjects: [] } }])],
  ])("is refused with %s", (_name, content) => expect(talkFileSchema.safeParse(content).success).toBe(false));

  it("stands before older ones; of two on one day the later entry comes first", () => {
    const second = talk("tsecond", "2026-11-12");
    const order = ["twinter", "tsecond", "tautumn"];
    expect(byNewest([autumn, second, winter]).map((t) => t.id)).toEqual(order);
    // However they come in: a list that is in order already must not be turned round.
    expect(byNewest(byNewest([autumn, second, winter])).map((t) => t.id)).toEqual(order);
    expect(byNewest([second, winter, autumn]).map((t) => t.id)).toEqual(order);
  });
  it("of the same day was entered earlier or later, as its id says", () => {
    const [first, second] = [newTalkId(1_798_000_000_000, 0.999), newTalkId(1_798_000_000_001, 0)].map((id) => talk(id, "2026-11-12"));
    expect(byNewest([second!, first!])).toEqual([second, first]);
    for (const talks of [[first!, second!], [second!, first!]]) {
      expect(talkBefore(talks, { id: newTalkId(1_798_000_000_002, 0), date: "2026-11-12" })).toBe(second);
      expect(talkBefore(talks, second!)).toBe(first);
      expect(talkBefore(talks, first!)).toBeUndefined();
    }
  });
  it("looks back to the talk before it, not to a later one and not to itself", () => {
    expect(talkBefore([autumn, winter], { id: "tnew", date: "2027-01-01" })?.id).toBe("tautumn");
    expect(talkBefore([autumn, winter], autumn)).toBeUndefined();
  });
  it("puts whoever had the longest pause first, and those without a talk before them", () => {
    expect(byLongestPause(["A", "B", "C", "D"], new Map([["A", "2026-11-12"], ["C", "2026-09-01"]]))).toEqual(["B", "D", "C", "A"]);
  });
  it("gets an id that the schema takes", () => {
    expect(talkFileSchema.safeParse(file([talk(newTalkId(1_798_000_000_000, 0.999), "2026-11-12")])).success).toBe(true);
    expect(toggleTopic(toggleTopic([], "Noten"), "Noten")).toEqual([]);
  });
});

describe("the draft of a talk", () => {
  it("is nothing to save while only the date or the tick is set", () => {
    const draft = newDraft("tnew1", "2026-11-12");
    expect(isUnsaved(draft, undefined)).toBe(false);
    expect(hasContent({ ...draft.talk, notes: "  " })).toBe(false);
    expect(isUnsaved({ ...draft, talk: { ...draft.talk, goals: "x" } }, undefined)).toBe(true);
  });
  it("notes the grades of the day once and never again", () => {
    const today = { on: "2027-02-10", subjects: [{ subject: "D", final: 1, exact: "1.4" }] };
    expect(talkToSave(draftOf(autumn), today).grades).toEqual(grades);
    expect(talkToSave({ ...newDraft("tnew1", "2027-02-10") }, today).grades).toEqual(today);
    expect(talkToSave({ ...draftOf(autumn), keepsGrades: false }, today)).not.toHaveProperty("grades");
    expect(talkToSave(newDraft("tnew1", "2027-02-10"), null)).not.toHaveProperty("grades");
  });
  it("differs from the saved talk by its words, topics, date or tick, not by spaces at the end", () => {
    const draft = draftOf(autumn);
    expect(isUnsaved(draft, autumn)).toBe(false);
    expect(isUnsaved({ ...draft, talk: { ...autumn, notes: `${autumn.notes} \n` } }, autumn)).toBe(false);
    for (const change of [{ notes: "x" }, { goals: "x" }, { topics: [] }, { date: "2026-11-13" }]) expect(isUnsaved({ ...draft, talk: { ...autumn, ...change } }, autumn)).toBe(true);
    expect(isUnsaved({ ...draft, keepsGrades: false }, autumn)).toBe(true);
  });
});

describe("talks in the data store", () => {
  const save = async (files: MemoryFiles, before: Talk[], next: Talk[]) => applyChanges(files, talkChanges(ROOT, "AB123", before, next));
  const names = (files: MemoryFiles) => [...files.files.keys()].filter((p) => p.includes("/talks/") && !p.includes(".backups")).sort();

  it("have one file per person and school year, with the code only, and touch nothing else", async () => {
    const files = vault();
    const before = new Map(files.files);
    await save(files, [], [autumn, winter, summer]);
    expect(names(files)).toEqual([`${ROOT}/talks/AB123-2026-27.json`, `${ROOT}/talks/AB123-2027-28.json`]);
    expect((await loadTalks(files, ROOT)).byPerson.get("AB123")!.map((t) => t.id)).toEqual(["tsummer", "twinter", "tautumn"]);
    expect((await loadTalks(files, ROOT)).byPerson.get("AB123")!.at(-1)).toEqual(autumn);
    for (const [path, content] of before) expect(files.files.get(path)).toBe(content);
  });
  it("change only the file of their year; another date can move them, and an empty year loses its file", async () => {
    const files = vault();
    await save(files, [], [autumn, summer]);
    expect(talkChanges(ROOT, "AB123", [autumn, summer], withTalk([autumn, summer], { ...summer, notes: "neu" })).map((c) => c.path)).toEqual([`${ROOT}/talks/AB123-2027-28.json`]);
    expect(talkChanges(ROOT, "AB123", [autumn], [autumn])).toEqual([]);
    await save(files, [autumn, summer], [autumn, { ...summer, date: "2027-07-01" }]);
    expect(names(files)).toEqual([`${ROOT}/talks/AB123-2026-27.json`]);
    await save(files, [autumn, { ...summer, date: "2027-07-01" }], []);
    expect(names(files)).toEqual([]);
  });
  it("of one day keep their order however often they are saved, also from a file in which it was turned round", async () => {
    const files = vault();
    const day = ["ta001", "ta002", "ta003"].map((id) => talk(id, "2026-11-12"));
    const loaded = async () => (await loadTalks(files, ROOT)).byPerson.get("AB123")!;
    const path = `${ROOT}/talks/AB123-2026-27.json`;
    await save(files, [], day);
    files.files.set(path, JSON.stringify({ ...JSON.parse(files.files.get(path)!), talks: [...day].reverse() }));
    for (const notes of ["a", "b", "c"]) {
      const before = await loaded();
      expect(before.map((t) => t.id)).toEqual(["ta003", "ta002", "ta001"]);
      await save(files, before, withTalk(before, { ...before.at(-1)!, notes }));
    }
    const before = await loaded();
    await save(files, before, withTalk(before, { ...before[0]!, date: "2026-11-11" }));
    expect((await loaded()).map((t) => t.id)).toEqual(["ta002", "ta001", "ta003"]);
  });
  it("name a file that cannot be read or that belongs to somebody else, and leave it alone", async () => {
    const files = vault();
    await save(files, [], [autumn]);
    const good = files.files.get(`${ROOT}/talks/AB123-2026-27.json`)!;
    files.files.set(`${ROOT}/talks/CD456-2026-27.json`, "{ no");
    files.files.set(`${ROOT}/talks/EF789-2026-27.json`, good);
    const loaded = await loadTalks(files, ROOT);
    expect([...loaded.byPerson.keys()]).toEqual(["AB123"]);
    expect([...loaded.broken]).toEqual([`${ROOT}/talks/CD456-2026-27.json`, `${ROOT}/talks/EF789-2026-27.json`]);
    expect(loaded.problems).toHaveLength(2);
    expect(files.files.get(`${ROOT}/talks/CD456-2026-27.json`)).toBe("{ no");
  });
  it("are part of the backup and come back with it", async () => {
    const files = vault();
    await save(files, [], [autumn]);
    await applyChanges(files, [textListChange(ROOT, TOPICS_FILE, ["Praktikum"])]);
    await dailySnapshot(files, ROOT, "2026-11-13");
    await save(files, [autumn], [winter]);
    await applyChanges(files, await restoreChanges(files, ROOT, "2026-11-13"));
    expect((await loadTalks(files, ROOT)).byPerson.get("AB123")).toEqual([autumn]);
    expect(files.files.get(`${ROOT}/${TOPICS_FILE}`)).toContain("Praktikum");
  });
  it("do not disturb what version 1.7 reads", async () => {
    const files = vault();
    const [store, groups, lists] = [await loadStore(files, ROOT), await loadGroups(files, ROOT), await loadLists(files, ROOT)];
    await save(files, [], [autumn]);
    await applyChanges(files, [textListChange(ROOT, TOPICS_FILE, ["X"])]);
    expect(await storeState(files, ROOT)).toBe("store");
    expect(await loadStore(files, ROOT)).toEqual(store);
    expect(await loadGroups(files, ROOT)).toEqual(groups);
    expect(await loadLists(files, ROOT)).toEqual(lists);
    expect(await storeFilesOf(files, ROOT)).toContain(`${ROOT}/talks/AB123-2026-27.json`);
  });
});
