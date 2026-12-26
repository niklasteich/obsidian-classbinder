import { describe, expect, it } from "vitest";
import {
  checklistSchema,
  editChecklist,
  columnTotals,
  excludePerson,
  formatAmount,
  hasRemarks,
  newChecklist,
  newListId,
  parseAmount,
  participantsOf,
  progressOf,
  removedTicks,
  setRemark,
  toggleDone,
  type Checklist,
} from "../../plugin/src/lists.js";

// Made-up class: five students, one left in November, one joins in December.
const members = [
  { studentId: "AB123", from: "2026-08-01" },
  { studentId: "CD456", from: "2026-08-01" },
  { studentId: "EF789", from: "2026-08-01", to: "2026-11-15" },
  { studentId: "GH012", from: "2026-08-01" },
  { studentId: "IJ345", from: "2026-12-03" },
  { studentId: "KL678", from: "2027-01-10" },
];
const today = "2026-12-20";

const money: Checklist = newChecklist({
  id: "lmoney1",
  name: "Ausflug",
  className: "AX23",
  columns: [{ id: "c1", name: "Betrag", amountCents: 1500 }],
});

describe("plugin: checklists", () => {
  it("makes ids that are valid and different", () => {
    const [a, b] = [newListId(1_800_000_000_000, 0.123456), newListId(1_800_000_000_001, 0.654321)];
    expect(a).not.toBe(b);
    expect(checklistSchema.safeParse({ ...money, id: a }).success).toBe(true);
  });

  it("starts with everybody open: the class, minus those left out, minus those who left or have not yet joined", () => {
    const list = { ...money, excluded: ["GH012"] };
    expect(participantsOf(list, members, today).map((p) => p.studentId)).toEqual(["AB123", "CD456", "IJ345"]);
  });

  it("shows a student who left, marked, only when something was entered for them", () => {
    expect(participantsOf(money, members, today).some((p) => p.studentId === "EF789")).toBe(false);
    const entered = toggleDone(money, "EF789", "c1");
    expect(participantsOf(entered, members, today).find((p) => p.studentId === "EF789")).toEqual({ studentId: "EF789", isCurrent: false });
    const remark = setRemark(money, "EF789", "zahlt nicht mehr");
    expect(participantsOf(remark, members, today).some((p) => p.studentId === "EF789")).toBe(true);
  });

  it("lists a student who joined later as open at once", () => {
    const list = toggleDone(money, "AB123", "c1");
    const progress = progressOf(list, participantsOf(list, members, today));
    expect(progress).toMatchObject({ total: 4, done: 1, open: 3 });
  });

  it("does not count a student who left as open, but counts the work already done for the sums", () => {
    let list = toggleDone(money, "EF789", "c1");
    list = toggleDone(list, "AB123", "c1");
    const progress = progressOf(list, participantsOf(list, members, today));
    expect(progress.open).toBe(3);
    expect(progress.done).toBe(1);
  });

  it("is done for a student only when every column is ticked, and toggles back", () => {
    const two = editChecklist(money, { name: "Ausflug", hasRemarks: false, columns: [{ id: "c1", name: "Anmeldung" }, { id: "c2", name: "Geld" }], excluded: [] });
    const once = toggleDone(two, "AB123", "c1");
    expect(progressOf(once, participantsOf(once, members, today)).done).toBe(0);
    const both = toggleDone(once, "AB123", "c2");
    expect(progressOf(both, participantsOf(both, members, today)).done).toBe(1);
    expect(toggleDone(toggleDone(both, "AB123", "c2"), "AB123", "c1").done).toEqual({});
  });

  it("adds the amounts in whole cents, never in fractions", () => {
    const list = { ...money, columns: [{ id: "c1", name: "Betrag", amountCents: 1999 }] };
    const ticked = toggleDone(toggleDone(list, "AB123", "c1"), "CD456", "c1");
    const progress = progressOf(ticked, participantsOf(ticked, members, today));
    expect(progress.cents).toEqual({ done: 3998, total: 7996 });
  });

  it("has no sums without an amount", () => {
    const plain = editChecklist(money, { name: "x", hasRemarks: false, columns: [{ id: "c1", name: "Zettel" }], excluded: [] });
    expect(progressOf(plain, participantsOf(plain, members, today)).cents).toBeNull();
  });

  it("names the ticks that a removed column takes with it, and removes them", () => {
    const two = editChecklist(money, { name: "Ausflug", hasRemarks: false, columns: [{ id: "c1", name: "Anmeldung" }, { id: "c2", name: "Geld" }], excluded: [] });
    const ticked = toggleDone(toggleDone(two, "AB123", "c2"), "CD456", "c2");
    const edit = { name: "Ausflug", hasRemarks: false, columns: [{ id: "c1", name: "Anmeldung" }], excluded: [] };
    expect(removedTicks(ticked, edit)).toEqual([{ name: "Geld", count: 2 }]);
    expect(editChecklist(ticked, edit).done).toEqual({});
  });

  it("keeps a remark short and drops an empty one", () => {
    expect(setRemark(money, "AB123", "  kommt später  ").remarks).toEqual({ AB123: "kommt später" });
    expect(setRemark(setRemark(money, "AB123", "x"), "AB123", "  ").remarks).toEqual({});
    expect(setRemark(money, "AB123", "x".repeat(500)).remarks.AB123).toHaveLength(200);
  });

  it("holds only codes, never names, and refuses data that does not fit", () => {
    const file = JSON.stringify(money);
    expect(file).not.toMatch(/Beispiel/);
    expect(checklistSchema.safeParse({ ...money, columns: [] }).success).toBe(false);
    expect(checklistSchema.safeParse({ ...money, excluded: ["Anna"] }).success).toBe(false);
    expect(checklistSchema.safeParse({ ...money, done: { AB123: "c1" } }).success).toBe(false);
  });
});

describe("plugin: totals, removing a person and remarks", () => {
  const two = editChecklist(money, { name: "Ausflug", hasRemarks: false, columns: [{ id: "c1", name: "Zettel" }, { id: "c2", name: "Geld", amountCents: 1500 }], excluded: [] });

  it("counts per column over the people now in the class, with the money", () => {
    let list = toggleDone(toggleDone(two, "AB123", "c1"), "AB123", "c2");
    list = toggleDone(list, "CD456", "c1");
    list = toggleDone(list, "EF789", "c2");
    const totals = columnTotals(list, participantsOf(list, members, today));
    expect(totals).toEqual([
      { columnId: "c1", done: 2, total: 4, cents: null },
      { columnId: "c2", done: 1, total: 4, cents: { done: 1500, total: 6000 } },
    ]);
  });

  it("takes a person off the list without losing the ticks; editing puts the person back", () => {
    const ticked = toggleDone(two, "AB123", "c1");
    const off = excludePerson(ticked, "AB123");
    expect(participantsOf(off, members, today).map((p) => p.studentId)).not.toContain("AB123");
    expect(off.done).toEqual({ AB123: ["c1"] });
    const back = editChecklist(off, { name: "Ausflug", hasRemarks: false, columns: off.columns, excluded: [] });
    expect(participantsOf(back, members, today).map((p) => p.studentId)).toContain("AB123");
    expect(progressOf(back, participantsOf(back, members, today)).done).toBe(0);
  });

  it("shows remarks only when switched on; a list with remarks and no choice counts as on", () => {
    expect(hasRemarks(two)).toBe(false);
    expect(hasRemarks({ ...two, hasRemarks: undefined, remarks: { AB123: "x" } })).toBe(true);
    expect(hasRemarks({ ...two, hasRemarks: undefined })).toBe(false);
    expect(hasRemarks({ ...two, hasRemarks: false, remarks: { AB123: "x" } })).toBe(false);
    expect(editChecklist(setRemark(two, "AB123", "x"), { name: "a", hasRemarks: false, columns: two.columns, excluded: [] }).remarks).toEqual({ AB123: "x" });
  });

  it("reads old files with a school year and writes none", () => {
    expect(checklistSchema.safeParse({ ...two, year: "2026-27" }).success).toBe(true);
    expect("year" in editChecklist({ ...two, year: "2026-27" }, { name: "a", hasRemarks: false, columns: two.columns, excluded: [] })).toBe(false);
  });
});

describe("plugin: amounts", () => {
  it("reads euros with a comma or a point as whole cents, and nothing else", () => {
    expect(parseAmount("15")).toBe(1500);
    expect(parseAmount("12,50")).toBe(1250);
    expect(parseAmount(" 12.5 ")).toBe(1250);
    expect(parseAmount("0,10")).toBe(10);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("12,505")).toBeNull();
    expect(parseAmount("-3")).toBeNull();
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });

  it("shows euros in the language: whole amounts without cents", () => {
    expect(formatAmount(27000, "de-DE").replace(/\s/g, " ")).toBe("270 €");
    expect(formatAmount(1250, "de-DE").replace(/\s/g, " ")).toBe("12,50 €");
    expect(formatAmount(1250, "en-GB")).toBe("€12.50");
  });
});
