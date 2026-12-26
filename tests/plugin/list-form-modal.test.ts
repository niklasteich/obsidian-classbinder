import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { ListFormModal } from "../../plugin/src/list-form.js";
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
    modal.contentEl.all().filter((e) => e.tag === "input" && e.type === "checkbox")[2]!.checked = false;
    modal.contentEl.all().filter((e) => e.tag === "input" && e.type === "checkbox")[2]!.fire("change");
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
});
