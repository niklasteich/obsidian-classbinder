import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  const base = fakeObsidianModule(await import("../support/fake-obsidian.js"));
  class PluginSettingTab {
    readonly containerEl = new (globalThis as unknown as { FakeElForTabs: new (tag: string) => unknown }).FakeElForTabs("div");
    constructor(readonly app: unknown) {}
  }
  return { ...base, PluginSettingTab };
});

import { Platform } from "obsidian";
import { messages } from "../../src/core/index.js";
import { ClassbinderSettingTab } from "../../plugin/src/settings.js";
import { renderAdminSection } from "../../plugin/src/view-start.js";
import { FakeEl, FakeModal, rowsOf } from "../support/fake-ui.js";
import { ENTRIES, lastModal, openGradesView, settle } from "../support/grades-view.js";

const text = messages.plugin;
const admin = text.admin;
type Opened = Awaited<ReturnType<typeof openGradesView>>;
const buttons = (root: FakeEl, label: string) => root.all().filter((e) => e.tag === "button" && e.all().some((c) => c.textContent === label));

beforeEach(() => void (FakeModal.opened.length = 0));

async function page(t: Opened, name: "subjects" | "classes" | "class", className = "AX23"): Promise<FakeEl> {
  t.view.mode = { kind: "admin" };
  await t.view.reload(false);
  t.view.adminState.page = name;
  t.view.adminState.className = className;
  const root = new FakeEl("div");
  renderAdminSection(t.view, root as never);
  await settle();
  return root;
}

const removeClasses = (t: Opened) => {
  for (const path of [...t.disk.files.keys()]) if (/^Store\/(classes|courses)\//.test(path)) t.disk.files.delete(path);
  t.disk.files.set("Store/courses.json", JSON.stringify({ schema: 3, courses: [] }));
};
const clearGrades = (t: Opened) => {
  for (const path of [...t.disk.files.keys()]) {
    if (/^Store\/courses\/AX23-.*\/manual-grades\.json$/.test(path)) t.disk.files.delete(path);
    if (/^Store\/courses\/AX23-.*\/entries\.json$/.test(path)) t.disk.files.set(path, JSON.stringify({ ...JSON.parse(t.disk.files.get(path)!), entries: [] }));
  }
};

describe("plugin: the first start leads from step to step", () => {
  it("names the steps in the order they are needed", () => {
    const line = text.setup.lines("X").join(" ");
    expect(line.indexOf("Fach")).toBeGreaterThan(-1);
    expect(line.indexOf("Fach")).toBeLessThan(line.indexOf("Klasse"));
    expect(line.indexOf("Klasse")).toBeLessThan(line.indexOf("Schüler"));
  });

  it("offers the class on the page of the subjects, only while there is a subject and no class", async () => {
    const t = await openGradesView();
    expect(buttons(await page(t, "subjects"), admin.addClass)).toEqual([]);
    removeClasses(t);
    const root = await page(t, "subjects");
    buttons(root, admin.addClass)[0]!.fire("click");
    expect(t.view.adminState).toMatchObject({ page: "classes", then: "add-class" });
    t.disk.files.set("Store/subjects.json", JSON.stringify({ schema: 3, subjects: [] }));
    expect(buttons(await page(t, "subjects"), admin.addClass)).toEqual([]);
  });

  it("ticks the only subject of a new class, and none of several", async () => {
    const ticked = () => rowsOf(lastModal()).find((r) => r.label === admin.classSubjects)!.setting.controlEl.all().filter((e) => e.tag === "input" && (e as unknown as { checked: boolean }).checked).length;
    const t = await openGradesView();
    buttons(await page(t, "classes"), admin.addClass)[0]!.fire("click");
    expect(ticked()).toBe(0);
    removeClasses(t);
    t.disk.files.set("Store/subjects.json", JSON.stringify({ schema: 3, subjects: [{ code: "D" }] }));
    buttons(await page(t, "classes"), admin.addClass)[0]!.fire("click");
    expect(ticked()).toBe(1);
  });

  it("leads from the students to the grades of their class while it has no grade", async () => {
    const t = await openGradesView({ lastClass: "BX24", lastCourse: "" });
    expect(buttons(await page(t, "class"), admin.toGrades)).toEqual([]);
    clearGrades(t);
    const root = await page(t, "class");
    const order = root.all().filter((e) => e.classes.has("classbinder-admin-hint") || e.tag === "table");
    expect(order.map((e) => e.tag), "between the subjects and the names").toEqual(["table", "div", "table"]);
    buttons(root, admin.toGrades)[0]!.fire("click");
    await settle();
    expect(t.view.mode.kind).toBe("table");
    expect(t.view.data!.course).toMatchObject({ className: "AX23", term: "2026/27-1" });
  });

  it("does not offer the grades without students", async () => {
    const t = await openGradesView();
    clearGrades(t);
    t.disk.files.set("Store/classes/AX23/members.json", "[]");
    expect(t.disk.files.has(ENTRIES)).toBe(true);
    expect(buttons(await page(t, "class"), admin.toGrades)).toEqual([]);
  });
});

describe("plugin: Classbinder is opened from Obsidian's settings", () => {
  function tab() {
    (globalThis as Record<string, unknown>).FakeElForTabs = FakeEl;
    const calls: string[] = [];
    const app = { setting: { close: () => calls.push("close settings") }, workspace: { leftSplit: { collapse: () => calls.push("close sidebar") } } };
    const plugin = { openView: async () => void calls.push("open"), openAdmin: async () => void calls.push("admin") };
    return { calls, tab: new ClassbinderSettingTab(app as never, plugin as never) };
  }

  it("has the button first, in the settings of older and of newer versions", () => {
    const { tab: t, calls } = tab();
    t.display();
    (t.containerEl as unknown as FakeEl).all().filter((e) => e.tag === "button")[0]!.fire("click");
    expect(calls).toEqual(["close settings", "open"]);
    const first = t.getSettingDefinitions()[0] as { name: string; action: () => void };
    expect(first.name).toBe(text.ribbon);
    first.action();
    expect(calls).toEqual(["close settings", "open", "close settings", "open"]);
  });

  it("closes the sidebar too on a phone, because it covers the view", () => {
    const platform = Platform as unknown as { isPhone?: boolean };
    platform.isPhone = true;
    const { tab: t, calls } = tab();
    (t.getSettingDefinitions()[0] as unknown as { action: () => void }).action();
    delete platform.isPhone;
    expect(calls).toEqual(["close settings", "close sidebar", "open"]);
  });
});
