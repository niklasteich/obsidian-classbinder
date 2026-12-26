import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { ListFormModal } from "../../plugin/src/list-form.js";
import { editChecklist, newChecklist, setRemark, toggleDone } from "../../plugin/src/lists.js";
import { FakeModal, installGlobals, rowsOf } from "../support/fake-ui.js";

const t = messages.plugin.lists.form;
const people = [["AB123", "Person 1"], ["CD456", "Person 2"], ["EF789", "Person 3"]] as const;

beforeEach(() => {
  installGlobals();
  FakeModal.opened.length = 0;
});

function open(onSubmit: (edit: unknown) => Promise<string | null>): FakeModal {
  new ListFormModal({} as never, { list: null, people, excluded: new Set(), onSubmit }).open();
  return FakeModal.opened[FakeModal.opened.length - 1]!;
}

const type = (el: { value: string; fire: (n: string) => void }, value: string) => {
  el.value = value;
  el.fire("input");
};

describe("plugin: the dialog of a list", () => {
  it("creates a list from a name, a column with an amount and a person left out", async () => {
    const edits: unknown[] = [];
    const modal = open(async (edit) => (edits.push(edit), null));
    const rows = rowsOf(modal);
    type(rows.find((r) => r.label === t.name)!.setting.controlEl.all().find((e) => e.tag === "input")!, "Ausflug");
    const inputs = modal.contentEl.all().filter((e) => e.tag === "input" && e.type === "text");
    const column = inputs.find((e) => e.attrs["aria-label"] === t.columnName(1))!;
    type(column, "Geld");
    type(inputs.find((e) => e.classes.has("classbinder-list-amount"))!, "12,50");
    modal.contentEl.all().filter((e) => e.tag === "input" && e.type === "checkbox")[3]!.checked = false;
    modal.contentEl.all().filter((e) => e.tag === "input" && e.type === "checkbox")[3]!.fire("change");
    const create = modal.contentEl.all().find((e) => e.tag === "button" && e.textContent === t.create)!;
    create.listeners.get("click")![0]!({});
    await Promise.resolve();
    await Promise.resolve();
    expect(edits).toEqual([{ name: "Ausflug", hasRemarks: false, columns: [{ id: "c1", name: "Geld", amountCents: 1250 }], excluded: ["EF789"] }]);
  });

  it("says what is missing and does not save", async () => {
    const edits: unknown[] = [];
    const modal = open(async (edit) => (edits.push(edit), null));
    modal.contentEl.all().find((e) => e.tag === "button" && e.textContent === t.create)!.listeners.get("click")![0]!({});
    await Promise.resolve();
    expect(edits).toEqual([]);
    expect(modal.contentEl.all().find((e) => e.attrs.role === "alert")!.textContent).toBe(t.nameEmpty);
  });

  describe("as a copy of a list", () => {
    const original = setRemark(toggleDone({ ...newChecklist({ id: "lorig0001", name: "Ausflug", className: "AX23", columns: [{ id: "c7", name: "Zettel" }, { id: "c9", name: "Geld", amountCents: 1250 }] }), due: "2026-12-01", isArchived: true }, "AB123", "c7"), "AB123", "Montag");
    const withRemarks = editChecklist(original, { name: "Ausflug", hasRemarks: true, columns: original.columns, excluded: [] });
    const classes = { names: ["AX23", "BY25"], selected: "AX23", peopleOf: (name: string) => (name === "AX23" ? people : ([["GH012", "Person 4"], ["IJ345", "Person 5"]] as const)) };
    const openCopy = (template = withRemarks, onSubmit: (edit: unknown, old: unknown, className?: string) => Promise<string | null> = async () => null) => {
      new ListFormModal({} as never, { list: null, template, people, excluded: new Set(), classes, onSubmit }).open();
      return FakeModal.opened[FakeModal.opened.length - 1]!;
    };
    const checkboxes = (modal: FakeModal) => modal.contentEl.all().filter((e) => e.tag === "input" && e.type === "checkbox");
    const click = (modal: FakeModal, label: string) => {
      modal.contentEl.all().find((e) => e.tag === "button" && e.textContent === label)!.listeners.get("click")![0]!({});
    };

    it("is filled with the name, the columns with their amounts and the remark setting, but not the due date", () => {
      const modal = openCopy();
      expect(modal.titleText).toBe(t.copyTitle);
      const rows = rowsOf(modal);
      expect(rows.find((r) => r.label === t.name)!.setting.controlEl.all().find((e) => e.tag === "input")!.value).toBe("Ausflug");
      expect(rows.find((r) => r.label === t.due)!.setting.controlEl.all().find((e) => e.tag === "input")!.value).toBe("");
      const inputs = modal.contentEl.all().filter((e) => e.tag === "input" && e.type === "text");
      expect(inputs.filter((e) => e.classes.has("classbinder-list-amount")).map((e) => e.value)).toEqual(["", "12,50"]);
      expect(checkboxes(modal)[0]!.checked).toBe(true);
    });

    it("hands over a list of its own: new column ids, no ticks, nothing of the old due date, remarks or archive status", async () => {
      const calls: unknown[][] = [];
      const modal = openCopy(withRemarks, async (...args) => (calls.push(args), null));
      click(modal, t.create);
      await Promise.resolve();
      await Promise.resolve();
      expect(calls).toHaveLength(1);
      const [edit, old, className] = calls[0]!;
      expect(edit).toEqual({ name: "Ausflug", hasRemarks: true, columns: [{ id: "c1", name: "Zettel" }, { id: "c2", name: "Geld", amountCents: 1250 }], excluded: [] });
      expect(old).toBeNull();
      expect(className).toBe("AX23");
    });

    it("offers the classes, starts with the class of the original and shows the people of the class that is chosen", async () => {
      const calls: unknown[][] = [];
      const modal = openCopy(withRemarks, async (...args) => (calls.push(args), null));
      const select = modal.contentEl.all().find((e) => e.tag === "select")!;
      expect(select.value).toBe("AX23");
      expect(checkboxes(modal)).toHaveLength(3 + 1);
      select.value = "BY25";
      select.fire("change");
      expect(checkboxes(modal).slice(1)).toHaveLength(2);
      expect(modal.contentEl.all().map((e) => e.textContent)).toContain("Person 5");
      click(modal, t.create);
      await Promise.resolve();
      await Promise.resolve();
      expect(calls[0]![2]).toBe("BY25");
      expect((calls[0]![0] as { excluded: string[] }).excluded).toEqual([]);
    });

    it("saves nothing before Create, and nothing at all on Cancel", () => {
      const calls: unknown[] = [];
      const modal = openCopy(withRemarks, async (...args) => (calls.push(args), null));
      click(modal, messages.plugin.cancel);
      expect(calls).toEqual([]);
      expect(modal.isOpen).toBe(false);
    });
  });
});
