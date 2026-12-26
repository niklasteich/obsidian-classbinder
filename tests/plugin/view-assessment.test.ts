import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { renderAssessment, startAssessment } from "../../plugin/src/view-assessment.js";
import { setMark } from "../../plugin/src/view-lesson.js";
import type { AssessmentSetup } from "../../plugin/src/assessment-modal.js";
import { click, ENTRIES, openGradesView, pressButton, settle } from "../support/grades-view.js";
import { FakeEl, focused } from "../support/fake-ui.js";

const text = messages.plugin;
const shown = (Notice as unknown as { shown: string[] }).shown;
type Opened = Awaited<ReturnType<typeof openGradesView>>;

beforeEach(() => void (shown.length = 0));

const fresh: AssessmentSetup = { categoryId: "assessment1", label: "T1.2", occasion: null, kind: "", date: "2027-01-12", scale: "grade", max: undefined };

/** The list of results as it stands on the page, drawn anew as the view does. */
function page(t: Opened) {
  const root = new FakeEl("div");
  if (t.view.mode.kind !== "assessment") throw new Error(`the entry list is gone: ${t.view.mode.kind}`);
  renderAssessment(t.view, root as never, t.view.table()!, t.view.mode.setup);
  const input = (id: string) => root.all().find((e) => e.attrs["data-student"] === id)!;
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).fire("input");
  };
  const save = async () => {
    click(root.all().find((e) => e.tag === "button" && e.children.some((c) => c.textContent === text.save))!);
    await settle();
  };
  return { type, save, value: (id: string) => input(id).value };
}

/** Opens the results of the first partial assessment (23 November) through its dialog. */
function openHeld(t: Opened) {
  t.view.contentEl.querySelector = () => null;
  startAssessment(t.view, "assessment1", undefined, t.column("assessment1").details[0]!.label);
  pressButton(text.enterResults);
  return page(t);
}

const at = (t: Opened, id: string, date = "2026-11-23") => t.of(id, "assessment1").find((e) => e.date === date);

describe("plugin: saving the results of an assessment", () => {
  it("keeps the typed results when the file cannot be written, and saves them on the next try", async () => {
    const t = await openGradesView();
    t.view.mode = { kind: "assessment", setup: fresh };
    const first = page(t);
    first.type("GV390", "1");
    first.type("TZ547", "2");
    t.disk.failWrite.set(ENTRIES, "Datei gesperrt");
    await first.save();
    expect(shown).toEqual([text.writeFailed("Datei gesperrt")]);
    t.disk.failWrite.clear();
    const again = page(t);
    expect(again.value("GV390")).toBe("1");
    await again.save();
    expect([at(t, "GV390", "2027-01-12")?.value, at(t, "TZ547", "2027-01-12")?.value]).toEqual([1, 2]);
    expect(t.view.mode.kind).toBe("table");
  });

  it("waits for a grade that is still being saved, and a double click saves the assessment once", async () => {
    const t = await openGradesView();
    t.view.mode = { kind: "assessment", setup: fresh };
    const list = page(t);
    list.type("GV390", "1");
    void setMark(t.view, t.row("GV390"), { courseId: "AX23-D", categoryId: "participation", date: "2027-01-11" }, 6, false);
    void list.save();
    await list.save();
    expect(t.entries().filter((e) => e.lessonId === "lesson-2027-01-11").map((e) => e.value)).toEqual([6]);
    expect(t.of("GV390", "assessment1").filter((e) => e.date === "2027-01-12").map((e) => e.value)).toEqual([1]);
    expect(shown).toEqual([]);
  });

  it("keeps the typed results when another device changed the file, and overwrites nothing of it", async () => {
    const t = await openGradesView();
    const list = openHeld(t);
    list.type("GV390", "6");
    // Another device: TZ547 from 4 to 1.
    t.elsewhere(ENTRIES, (c) => c.replace(/("id": "e019",[^}]*"value": )4/, "$11"));
    await list.save();
    expect(shown).toHaveLength(1);
    expect(at(t, "GV390")?.value).toBe(2);
    const again = page(t);
    expect([again.value("GV390"), again.value("TZ547")]).toEqual(["6", "1"]);
    await again.save();
    expect([at(t, "GV390")?.value, at(t, "TZ547")?.value]).toEqual([6, 1]);
  });

  it("goes on to the next person after E, so that the next result is not typed into nothing", async () => {
    const t = await openGradesView();
    t.view.mode = { kind: "assessment", setup: fresh };
    let root = new FakeEl("div");
    const draw = () => {
      root = new FakeEl("div");
      (t.view as { contentEl: unknown }).contentEl = root;
      if (t.view.mode.kind === "assessment") renderAssessment(t.view, root as never, t.view.table()!, t.view.mode.setup);
    };
    t.view.renderPage = draw;
    draw();
    const ids = root.querySelectorAll("input.classbinder-result").map((e) => e.attrs["data-student"]!);
    focused.el = null;
    root.querySelectorAll("input.classbinder-result")[0]!.fire("keydown", { key: "e", preventDefault: () => undefined });
    expect(t.view.results.get(ids[0]!)).toBe("excused");
    expect(focused.el!.attrs["data-student"]).toBe(ids[1]);
    expect(root.all().includes(focused.el!)).toBe(true);
  });

  it("removes a result whose field was cleared, and only that one", async () => {
    const t = await openGradesView();
    const before = t.entries();
    const list = openHeld(t);
    list.type("TZ547", "");
    await list.save();
    expect(at(t, "TZ547")).toBeUndefined();
    expect(t.entries()).toEqual(before.filter((e) => e.id !== "e019"));
  });
});
