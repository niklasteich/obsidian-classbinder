import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { undoLast } from "../../plugin/src/view-write.js";
import { KEY_FILE, openAdminPage } from "../support/admin-page.js";
import { FakeModal, rowsOf } from "../support/fake-ui.js";
import { fill, lastModal, pressButton, settle } from "../support/grades-view.js";

const admin = messages.plugin.admin;
const MEMBERS = "Store/classes/AX23/members.json";
const shown = (Notice as unknown as { shown: string[] }).shown;
type Member = { studentId: string; from: string; to?: string };

beforeEach(() => void (shown.length = 0));

/** AX23, whose student GV390 left for BY25 on 25 December, with work graded on the 26th. */
async function open() {
  const t = await openAdminPage();
  t.elsewhere("Store/courses/AX23-D/entries.json", (content) => {
    const file = JSON.parse(content) as { entries: object[] };
    file.entries.push({ id: "e999", studentId: "GV390", courseId: "AX23-D", categoryId: "written", kind: "Klassenarbeit", date: "2026-12-26", scale: "grade", value: 2 });
    return JSON.stringify(file);
  });
  t.elsewhere(MEMBERS, (content) => JSON.stringify((JSON.parse(content) as Member[]).map((m) => (m.studentId === "GV390" ? { ...m, to: "2026-12-25" } : m))));
  t.elsewhere("Store/classes/BY25/members.json", (content) => JSON.stringify([...(JSON.parse(content) as Member[]), { studentId: "GV390", from: "2026-12-26" }]));
  await t.view.reload(false);
  const member = () => (JSON.parse(t.disk.files.get(MEMBERS)!) as Member[]).find((m) => m.studentId === "GV390")!;
  const edit = () => t.press(admin.editPersonOf(t.view.names.get("GV390") ?? "GV390"));
  const save = async (values: Record<string, string>) => {
    await edit();
    for (const [label, value] of Object.entries(values)) fill(label, value);
    pressButton(messages.plugin.saveChanges);
    await settle();
  };
  const hints = () => t.row("GV390").hints.map((h) => h.code);
  return { t, member, edit, save, hints };
}

const isLocked = (label: string) => rowsOf(lastModal()).find((r) => r.label === label)!.setting.controlEl.all().find((e) => e.tag === "input")!.disabled;

describe("plugin: one form for everything about a student", () => {
  it("has the name, the e-mail and both days, and saves them in one step that can be undone", async () => {
    const o = await open();
    const before = new Map(o.t.disk.files);
    await o.save({ [admin.nicknameLabel]: "Adi", [admin.leaveDate]: "2026-12-26" });
    expect(o.t.disk.files.get(KEY_FILE)).toContain("Adi");
    expect(o.member().to).toBe("2026-12-26");
    expect(o.t.view.undoSteps).toHaveLength(1);
    await undoLast(o.t.view);
    expect(o.t.disk.files.get(MEMBERS)).toBe(before.get(MEMBERS));
    expect(o.t.disk.files.get(KEY_FILE)).toBe(before.get(KEY_FILE));
  });

  it("a later last day ends the hint about work outside the time in the class; no grade and no name is touched", async () => {
    const o = await open();
    expect(o.hints()).toContain("W06");
    const [entries, names] = [o.t.entries(), o.t.disk.files.get(KEY_FILE)];
    await o.save({ [admin.leaveDate]: "2026-12-26" });
    expect(o.hints()).not.toContain("W06");
    expect(o.t.entries()).toEqual(entries);
    expect(o.t.disk.files.get(KEY_FILE)).toBe(names);
    expect(shown.join()).toContain("BY25");
  });

  it("an emptied last day takes the leaving back", async () => {
    const o = await open();
    await o.save({ [admin.leaveDate]: "" });
    expect(o.member()).not.toHaveProperty("to");
  });

  it("writes nothing at all when one of the fields is wrong", async () => {
    const o = await open();
    const before = new Map(o.t.disk.files);
    await o.save({ [admin.nicknameLabel]: "Adi", [admin.leaveDate]: "2026-07-01" });
    await o.save({ [admin.nicknameLabel]: "Adi", [admin.fromLabel]: "" });
    await o.save({ [admin.lastNameLabel]: "", [admin.leaveDate]: "2026-12-28" });
    expect(o.t.disk.files).toEqual(before);
  });

  it("keeps both files as they were when the second one cannot be written, and says so in the open form", async () => {
    const o = await open();
    const before = new Map(o.t.disk.files);
    o.t.disk.failWrite.set(MEMBERS, "no space left");
    await o.save({ [admin.nicknameLabel]: "Adi", [admin.leaveDate]: "2026-12-28" });
    expect(o.t.disk.files).toEqual(before);
    expect((lastModal() as FakeModal).isOpen).toBe(true);
    expect(shown.join()).toContain("no space left");
  });

  it("without the key file the names are locked with the reason, and the days can still be changed", async () => {
    const o = await open();
    o.t.disk.files.delete(KEY_FILE);
    await o.t.view.reload(false);
    await o.edit();
    expect([admin.firstNameLabel, admin.lastNameLabel, admin.nicknameLabel, admin.emailLabel].map(isLocked)).toEqual([true, true, true, true]);
    expect(isLocked(admin.leaveDate)).toBe(false);
    expect(rowsOf(lastModal()).find((r) => r.label === admin.namesLocked)!.description).toBe(admin.keyFileGone(KEY_FILE));
    fill(admin.leaveDate, "2026-12-28");
    pressButton(messages.plugin.saveChanges);
    await settle();
    expect(o.member().to).toBe("2026-12-28");
    expect(o.t.disk.files.has(KEY_FILE)).toBe(false);
  });
});
