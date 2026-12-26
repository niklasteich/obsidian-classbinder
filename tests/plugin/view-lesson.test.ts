import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { onLessonKey, renderLesson, setMark } from "../../plugin/src/view-lesson.js";
import type { Mark } from "../../plugin/src/grade-book.js";
import { FakeEl, focused } from "../support/fake-ui.js";
import { ENTRIES, openGradesView, settle } from "../support/grades-view.js";

const text = messages.plugin;
const lesson = { courseId: "AX23-D", categoryId: "participation", date: "2027-01-11" };
const shown = (Notice as unknown as { shown: string[] }).shown;
const press = (view: Parameters<typeof onLessonKey>[0], key: string) => onLessonKey(view, { key, target: null, preventDefault: () => undefined } as never);

beforeEach(() => void (shown.length = 0));

async function open() {
  const t = await openGradesView();
  t.view.mode = { kind: "lesson", date: lesson.date, category: t.view.lessonCategory()! };
  const mark = (studentId: string, value: Mark | null) => setMark(t.view, t.row(studentId), lesson, value, false);
  const ofLesson = () => t.entries().filter((e) => e.lessonId === "lesson-2027-01-11");
  return { ...t, mark, ofLesson };
}

describe("plugin: saving in \"grade a lesson\"", () => {
  // Marks so far: 1, 2, 2, 4, 5 (GV390), an average of 2.8.
  it.each<[string, (Mark | null)[], object | undefined, string]>([
    ["a grade counts in the average", [6], { value: 6 }, "3,33"],
    ["another grade replaces the first", [6, 1], { value: 1 }, "2,50"],
    ["excused has no value and does not count", [6, "excused"], { status: "excused" }, "2,80"],
    ["a grade ends the excuse", ["excused", 6], { value: 6 }, "3,33"],
    ["removed, the average is the old one", [6, null], undefined, "2,80"],
  ])("%s", async (_name, marks, expected, average) => {
    const t = await open();
    const others = t.entries();
    for (const m of marks) await t.mark("GV390", m);
    const [entry, ...more] = t.ofLesson();
    expect(more).toEqual([]);
    expect(entry && { ...("value" in entry ? { value: entry.value } : {}), ...(entry.status ? { status: entry.status } : {}) }).toEqual(expected);
    expect(t.entries().filter((e) => e !== entry && e.lessonId === undefined)).toEqual(others);
    expect(t.shown("GV390", "participation")).toBe(average);
  });

  it("keeps every grade when they are typed faster than the disk writes", async () => {
    const t = await open();
    for (const key of ["1", "2", "3", "e", "5"]) press(t.view, key);
    await settle();
    expect(t.ofLesson().map((e) => e.value ?? e.status)).toEqual([1, 2, 3, "excused", 5]);
    expect(new Set(t.ofLesson().map((e) => e.studentId)).size).toBe(5);
    expect(new Set(t.entries().map((e) => e.id)).size).toBe(t.entries().length);
    expect(shown).toEqual([]);
  });

  it("takes back exactly one grade per step, also when undo is pressed quickly", async () => {
    const t = await open();
    const before = t.disk.files.get(ENTRIES);
    for (const key of ["1", "2", "3"]) press(t.view, key);
    void t.view.undo();
    await settle();
    expect(t.ofLesson().map((e) => e.value)).toEqual([1, 2]);
    void t.view.undo();
    void t.view.undo();
    await settle();
    expect(t.disk.files.get(ENTRIES)).toBe(before);
    expect(t.shown("GV390", "participation")).toBe("2,80");
  });

  // Saving draws the list anew; a key pressed before the focus is back would reach nobody.
  it("has the keyboard in the row again at once when the list is drawn, not a moment later", async () => {
    const t = await open();
    t.view.focusIndex = 2;
    (globalThis as unknown as { window: { setTimeout: () => number } }).window.setTimeout = () => 0;
    focused.el = null;
    const root = new FakeEl("div");
    renderLesson(t.view, root as never, t.view.table()!, lesson.date, t.view.lessonCategory()!);
    expect(root.all().includes(focused.el!)).toBe(true);
    expect(focused.el!.closest(".classbinder-entry-row") === root.querySelectorAll(".classbinder-entry-row")[2]).toBe(true);
  });

  it("goes on saving after a write that failed, and says that it failed", async () => {
    const t = await open();
    t.disk.failWrite.set(ENTRIES, "Datei gesperrt");
    await t.mark("GV390", 1);
    expect(shown).toEqual([text.writeFailed("Datei gesperrt")]);
    t.disk.failWrite.clear();
    await t.mark("TZ547", 2);
    expect(t.ofLesson().map((e) => [e.studentId, e.value])).toEqual([["TZ547", 2]]);
  });
});
