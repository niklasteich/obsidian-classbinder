import { describe, expect, it } from "vitest";
import { checkListForm, type ListFormInput } from "../../plugin/src/list-form-check.js";
import { newChecklist } from "../../plugin/src/lists.js";

const input = (over: Partial<ListFormInput> = {}): ListFormInput => ({
  name: "  Ausflug ",
  hasRemarks: false,
  due: "",
  columns: [{ name: "Zettel", amount: "" }, { name: "Geld", amount: "12,50" }],
  chosen: ["AB123", "CD456"],
  everybody: ["AB123", "CD456", "EF789"],
  ...over,
});

describe("plugin: the form of a list", () => {
  it("makes the edit: trimmed name, whole cents, those not chosen are left out", () => {
    const result = checkListForm(input(), null);
    expect(result).toEqual({ name: "Ausflug", hasRemarks: false, columns: [{ id: "c1", name: "Zettel" }, { id: "c2", name: "Geld", amountCents: 1250 }], excluded: ["EF789"] });
  });

  it("takes a due day, or none, and refuses what is not a day", () => {
    expect(checkListForm(input({ due: "2027-01-15" }), null)).toMatchObject({ due: "2027-01-15" });
    expect("due" in (checkListForm(input({ due: " " }), null) as object)).toBe(false);
    expect(checkListForm(input({ due: "15.01.2027" }), null)).toHaveProperty("problem");
  });

  it("keeps the ids of columns that stay, and gives new ones that are free", () => {
    const old = newChecklist({ id: "lform0001", name: "x", className: "AX23", columns: [{ id: "c1", name: "A" }, { id: "c3", name: "B" }] });
    const result = checkListForm(input({ columns: [{ id: "c3", name: "B", amount: "" }, { name: "Neu", amount: "" }] }), old);
    expect(result).toMatchObject({ columns: [{ id: "c3", name: "B" }, { id: "c2", name: "Neu" }] });
  });

  it("keeps those left out earlier who are not in the form's list", () => {
    const old = { ...newChecklist({ id: "lform0001", name: "x", className: "AX23", columns: [{ id: "c1", name: "A" }] }), excluded: ["ZZ999"] };
    expect(checkListForm(input(), old)).toMatchObject({ excluded: ["EF789", "ZZ999"] });
  });

  it("says what is wrong, in the words of the dialog", () => {
    expect(checkListForm(input({ name: " " }), null)).toEqual({ problem: expect.stringMatching(/Namen/) });
    expect(checkListForm(input({ columns: [{ name: "", amount: "" }] }), null)).toEqual({ problem: expect.stringMatching(/Spalte/) });
    expect(checkListForm(input({ columns: [{ name: "Geld", amount: "12,505" }] }), null)).toEqual({ problem: expect.stringMatching(/Geld/) });
    expect(checkListForm(input({ columns: [] }), null)).toEqual({ problem: expect.stringMatching(/Spalte/) });
  });
});
