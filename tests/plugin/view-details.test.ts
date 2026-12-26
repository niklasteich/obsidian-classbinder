import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { detailCell, detailHeader, editCell } from "../../plugin/src/view-details.js";
import { setMark } from "../../plugin/src/view-lesson.js";
import { click, ENTRIES, fill, lastModal, MANUAL, openGradesView, pressButton, settle } from "../support/grades-view.js";
import { FakeEl, rowsOf } from "../support/fake-ui.js";

const text = messages.plugin;
const shown = (Notice as unknown as { shown: string[] }).shown;
type Opened = Awaited<ReturnType<typeof openGradesView>>;

beforeEach(() => void (shown.length = 0));

const openCell = (t: Opened, studentId: string, categoryId: string) => editCell(t.view, t.row(studentId), t.column(categoryId));
/** The form of an assessment held, opened with its column header. */
const openHeader = (t: Opened, categoryId: string, date: string) => {
  const row = new FakeEl("tr");
  const column = t.column(categoryId);
  detailHeader(t.view, row as never, column, column.details.find((d) => d.date === date)!, true);
  click(row.all().find((e) => e.tag === "button")!);
};
const openEmptyCell = (t: Opened, studentId: string, categoryId: string, date: string) => {
  const tr = new FakeEl("tr");
  const column = t.column(categoryId);
  detailCell(t.view, tr as never, t.row(studentId), column, column.details.find((d) => d.date === date)!, true, 0);
  click(tr.all().find((e) => e.tag === "button")!);
};
const save = async () => {
  pressButton(text.saveChanges);
  await settle();
};
const controls = (index: number) => rowsOf(lastModal())[index]!.setting.controlEl.all();

describe("plugin: changing results from the table", () => {
  const change = {
    value: () => {
      const input = controls(0).find((e) => e.tag === "input")!;
      input.value = "50,5";
      input.fire("input");
    },
    excuse: () => {
      const status = controls(0).find((e) => e.tag === "select")!;
      status.value = "excused";
      status.fire("change");
    },
    remove: () => controls(0).find((e) => e.attrs["aria-label"] === text.deleteEntry)!.fire("click"),
  };

  it.each<[string, () => void, object | undefined]>([
    ["changes the value of that entry", change.value, { value: 50.5 }],
    ["excuses: the old value is gone", change.excuse, { status: "excused" }],
    ["deletes that entry", change.remove, undefined],
  ])("%s, nothing else, and undo brings it back exactly", async (_name, act, expected) => {
    const t = await openGradesView();
    const before = t.disk.files.get(ENTRIES)!;
    const { value: _value, ...rest } = t.entry("e001")!;
    const others = t.entries().filter((e) => e.id !== "e001");
    const average = t.shown("GV390", "written");
    openCell(t, "GV390", "written");
    act();
    await save();
    expect(t.entry("e001")).toEqual(expected && { ...rest, ...expected });
    expect(t.entries().filter((e) => e.id !== "e001")).toEqual(others);
    expect(t.shown("GV390", "written")).not.toBe(average);
    await t.view.undo();
    expect(t.disk.files.get(ENTRIES)).toBe(before);
    expect(t.shown("GV390", "written")).toBe(average);
  });

  it("does not save a value out of range", async () => {
    const t = await openGradesView();
    const before = t.disk.files.get(ENTRIES);
    openCell(t, "GV390", "written");
    const input = controls(0).find((e) => e.tag === "input")!;
    input.value = "770";
    input.fire("input");
    await save();
    expect(t.disk.files.get(ENTRIES)).toBe(before);
    expect(lastModal().isOpen).toBe(true);
  });

  it("sets the own grade of participation for this person and course only, and undo removes it", async () => {
    const t = await openGradesView();
    const before = t.disk.files.get(MANUAL)!;
    openCell(t, "GV390", "participation");
    fill(text.cellManual.grade, "1");
    await save();
    const list = JSON.parse(t.disk.files.get(MANUAL)!) as object[];
    expect(list.slice(0, -1)).toEqual(JSON.parse(before));
    expect(list.at(-1)).toMatchObject({ studentId: "GV390", courseId: "AX23-D", term: "2026/27-1", level: "participation", grade: 1 });
    expect(t.shown("GV390", "participation")).toMatch(/^1/);
    await t.view.undo();
    expect(t.disk.files.get(MANUAL)).toBe(before);
  });

  it("adds a late result to the assessment of that date, with its scale and maximum", async () => {
    const t = await openGradesView();
    const missing = t.view.table()!.rows.find((r) => t.of(r.studentId, "assessment1").length === 0)!.studentId;
    openEmptyCell(t, missing, "assessment1", "2026-11-23");
    fill(text.inputs.grade, "7");
    await save();
    expect(t.of(missing, "assessment1")).toEqual([]);
    fill(text.inputs.grade, "2");
    await save();
    expect(t.of(missing, "assessment1")).toEqual([expect.objectContaining({ value: 2, scale: "grade", date: "2026-11-23", kind: "Präsentation" })]);
    expect(new Set(t.entries().map((e) => e.id)).size).toBe(t.entries().length);
  });

  it.each<[string, (t: Opened) => Promise<void>, (t: Opened) => boolean]>([
    ["a late result", async (t) => {
      const missing = t.view.table()!.rows.find((r) => t.of(r.studentId, "assessment1").length === 0)!.studentId;
      openEmptyCell(t, missing, "assessment1", "2026-11-23");
      fill(text.inputs.grade, "2");
      pressButton(text.saveChanges);
    }, (t) => t.entries().slice(-2).some((e) => e.categoryId === "assessment1" && e.value === 2)],
    ["a moved assessment", async (t) => {
      openHeader(t, "written", "2026-12-14");
      fill(text.occasionDate, "2026-12-15");
      pressButton(text.saveChanges);
    }, (t) => t.entries().some((e) => e.date === "2026-12-15") && !t.entries().some((e) => e.categoryId === "written" && e.date === "2026-12-14")],
    ["a removed assessment", async (t) => {
      openHeader(t, "written", "2026-12-14");
      pressButton(text.occasionRemove);
      pressButton(text.occasionRemove);
    }, (t) => !t.entries().some((e) => e.categoryId === "written" && e.date === "2026-12-14")],
  ])("keeps a grade that is still being saved when %s comes in between", async (_name, act, isDone) => {
    const t = await openGradesView();
    void setMark(t.view, t.row("GV390"), { courseId: "AX23-D", categoryId: "participation", date: "2027-01-11" }, 6, false);
    await act(t);
    await settle();
    expect(t.entries().filter((e) => e.lessonId === "lesson-2027-01-11").map((e) => e.value)).toEqual([6]);
    expect(isDone(t)).toBe(true);
    expect(shown).toEqual([]);
  });

  it("moves an assessment with all its results, refuses a maximum below a result, and removes only that assessment", async () => {
    const t = await openGradesView();
    const at = (date: string) => t.entries().filter((e) => e.categoryId === "written" && e.date === date);
    const held = at("2026-12-14");
    const total = t.entries().length;
    openHeader(t, "written", "2026-12-14");
    fill(text.maxPoints, "10");
    await save();
    expect(at("2026-12-14")).toEqual(held);
    fill(text.maxPoints, "60");
    fill(text.occasionDate, "2026-12-15");
    await save();
    expect(at("2026-12-15")).toEqual(held.map((e) => ({ ...e, date: "2026-12-15", max: 60 })));
    openHeader(t, "written", "2026-12-15");
    pressButton(text.occasionRemove);
    pressButton(text.occasionRemove);
    await settle();
    expect(at("2026-12-15")).toEqual([]);
    expect(t.entries()).toHaveLength(total - held.length);
    await t.view.undo();
    expect(at("2026-12-15")).toHaveLength(held.length);
  });
});
