import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { renderListsSection } from "../../plugin/src/lists-view.js";
import { renderAdminSection } from "../../plugin/src/view-start.js";
import { detailCell, detailHeader, editCell } from "../../plugin/src/view-details.js";
import { ImportModal } from "../../plugin/src/import-modal.js";
import { NotSavedError } from "../../plugin/src/dialog-save.js";
import { FakeEl, FakeModal, rowsOf } from "../support/fake-ui.js";
import { click, ENTRIES, fill, lastModal, openGradesView, pressButton, settle } from "../support/grades-view.js";

const text = messages.plugin;
const lists = text.lists;
const shown = (Notice as unknown as { shown: string[] }).shown;
type Opened = Awaited<ReturnType<typeof openGradesView>>;

beforeEach(() => void (shown.length = 0));

const buttonOf = (label: string, modal = lastModal()) => modal.contentEl.all().find((e) => e.tag === "button" && e.textContent === label)!;
const alertOf = (modal = lastModal()) => modal.contentEl.all().find((e) => e.attrs.role === "alert")!.textContent;
const valueOf = (label: string) => rowsOf(lastModal()).find((r) => r.label === label)!.setting.controlEl.all().find((e) => e.tag === "input")!.value;
const missing = (t: Opened) => t.view.table()!.rows.find((r) => t.of(r.studentId, "assessment1").length === 0)!.studentId;

function openLateResult(t: Opened): void {
  const tr = new FakeEl("tr");
  const column = t.column("assessment1");
  detailCell(t.view, tr as never, t.row(missing(t)), column, column.details.find((d) => d.date === "2026-11-23")!, true, 0);
  click(tr.all().find((e) => e.tag === "button")!);
}

const drawLists = (t: Opened) => {
  t.view.mode = { kind: "lists" };
  const root = new FakeEl("div");
  renderListsSection(t.view, root as never);
  return root;
};
const pressIcon = (root: FakeEl, label: string) => root.all().find((e) => e.attrs["aria-label"] === label)!.fire("click", { target: null });
async function createList(t: Opened, name: string): Promise<void> {
  drawLists(t).all().find((e) => e.tag === "button" && e.children.some((c) => c.textContent === lists.add))!.fire("click");
  if (!rowsOf(lastModal()).some((r) => r.label === lists.form.name)) {
    pressButton(lists.chooseClass.create);
    await settle();
  }
  fill(lists.form.name, name);
  const column = lastModal().contentEl.all().find((e) => e.attrs["aria-label"] === lists.form.columnName(1))!;
  column.value = "Geld";
  column.fire("input");
}
const listFiles = (t: Opened) => [...t.disk.files.keys()].filter((p) => p.startsWith("Store/lists/") && p.endsWith(".json"));

interface Case {
  name: string;
  /** Opens the dialog and types something. */
  open: (t: Opened) => Promise<void> | void;
  button: string;
  isKept: () => boolean;
  isSaved: (t: Opened) => boolean;
}

const cases: Case[] = [
  {
    name: "a late result",
    open: (t) => {
      openLateResult(t);
      fill(text.inputs.grade, "2");
    },
    button: text.saveChanges,
    isKept: () => valueOf(text.inputs.grade) === "2",
    isSaved: (t) => t.entries().at(-1)!.categoryId === "assessment1" && t.entries().at(-1)!.value === 2,
  },
  {
    name: "the date of an assessment",
    open: (t) => {
      const row = new FakeEl("tr");
      const column = t.column("written");
      detailHeader(t.view, row as never, column, column.details.find((d) => d.date === "2026-12-14")!, true);
      click(row.all().find((e) => e.tag === "button")!);
      fill(text.occasionDate, "2026-12-15");
    },
    button: text.saveChanges,
    isKept: () => valueOf(text.occasionDate) === "2026-12-15",
    isSaved: (t) => t.entries().some((e) => e.date === "2026-12-15"),
  },
  {
    name: "the results of an area",
    open: (t) => {
      editCell(t.view, t.row("GV390"), t.column("participation"));
      fill(text.cellManual.grade, "1");
    },
    button: text.saveChanges,
    isKept: () => valueOf(text.cellManual.grade) === "1",
    isSaved: (t) => t.shown("GV390", "participation").startsWith("1"),
  },
  {
    name: "a new list",
    open: (t) => createList(t, "Ausflug"),
    button: lists.form.create,
    isKept: () => valueOf(lists.form.name) === "Ausflug",
    isSaved: (t) => listFiles(t).length === 1,
  },
  {
    name: "a new class",
    open: (t) => {
      t.view.mode = { kind: "admin" };
      t.view.adminState.page = "classes";
      const root = new FakeEl("div");
      renderAdminSection(t.view, root as never);
      root.all().find((e) => e.tag === "button" && (e.textContent === text.admin.addClass || e.children.some((c) => c.textContent === text.admin.addClass)))!.fire("click");
      fill(text.admin.className, "NEU27");
    },
    button: text.admin.create,
    isKept: () => valueOf(text.admin.className) === "NEU27",
    isSaved: (t) => [...t.disk.files.keys()].some((p) => p.startsWith("Store/classes/NEU27/")),
  },
];

/** Every write fails until it is taken back. */
function lockDisk(t: Opened): () => void {
  const write = t.disk.write.bind(t.disk);
  t.disk.write = async () => {
    await new Promise((done) => setImmediate(done));
    throw new Error("Datei gesperrt");
  };
  return () => void (t.disk.write = write);
}

describe("plugin: a dialog whose saving fails", () => {
  it.each(cases)("stays open with what was typed and saves on the next try: $name", async ({ open, button, isKept, isSaved }) => {
    const t = await openGradesView();
    await open(t);
    const modal = lastModal();
    const unlock = lockDisk(t);
    pressButton(button);
    expect(buttonOf(button).disabled).toBe(true);
    await settle();
    expect(shown).toEqual([text.writeFailed("Datei gesperrt")]);
    expect([modal.isOpen, lastModal() === modal, isKept(), isSaved(t)]).toEqual([true, true, true, false]);
    expect(alertOf()).toBe(text.notSaved);
    expect(buttonOf(button).disabled).toBe(false);
    unlock();
    pressButton(button);
    await settle();
    expect([modal.isOpen, isSaved(t)]).toEqual([false, true]);
  });

  it("keeps a list as it was when editing or copying fails", async () => {
    const t = await openGradesView();
    await createList(t, "Ausflug");
    pressButton(lists.form.create);
    await settle();
    const [path] = listFiles(t);
    const before = t.disk.files.get(path!);
    const unlock = lockDisk(t);
    pressIcon(drawLists(t), lists.rowCopy("Ausflug"));
    fill(lists.form.name, "Kopie");
    pressButton(lists.form.create);
    await settle();
    expect([lastModal().isOpen, valueOf(lists.form.name), t.view.mode]).toEqual([true, "Kopie", { kind: "lists" }]);
    const page = (() => {
      t.view.mode = { kind: "lists", listId: t.view.lists[0]!.id };
      const root = new FakeEl("div");
      renderListsSection(t.view, root as never);
      return root;
    })();
    page.all().find((e) => e.tag === "button" && (e.textContent === lists.page.edit || e.children.some((c) => c.textContent === lists.page.edit)))!.fire("click");
    fill(lists.form.name, "Fahrt");
    pressButton(lists.form.save);
    await settle();
    expect([lastModal().isOpen, valueOf(lists.form.name), t.disk.files.get(path!)]).toEqual([true, "Fahrt", before]);
    unlock();
    pressButton(lists.form.save);
    await settle();
    expect([lastModal().isOpen, t.view.lists.map((l) => l.name)]).toEqual([false, ["Fahrt"]]);
  });

  it("does not save over a newer state: the input stays to be read, the button stays locked", async () => {
    const t = await openGradesView();
    openLateResult(t);
    fill(text.inputs.grade, "2");
    t.elsewhere(ENTRIES, (c) => c.replace(/("id": "e019",[^}]*"value": )4/, "$11"));
    const theirs = t.disk.files.get(ENTRIES);
    pressButton(text.saveChanges);
    await settle();
    expect([lastModal().isOpen, valueOf(text.inputs.grade), alertOf()]).toEqual([true, "2", text.notSavedChanged]);
    expect(buttonOf(text.saveChanges).disabled).toBe(true);
    // Enter in the field does not get past the button either.
    rowsOf(lastModal())[0]!.setting.controlEl.all().find((e) => e.tag === "input")!.fire("keydown", { key: "Enter" });
    await settle();
    expect(t.disk.files.get(ENTRIES)).toBe(theirs);
  });

  it("saves once when the button is pressed twice", async () => {
    const t = await openGradesView();
    await createList(t, "Ausflug");
    const button = buttonOf(lists.form.create);
    button.fire("click");
    button.fire("click");
    await settle();
    expect(listFiles(t)).toHaveLength(1);
  });

  it("keeps the preview of a class import open", async () => {
    await openGradesView();
    const modal = new ImportModal({} as never, "AX23", { members: [], people: new Map() }, (d) => d, async () => {
      throw new NotSavedError(true);
    });
    modal.open();
    const raw = modal as unknown as { plan: object; apply: { setDisabled(v: boolean): void; buttonEl: FakeEl } };
    raw.plan = {};
    raw.apply.setDisabled(false);
    raw.apply.buttonEl.fire("click");
    await settle();
    expect([(modal as unknown as FakeModal).isOpen, alertOf(), raw.apply.buttonEl.disabled]).toEqual([true, text.notSaved, false]);
  });
});
