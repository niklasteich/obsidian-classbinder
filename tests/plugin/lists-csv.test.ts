import { describe, expect, it } from "vitest";
import { listCsv } from "../../plugin/src/lists-csv.js";
import { editChecklist, newChecklist, setRemark, toggleDone } from "../../plugin/src/lists.js";

const base = newChecklist({ id: "lcsv00001", name: "Ausflug", className: "AX23", columns: [{ id: "c1", name: "Zettel" }, { id: "c2", name: "Geld", amountCents: 1250 }] });
const people = [
  { studentId: "AB123", label: "Testperson 01", isCurrent: true },
  { studentId: "CD456", label: "Testperson 02", isCurrent: false },
];
const lines = (csv: string) => csv.replace(/^\uFEFF/, "").trimEnd().split("\r\n");

describe("plugin: exporting a list as CSV", () => {
  it("starts with the byte order mark for Excel, uses semicolons and a line break of two characters", () => {
    const csv = listCsv({ list: base, people, showNames: true, language: "de" });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(lines(csv)[0]).toBe("Name;Kürzel;Zettel;Geld;Geld (Betrag)");
  });

  it("has ja or nein per column and the amount only where it is ticked", () => {
    const list = toggleDone(toggleDone(base, "AB123", "c1"), "AB123", "c2");
    expect(lines(listCsv({ list, people, showNames: true, language: "de" })).slice(1)).toEqual([
      "Testperson 01;AB123;ja;ja;12,50",
      "Testperson 02;CD456;nein;nein;",
    ]);
  });

  it("uses a decimal point in English", () => {
    const list = toggleDone(base, "AB123", "c2");
    expect(lines(listCsv({ list, people, showNames: true, language: "en" }))).toContain("Testperson 01;AB123;nein;ja;12.50");
  });

  it("has no name column while names are hidden", () => {
    const rows = lines(listCsv({ list: base, people, showNames: false, language: "de" }));
    expect(rows[0]).toBe("Kürzel;Zettel;Geld;Geld (Betrag)");
    expect(rows.join("\n")).not.toContain("Testperson");
  });

  it("has the remark column only when remarks are on, and quotes what needs it", () => {
    const withRemark = setRemark(base, "AB123", 'sagt "später"; Zettel fehlt');
    expect(lines(listCsv({ list: withRemark, people, showNames: true, language: "de" }))[0]).toBe("Name;Kürzel;Zettel;Geld;Geld (Betrag);Bemerkung");
    expect(lines(listCsv({ list: withRemark, people, showNames: true, language: "de" }))[1]).toBe('Testperson 01;AB123;nein;nein;;"sagt ""später""; Zettel fehlt"');
    const off = editChecklist(withRemark, { name: "x", hasRemarks: false, columns: withRemark.columns, excluded: [] });
    expect(lines(listCsv({ list: off, people, showNames: true, language: "de" }))[0]).not.toContain("Bemerkung");
  });

  it("keeps a spreadsheet from running a field as a formula", () => {
    const list = editChecklist(setRemark(base, "AB123", "=1+1"), { name: "x", hasRemarks: true, columns: base.columns, excluded: [] });
    const row = lines(listCsv({ list, people: [{ studentId: "AB123", label: "+cmd", isCurrent: true }], showNames: true, language: "de" }))[1]!;
    expect(row.startsWith("'+cmd;")).toBe(true);
    expect(row.endsWith(";'=1+1")).toBe(true);
    expect(lines(listCsv({ list: setRemark(list, "AB123", "@x"), people, showNames: true, language: "de" }))[1]).toContain(";'@x");
    expect(lines(listCsv({ list: setRemark(list, "AB123", "-5"), people, showNames: true, language: "de" }))[1]).toContain(";'-5");
  });
});
