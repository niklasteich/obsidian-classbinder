import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { absentToday, saveAbsent } from "../../plugin/src/absences.js";
import { checklistSchema } from "../../plugin/src/lists.js";
import { groupRulesSchema } from "../../plugin/src/group-rules.js";
import { groupSetSchema } from "../../plugin/src/groups.js";
import { keyFileWithout } from "../../plugin/src/erase-person.js";
import { today } from "../../plugin/src/view-helpers.js";
import { KEY_FILE, NOTES, openAdminPage } from "../support/admin-page.js";
import { fill, lastModal, pressButton, settle } from "../support/grades-view.js";

const text = messages.plugin;
const t = messages.plugin.admin.erase;
const ID = "GV390";
const REGISTER = "Store/student-ids.json";
const shown = (Notice as unknown as { shown: string[] }).shown;

beforeEach(() => void (shown.length = 0));

const LIST = { version: 1, id: "lmoney1", name: "Klassenfahrt", className: "AX23", hasRemarks: true, columns: [{ id: "c1", name: "Geld" }], excluded: [ID, "FS795"], done: { [ID]: ["c1"], TZ547: ["c1"] }, remarks: { [ID]: "zahlt später", TZ547: "bar" } };
const GROUPS = {
  version: 1, id: "gteams1", name: "Projekt", className: "AX23", kind: "jigsaw", size: 2, rest: "larger", usesRules: true, jobs: ["Zeit"], topics: ["A", "B"], startsWith: "experts", date: "2026-12-01",
  groups: [{ name: "", members: [ID, "TZ547"] }, { name: "", members: ["FI942"] }], before: [[ID, "FI942"], ["TZ547"]], topicOf: { [ID]: 0, TZ547: 1 }, roles: { [ID]: ["Zeit"], TZ547: ["Zeit"] }, byHand: [ID, "FI942"],
};
const RULES = { version: 1, order: [], jobs: ["Zeit"], classes: { AX23: { apart: [[ID, "TZ547"], ["FI942", "TZ547"]], together: [[ID, "FI942", "TZ547"]], spread: [] } } };
const talks = (studentId: string) => ({ version: 1, studentId, schoolYear: "2026-27", talks: [{ id: "tfirst1", date: "2026-11-12", topics: ["Noten"], notes: "", goals: "" }] });

/** The store of the fixtures with the student in every place there is, in two classes and two school years. */
async function open() {
  const page = await openAdminPage();
  const { disk, vault } = page;
  const put = (path: string, data: unknown) => void disk.files.set(`Store/${path}`, JSON.stringify(data));
  const add = (path: string, ...rows: object[]) => page.elsewhere(`Store/${path}`, (c) => JSON.stringify([...(JSON.parse(c) as object[]), ...rows]));
  add("classes/BY25/members.json", { studentId: ID, from: "2025-08-01", to: "2026-07-31" });
  add("courses/AX23-D/manual-grades.json", { studentId: ID, courseId: "AX23-D", term: "2026/27-1", level: "overall", grade: 2, setOn: "2026-12-18" });
  add("courses/AX23-E/memberships.json", { studentId: ID, from: "2026-08-01" });
  page.elsewhere("Store/settings.json", (c) => {
    const settings = JSON.parse(c) as { students?: Record<string, object> };
    settings.students = { ...settings.students, "AX23-D": { ...settings.students?.["AX23-D"], [ID]: { categories: [{ id: "written", weight: 40 }] } } };
    return JSON.stringify(settings);
  });
  put("lists/lmoney1.json", LIST);
  put("groups/gteams1.json", GROUPS);
  put("groups/rules.json", RULES);
  put(`talks/${ID}-2026-27.json`, talks(ID));
  put(`talks/${ID}-2025-26.json`, { ...talks(ID), schoolYear: "2025-26" });
  put("talks/TZ547-2026-27.json", talks("TZ547"));
  put(`notes/${ID}.json`, []);
  vault.put(`${NOTES}/2026-27/AX23/Schüler/AX23 (${ID}).md`, "x");
  vault.put(`${NOTES}/2025-26/BY25/Students/BY25 (${ID}).md`, "x");
  vault.put(`${NOTES}/2026-27/AX23/Schüler/AX23 (TZ547).md`, "stays");
  vault.put(`${NOTES}/2026-27/AX23/Fächer/AX23 (D).md`, `stays, names ${ID}`);
  page.view.plugin.settings.importedNotes = [`${ID}/AX23-D`, "TZ547/AX23-D"];
  saveAbsent(page.view.app, today(), "gteams1", new Set([ID, "TZ547"]));
  await page.view.reload(false);
  page.view.undoSteps = [{ message: "", files: [] } as never];
  const first = () => page.press(t.personOf(page.view.names.get(ID) ?? ID));
  const second = async (code: string) => {
    fill(t.typeCode(ID), code);
    pressButton(t.confirm);
    await settle();
  };
  /** The files that name the code, but for the register and the backups. */
  const named = () => [...disk.files].filter(([path, content]) => path !== REGISTER && !path.includes("/.backups/") && (path.includes(ID) || content.includes(ID))).map(([path]) => path);
  return { ...page, first, second, named };
}

const hasStep = (label: string) => lastModal().contentEl.all().some((e) => e.tag === "button" && e.textContent === label);
const parsed = (files: Map<string, string>, path: string) => JSON.parse(files.get(`Store/${path}`)!) as Record<string, never>;

/** Every record of a file that is about someone else, however deep. */
function others(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((x) => x !== ID && (x as { studentId?: string } | null)?.studentId !== ID).map(others);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== ID).map(([key, inner]) => [key, others(inner)]));
}

describe("plugin: deleting a student for good", () => {
  it("leaves no trace in any file, and everything about the others as it was", async () => {
    const o = await open();
    const before = new Map(o.disk.files);
    expect(o.named().length).toBeGreaterThan(12);
    await o.first();
    pressButton(t.next);
    await o.second(ID);
    expect(o.named()).toEqual([]);
    expect(shown).toEqual([]);
    const gone = [`talks/${ID}-2026-27.json`, `talks/${ID}-2025-26.json`, `notes/${ID}.json`].map((p) => `Store/${p}`);
    expect([...before.keys()].filter((p) => !o.disk.files.has(p)).sort()).toEqual(gone.sort());
    for (const [path, content] of o.disk.files) {
      const old = before.get(path)!;
      if (!old.includes(ID) || path === REGISTER || path.includes("/.backups/")) expect(content, path).toBe(old);
      else if (path === KEY_FILE) expect(content).toBe(old.replace(/^GV390.*\n/m, ""));
      else if (!path.endsWith("rules.json") && !path.endsWith("settings.json")) expect(JSON.parse(content), path).toEqual(others(JSON.parse(old)));
    }
    expect(parsed(o.disk.files, "groups/rules.json").classes).toEqual({ AX23: { apart: [["FI942", "TZ547"]], together: [["FI942", "TZ547"]], spread: [] } });
    expect(o.vault.paths()).toEqual([`${NOTES}/2026-27/AX23/Fächer/AX23 (D).md`, `${NOTES}/2026-27/AX23/Schüler/AX23 (TZ547).md`]);
    expect(o.view.plugin.settings.importedNotes).toEqual(["TZ547/AX23-D"]);
    expect([...absentToday(o.view.app, today(), "gteams1")]).toEqual(["TZ547"]);
    expect(o.view.undoSteps).toEqual([]);
    expect(o.view.error).toBeNull();
    expect(lastModal().isOpen).toBe(false);
  });

  it("the lists and groups of the others are still valid", async () => {
    const o = await open();
    const isValid = () => [checklistSchema.safeParse(parsed(o.disk.files, "lists/lmoney1.json")).success, groupSetSchema.safeParse(parsed(o.disk.files, "groups/gteams1.json")).success, groupRulesSchema.shape.classes.safeParse(parsed(o.disk.files, "groups/rules.json").classes).success];
    const before = isValid();
    await o.first();
    pressButton(t.next);
    await o.second(ID);
    expect(before).toEqual([true, true, true]);
    expect(isValid()).toEqual([true, true, true]);
  });

  it("keeps the code in the register without a name, so nobody else gets it", async () => {
    const o = await open();
    await o.first();
    pressButton(t.next);
    await o.second(ID);
    expect(o.disk.files.get(REGISTER)).toContain(ID);
  });

  it("first says what goes and what stays; nothing is deleted by that", async () => {
    const o = await open();
    const before = new Map(o.disk.files);
    await o.first();
    const lines = lastModal().contentEl.all().map((e) => e.textContent);
    for (const line of [t.instead, t.talks(2), t.notes(2), t.lists(1), t.groups(1), t.rules(2), t.membership(["AX23", "BY25"]), t.backups, t.exports, t.trash, t.typed, t.code]) expect(lines).toContain(line);
    expect(hasStep(t.confirm)).toBe(false);
    pressButton(text.cancel);
    expect(o.disk.files).toEqual(before);
  });

  it("does nothing while the typed code is another one, and takes small letters", async () => {
    const o = await open();
    const before = new Map(o.disk.files);
    await o.first();
    pressButton(t.next);
    for (const wrong of ["", "GV39", "TZ547", "GV3900"]) await o.second(wrong);
    expect(o.disk.files).toEqual(before);
    expect(o.vault.trashed).toEqual([]);
    await o.second(" gv390 ");
    expect(o.named()).toEqual([]);
  });

  it("an interruption in the middle is said, leaves the student in the table, and the second press removes the rest", async () => {
    const o = await open();
    await o.first();
    pressButton(t.next);
    o.disk.failWrite.set("Store/classes/BY25/members.json", "disk gone");
    await o.second(ID);
    expect(lastModal().isOpen).toBe(true);
    expect(lastModal().contentEl.all().some((e) => e.textContent === t.partly("disk gone"))).toBe(true);
    expect(o.named().sort()).toEqual([KEY_FILE, "Store/classes/AX23/members.json", "Store/classes/BY25/members.json", "Store/courses/AX23-E/memberships.json"].sort());
    o.disk.failWrite.clear();
    await o.second(ID);
    expect(o.named()).toEqual([]);
    expect(lastModal().isOpen).toBe(false);
  });

  it("a failure at the very start deletes nothing", async () => {
    const o = await open();
    const before = new Map(o.disk.files);
    await o.first();
    pressButton(t.next);
    o.disk.failWrite.set("Store/lists/lmoney1.json", "disk gone");
    await o.second(ID);
    expect(o.disk.files).toEqual(before);
    expect(o.vault.trashed).toEqual([]);
  });

  it.each([
    ["a file with the code cannot be read", (o: Awaited<ReturnType<typeof open>>) => void o.disk.files.set("Store/lists/lbroken.json", `{"done":{"${ID}":`), t.unreadable(["lists/lbroken.json"])],
    ["a file of talks named after the student is damaged", (o: Awaited<ReturnType<typeof open>>) => void o.disk.files.set(`Store/talks/${ID}-2024-25.json`, `{"talks":[{"notes":"Fühlt sich`), t.unreadable([`talks/${ID}-2024-25.json`])],
    ["the key file is out of reach", (o: Awaited<ReturnType<typeof open>>) => void o.disk.files.delete(KEY_FILE), messages.plugin.admin.keyFileGone(KEY_FILE)],
  ])("is refused with the reason when %s", async (_name, change, reason) => {
    const o = await open();
    change(o);
    const before = new Map(o.disk.files);
    await o.first();
    expect(shown).toContain(reason);
    expect(o.disk.files).toEqual(before);
  });

  it("leaves the talks of somebody else alone, even when a topic is worded like the code", async () => {
    const o = await open();
    const path = "Store/talks/TZ547-2026-27.json";
    const content = JSON.stringify({ ...talks("TZ547"), talks: [{ ...talks("TZ547").talks[0]!, topics: [ID] }] });
    o.disk.files.set(path, content);
    await o.first();
    pressButton(t.next);
    await o.second(ID);
    expect(o.disk.files.get(path)).toBe(content);
  });

  it("makes no backup of its own", async () => {
    const o = await open();
    const backups = () => [...o.disk.files].filter(([p]) => p.includes(".backups"));
    const before = backups();
    await o.first();
    pressButton(t.next);
    await o.second(ID);
    expect(backups().filter(([, content]) => content.includes(ID))).toEqual(before.filter(([, content]) => content.includes(ID)));
  });
});

describe("keyFileWithout", () => {
  it("takes out one line and leaves the others letter for letter, with Windows line ends too", () => {
    expect(keyFileWithout("studentId;lastName\r\nGV390;A\r\n GV391;B\r\n", ID)).toBe("studentId;lastName\r\n GV391;B\r\n");
    expect(keyFileWithout("studentId;lastName\nGV391;B\nGV390;A", ID)).toBe("studentId;lastName\nGV391;B\n");
  });
});
