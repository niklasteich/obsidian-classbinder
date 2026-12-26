import { beforeEach, describe, expect, it, vi } from "vitest";

const started = vi.hoisted(() => [] as unknown[][]);
vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});
vi.mock("../../plugin/src/view-assessment.js", () => ({ startAssessment: (...args: unknown[]) => void started.push(args) }));

import { messages } from "../../src/core/index.js";
import { renderMakeupGroup } from "../../plugin/src/makeup-view.js";
import { FakeEl, installGlobals } from "../support/fake-ui.js";

const t = messages.plugin.lists.makeup;
const entry = (id: string, studentId: string, categoryId: string, date: string, extra: object = {}) => ({ id, courseId: "AX23-D", studentId, categoryId, date, scale: "percent", ...extra });
const course = {
  course: { id: "AX23-D", className: "AX23", subject: "D", term: "2026/27-1" },
  categories: [{ id: "written", name: "Schriftliche Leistung" }],
  // Two written assessments; CD456 is excused from the second one only.
  entries: [entry("e1", "AB123", "written", "2026-11-16", { value: 70 }), entry("e2", "CD456", "written", "2026-11-16", { value: 60 }), entry("e3", "AB123", "written", "2026-12-14", { value: 80 }), entry("e4", "CD456", "written", "2026-12-14", { status: "excused" })],
  members: [{ studentId: "AB123", from: "2020-08-01" }, { studentId: "CD456", from: "2020-08-01" }],
};

beforeEach(() => {
  installGlobals();
  started.length = 0;
});

describe("plugin: entering a make-up result", () => {
  it("opens the entry of the very assessment the row names, at that student, in the course of the row", async () => {
    const selected: unknown[] = [];
    const view = {
      makeupCourses: [course],
      dismissed: { version: 1, dismissed: [] },
      names: new Map(),
      plugin: { settings: { showNames: false, closedTerms: [] } },
      store: { root: "Classbinder", courses: { courses: [{ id: "AX23-D" }] } },
      data: { course: { term: "2026/27-1", className: "AX23" } },
      selectCourse: async (c: unknown) => void selected.push(c),
    };
    const root = new FakeEl("div");
    renderMakeupGroup(view as never, root as never, "AX23", "AX23");
    const enter = root.all().find((e) => e.tag === "button" && e.textContent === t.enter)!;
    enter.fire("click");
    await Promise.resolve();
    await Promise.resolve();
    expect(selected).toEqual([{ id: "AX23-D" }]);
    expect(started).toEqual([[view, "written", "CD456", "SL 2"]]);
  });
});
