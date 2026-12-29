import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

// Only the drawings are left out.
vi.mock("../../plugin/src/charts.js", () => ({ decimal: String, renderDistribution: () => undefined, renderLine: () => undefined, renderScale: () => undefined }));

import { messages } from "../../src/core/index.js";
import { renderStats } from "../../plugin/src/view-stats.js";
import { selectCourse } from "../../plugin/src/view-data.js";
import { FakeEl } from "../support/fake-ui.js";
import { openGradesView, settle } from "../support/grades-view.js";

const page = (view: Awaited<ReturnType<typeof openGradesView>>["view"]) => {
  const root = new FakeEl("div");
  renderStats(view, root as never, view.table()!);
  return root.all();
};

describe("plugin: choosing the course in the evaluation", () => {
  it("offers the same choice as the table, and stays in the evaluation when another subject is chosen", async () => {
    const { view } = await openGradesView();
    view.mode = { kind: "stats" };
    const subject = page(view).filter((e) => e.tag === "select").at(-1)!;
    subject.value = "AX23-E";
    subject.fire("change");
    await settle();
    expect(view.mode).toEqual({ kind: "stats" });
    // The table opens the same course afterwards.
    expect(view.plugin.settings.lastCourse).toBe("AX23-E");
    expect(view.data!.course.id).toBe("AX23-E");
  });

  it("says calmly that there is nothing yet for a subject without grades, with the choice still there", async () => {
    const t = await openGradesView();
    for (const name of ["entries", "manual-grades", "previous-grades"]) t.disk.files.set(`Store/courses/AX23-E/${name}.json`, name === "entries" ? JSON.stringify({ ...JSON.parse(t.disk.files.get("Store/courses/AX23-E/entries.json")!), entries: [] }) : "[]");
    t.view.mode = { kind: "stats" };
    await selectCourse(t.view, t.view.store!.courses.courses.find((c) => c.id === "AX23-E"));
    const all = page(t.view);
    expect(all.some((e) => e.textContent === messages.plugin.noStats)).toBe(true);
    expect(all.filter((e) => e.tag === "select").length).toBeGreaterThan(1);
  });

  it("every other page still leads to the table of the chosen course", async () => {
    const { view } = await openGradesView();
    view.mode = { kind: "admin" };
    await selectCourse(view, view.store!.courses.courses.find((c) => c.id === "AX23-E"));
    expect(view.mode).toEqual({ kind: "table" });
  });
});
