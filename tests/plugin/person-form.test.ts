import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Menu, Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import type { AdminContext } from "../../plugin/src/admin-view.js";
import { renderClass } from "../../plugin/src/admin-classes.js";
import { click, lastModal, openGradesView, pressButton, settle } from "../support/grades-view.js";
import { FakeEl, rowsOf } from "../support/fake-ui.js";

const admin = messages.plugin.admin;
const MEMBERS = "Store/classes/AX23/members.json";
const shown = (Notice as unknown as { shown: string[] }).shown;
type Member = { studentId: string; from: string; to?: string };

beforeEach(() => void (shown.length = 0));

/** The page of AX23, whose student GV390 left for BY25 on 25 December, with work graded on the 26th. */
async function open() {
  const t = await openGradesView();
  t.elsewhere("Store/courses/AX23-D/entries.json", (content) => {
    const file = JSON.parse(content) as { entries: object[] };
    file.entries.push({ id: "e999", studentId: "GV390", courseId: "AX23-D", categoryId: "written", kind: "Klassenarbeit", date: "2026-12-26", scale: "grade", value: 2 });
    return JSON.stringify(file);
  });
  t.elsewhere(MEMBERS, (content) => JSON.stringify((JSON.parse(content) as Member[]).map((m) => (m.studentId === "GV390" ? { ...m, to: "2026-12-25" } : m))));
  await t.view.reload(false);
  const members = () => JSON.parse(t.disk.files.get(MEMBERS)!) as Member[];
  const writes: string[] = [];
  const ctx = {
    app: {},
    store: t.view.store,
    classes: [{ name: "BY25", info: null, members: [{ studentId: "GV390", from: "2026-12-26" }] }],
    names: new Map(),
    people: new Map(),
    today: "2026-12-29",
    shownDate: (iso: string) => iso,
    firstCourse: async () => null,
    button: (parent: FakeEl, o: { label: string; onClick: (event: unknown) => void }) => {
      const el = parent.createEl("button", { text: o.label });
      el.addEventListener("click", o.onClick as never);
      return el;
    },
    write: async (changes: { path: string; content: string }[]) => {
      for (const c of changes) {
        writes.push(c.path);
        await t.disk.write(c.path, c.content);
      }
    },
  } as unknown as AdminContext;
  const openForm = () => {
    const page = new FakeEl("div");
    renderClass(page as never, ctx, { name: "AX23", info: { gradeKeyId: "anlage-b-c" }, members: members() } as never);
    click(page.all().find((e) => e.tag === "button" && e.textContent === admin.studentMenu("GV390"))!);
    (Menu as unknown as { items: { title: string; run: () => void }[] }).items.find((i) => i.title === admin.stay)!.run();
  };
  const input = (label: string) => rowsOf(lastModal()).find((r) => r.label === label)!.setting.controlEl.all().find((e) => e.tag === "input")!;
  const save = async (label: string, value: string) => {
    openForm();
    input(label).value = value;
    input(label).fire("input");
    pressButton(messages.plugin.saveChanges);
    await settle();
  };
  const hints = async () => {
    await t.view.reload(false);
    return t.row("GV390").hints.map((h) => h.code);
  };
  return { t, members, writes, save, hints };
}

describe("plugin: first and last day in the class", () => {
  it("a later last day ends the hint about work outside the time in the class; no grade is touched", async () => {
    const o = await open();
    expect(await o.hints()).toContain("W06");
    const before = o.t.entries();
    await o.save(admin.leaveDate, "2026-12-26");
    expect(await o.hints()).not.toContain("W06");
    expect(o.members().find((m) => m.studentId === "GV390")!.to).toBe("2026-12-26");
    expect(o.t.entries()).toEqual(before);
    expect(o.writes).toEqual([MEMBERS]);
    expect(shown).toEqual([admin.alsoIn("GV390", ["BY25"])]);
  });

  it("an emptied last day takes the leaving back", async () => {
    const o = await open();
    await o.save(admin.leaveDate, "");
    expect(o.members().find((m) => m.studentId === "GV390")).not.toHaveProperty("to");
    expect(await o.hints()).not.toContain("W06");
  });

  it("writes nothing for a last day before the first, or without a first day", async () => {
    const o = await open();
    await o.save(admin.leaveDate, "2026-07-01");
    await o.save(admin.fromLabel, "");
    expect(o.writes).toEqual([]);
  });
});
