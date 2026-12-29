import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { hasLeft } from "../../plugin/src/entry-rows.js";
import { onLessonKey, renderLesson } from "../../plugin/src/view-lesson.js";
import { renderAssessment } from "../../plugin/src/view-assessment.js";
import { FakeEl } from "../support/fake-ui.js";
import { openGradesView, settle } from "../support/grades-view.js";

const MEMBERS = "Store/classes/AX23/members.json";
const member = (from: string, to?: string) => ({ studentId: "GV390", courseId: "AX23-D", from, ...(to ? { to } : {}) });

describe("plugin: who can be graded on a day", () => {
  it.each<[string, ReturnType<typeof member>[] | undefined, boolean]>([
    ["left before", [member("2026-08-01", "2026-12-25")], true],
    ["last day", [member("2026-08-01", "2026-12-26")], false],
    ["still there", [member("2026-08-01")], false],
    ["came back", [member("2026-08-01", "2026-10-01"), member("2026-12-01")], false],
    ["joins later: grades from before may be entered", [member("2027-01-10")], false],
    ["no list", undefined, false],
  ])("%s", (_name, members, expected) => expect(hasLeft(members, "GV390", "2026-12-26")).toBe(expected));

  /** GV390 leaves on 25 December, as after a change of class. */
  async function open() {
    const t = await openGradesView();
    t.elsewhere(MEMBERS, (content) => JSON.stringify((JSON.parse(content) as { studentId: string }[]).map((m) => (m.studentId === "GV390" ? { ...m, to: "2026-12-25" } : m))));
    await t.view.reload(false);
    return t;
  }

  it("offers no result field to who has left, but keeps one that holds a result", async () => {
    const t = await open();
    const ids = (date: string) => {
      const root = new FakeEl("div");
      renderAssessment(t.view, root as never, t.view.table()!, { categoryId: "written", label: "", occasion: null, kind: "", date, scale: "grade", max: undefined });
      return root.all().map((e) => e.attrs["data-student"]).filter((id) => id !== undefined);
    };
    expect(ids("2026-12-25")).toContain("GV390");
    expect(ids("2026-12-26")).not.toContain("GV390");
    expect(ids("2026-12-26")).toHaveLength(ids("2026-12-25").length - 1);
    t.view.results.set("GV390", "2");
    expect(ids("2026-12-26")).toContain("GV390");
  });

  it("grades by key exactly the students shown in the lesson", async () => {
    const t = await open();
    const category = t.view.lessonCategory()!;
    t.view.mode = { kind: "lesson", date: "2027-01-11", category };
    const root = new FakeEl("div");
    renderLesson(t.view, root as never, t.view.table()!, "2027-01-11", category);
    const shown = root.all().filter((e) => e.attrs.role === "listitem").length;
    expect(shown).toBe(t.view.table()!.rows.length - 1);
    // One key more than there are students: the last one is graded twice, nobody hidden gets the grade.
    for (let i = 0; i < shown + 1; i++) onLessonKey(t.view, { key: "2", target: null, preventDefault: () => undefined } as never);
    // One write per student: more than a single round of waiting covers.
    for (let i = 0; i < 4; i++) await settle();
    const graded = t.entries().filter((e) => e.lessonId === "lesson-2027-01-11").map((e) => e.studentId);
    expect(graded).toHaveLength(shown);
    expect(graded).not.toContain("GV390");
    expect(t.view.focusIndex).toBe(shown - 1);
  });
});
