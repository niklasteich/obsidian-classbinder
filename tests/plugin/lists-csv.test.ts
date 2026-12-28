import { choices } from "../support/form-choices.js";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { csvFileName, csvPeople, listCsv, REMARK, type CsvInput } from "../../plugin/src/lists-csv.js";
import { csvFields, csvInputOf } from "../../plugin/src/lists-csv-dialog.js";
import { editChecklist, hasRemarks, newChecklist, setRemark, toggleDone } from "../../plugin/src/lists.js";

const base = newChecklist({ id: "lcsv00001", name: "Ausflug", className: "AX23", columns: [{ id: "c1", name: "Zettel" }, { id: "c2", name: "Geld", amountCents: 1250 }] });
const people = [
  { studentId: "AB123", label: "Testperson 01", isCurrent: true },
  { studentId: "CD456", label: "Testperson 02", isCurrent: false },
];
/** Everything: names and codes, every column and the remark where there is one, all rows. */
const all = (over: Partial<CsvInput> & Pick<CsvInput, "list">): CsvInput => ({
  people,
  hasNames: true,
  persons: "both",
  columns: [...over.list.columns.map((c) => c.id), ...(hasRemarks(over.list) ? [REMARK] : [])],
  rows: "all",
  language: "de",
  ...over,
});
const lines = (csv: string) => csv.replace(/^\uFEFF/, "").trimEnd().split("\r\n");

describe("plugin: exporting a list as CSV", () => {
  it("starts with the byte order mark for Excel, uses semicolons and a line break of two characters", () => {
    const csv = listCsv(all({ list: base, language: "de" }));
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(lines(csv)[0]).toBe("Name;Kürzel;Zettel;Geld;Geld (Betrag)");
  });

  it("has ja or nein per column and the amount only where it is ticked", () => {
    const list = toggleDone(toggleDone(base, "AB123", "c1"), "AB123", "c2");
    expect(lines(listCsv(all({ list }))).slice(1)).toEqual([
      "Testperson 01;AB123;ja;ja;12,50",
      "Testperson 02;CD456;nein;nein;",
    ]);
  });

  it("uses a decimal point in English", () => {
    const list = toggleDone(base, "AB123", "c2");
    expect(lines(listCsv(all({ list, language: "en" })))).toContain("Testperson 01;AB123;nein;ja;12.50");
  });

  it("has no name column while names are hidden", () => {
    const rows = lines(listCsv(all({ list: base, hasNames: false })));
    expect(rows[0]).toBe("Kürzel;Zettel;Geld;Geld (Betrag)");
    expect(rows.join("\n")).not.toContain("Testperson");
  });

  it("has the remark column only when remarks are on, and quotes what needs it", () => {
    const withRemark = setRemark(base, "AB123", 'sagt "später"; Zettel fehlt');
    expect(lines(listCsv(all({ list: withRemark, language: "de" })))[0]).toBe("Name;Kürzel;Zettel;Geld;Geld (Betrag);Bemerkung");
    expect(lines(listCsv(all({ list: withRemark, language: "de" })))[1]).toBe('Testperson 01;AB123;nein;nein;;"sagt ""später""; Zettel fehlt"');
    const off = editChecklist(withRemark, { name: "x", hasRemarks: false, columns: withRemark.columns, excluded: [] });
    expect(lines(listCsv(all({ list: off, language: "de" })))[0]).not.toContain("Bemerkung");
  });

  it("keeps a spreadsheet from running a field as a formula", () => {
    const list = editChecklist(setRemark(base, "AB123", "=1+1"), { name: "x", hasRemarks: true, columns: base.columns, excluded: [] });
    const row = lines(listCsv(all({ list, people: [{ studentId: "AB123", label: "+cmd", isCurrent: true }] })))[1]!;
    expect(row.startsWith("'+cmd;")).toBe(true);
    expect(row.endsWith(";'=1+1")).toBe(true);
    expect(lines(listCsv(all({ list: setRemark(list, "AB123", "@x") })))[1]).toContain(";'@x");
    expect(lines(listCsv(all({ list: setRemark(list, "AB123", "-5") })))[1]).toContain(";'-5");
  });

  it("writes name and code as separate columns, only one of them, or the code alone while there are no names", () => {
    expect(lines(listCsv(all({ list: base, persons: "name" })))[0]).toBe("Name;Zettel;Geld;Geld (Betrag)");
    expect(lines(listCsv(all({ list: base, persons: "code" })))[0]).toBe("Kürzel;Zettel;Geld;Geld (Betrag)");
    expect(lines(listCsv(all({ list: base, hasNames: false, persons: "both" })))[0]).toBe("Kürzel;Zettel;Geld;Geld (Betrag)");
    expect(lines(listCsv(all({ list: base, hasNames: false, persons: "name" })))[1]).toBe("AB123;nein;nein;");
  });

  it("writes only the chosen columns, an amount column only with its column, and may leave out all of them", () => {
    expect(lines(listCsv(all({ list: base, columns: ["c1"] })))[0]).toBe("Name;Kürzel;Zettel");
    expect(lines(listCsv(all({ list: base, columns: ["c2"] })))[0]).toBe("Name;Kürzel;Geld;Geld (Betrag)");
    expect(lines(listCsv(all({ list: base, columns: [] })))).toEqual(["Name;Kürzel", "Testperson 01;AB123", "Testperson 02;CD456"]);
  });

  it("writes the remark only when it is chosen", () => {
    const list = editChecklist(setRemark(base, "AB123", "Zettel fehlt"), { name: "x", hasRemarks: true, columns: base.columns, excluded: [] });
    expect(lines(listCsv(all({ list, columns: ["c1"] })))[1]).toBe("Testperson 01;AB123;nein");
    expect(lines(listCsv(all({ list, columns: ["c1", REMARK] })))[1]).toBe("Testperson 01;AB123;nein;Zettel fehlt");
  });

  it("takes as open whoever lacks a tick in one of the CHOSEN columns, and as done whoever has all of them", () => {
    const list = toggleDone(toggleDone(base, "AB123", "c1"), "CD456", "c2");
    const current = people.map((p) => ({ ...p, isCurrent: true }));
    const ids = (rows: "open" | "done", columns: string[]) => csvPeople(all({ list, people: current, rows, columns })).map((p) => p.studentId);
    expect(ids("open", ["c1", "c2"])).toEqual(["AB123", "CD456"]);
    expect(ids("done", ["c1", "c2"])).toEqual([]);
    expect(ids("open", ["c1"])).toEqual(["CD456"]);
    expect(ids("done", ["c1"])).toEqual(["AB123"]);
    expect(ids("done", ["c2"])).toEqual(["CD456"]);
    expect(ids("open", [])).toEqual([]);
    // Somebody who left the class is not open, as on the list itself, but is done when every chosen column is ticked.
    const left = [...current, { studentId: "EF789", label: "Testperson 03", isCurrent: false }];
    const leftList = toggleDone(toggleDone(list, "EF789", "c1"), "EF789", "c2");
    const idsOf = (rows: "open" | "done") => csvPeople(all({ list: leftList, people: left, rows, columns: ["c1", "c2"] })).map((p) => p.studentId);
    expect(idsOf("open")).toEqual(["AB123", "CD456"]);
    expect(idsOf("done")).toEqual(["EF789"]);
    expect(csvPeople(all({ list, people: left, rows: "open", columns: ["c1", "c2"] })).map((p) => p.studentId)).toEqual(["AB123", "CD456"]);
    expect(ids("done", [])).toEqual(["AB123", "CD456"]);
    expect(lines(listCsv(all({ list, rows: "done", columns: ["c1"] })))).toHaveLength(2);
  });
});

describe("plugin: the proposed name of the CSV file", () => {
  it("is the name of the list and the local day, with nothing in it a file system refuses", () => {
    expect(csvFileName("Ausflug Berlin", "2026-12-26")).toBe("Ausflug Berlin 2026-12-26.csv");
    expect(csvFileName('Geld: 1/2 "Fahrt"?', "2027-01-05")).toBe("Geld- 1-2 -Fahrt-- 2027-01-05.csv");
  });
});

describe("plugin: the save dialog of the CSV export", () => {
  it("proposes the name with the local day of today", () => {
    expect(readFileSync("plugin/src/lists-csv-dialog.ts", "utf8")).toContain("defaultPath: csvFileName(list.name, today())");
  });
});

describe("plugin: the dialog of the CSV export", () => {
  const remembered = { persons: "both" as const, rows: "all" as const };
  const valueOf = (fields: ReturnType<typeof csvFields>, key: string) => fields.find((f) => f.key === key)!;

  it("starts with every column ticked, and with the people and rows chosen last", () => {
    const fields = csvFields(base, people, true, { persons: "name", rows: "open" });
    expect(valueOf(fields, "columns").value).toBe("c1\nc2");
    expect(valueOf(fields, "persons").value).toBe("name");
    expect(valueOf(fields, "rows").value).toBe("open");
    expect(choices(valueOf(fields, "persons")).map(([v]) => v)).toEqual(["both", "name", "code"]);
  });

  it("offers the remark only for a list that has remarks", () => {
    expect(choices(valueOf(csvFields(base, people, true, remembered), "columns")).map(([v]) => v)).toEqual(["c1", "c2"]);
    const withRemarks = editChecklist(base, { name: "x", hasRemarks: true, columns: base.columns, excluded: [] });
    expect(choices(valueOf(csvFields(withRemarks, people, true, remembered), "columns")).map(([v]) => v)).toEqual(["c1", "c2", REMARK]);
  });

  it("offers only the code while there are no names, whatever was chosen last", () => {
    const fields = csvFields(base, people, false, { persons: "name", rows: "all" });
    expect(choices(valueOf(fields, "persons")).map(([v]) => v)).toEqual(["code"]);
    expect(valueOf(fields, "persons").value).toBe("code");
    expect(valueOf(fields, "persons").description).toBeTruthy();
  });

  it("says how many people and columns the file gets, and that there is nothing to export", () => {
    const summary = valueOf(csvFields(base, people, true, remembered), "summary").description as (value: (key: string) => string) => string;
    const reader = (over: Record<string, string>) => (key: string) => ({ persons: "both", columns: "c1\nc2", rows: "all", ...over })[key] ?? "";
    expect(summary(reader({}))).toBe("2 Personen, 2 Spalten");
    expect(summary(reader({ columns: "c1" }))).toBe("2 Personen, 1 Spalte");
    expect(summary(reader({ rows: "done" }))).toMatch(/keine Zeile/);
  });

  it("reads the values into the input of the file; anything unknown means the code only and all rows", () => {
    const input = csvInputOf(base, people, true, { persons: "name", columns: "c2", rows: "done" }, "de");
    expect(input).toMatchObject({ persons: "name", columns: ["c2"], rows: "done" });
    expect(csvInputOf(base, people, true, { persons: "x", columns: "", rows: "y" }, "de")).toMatchObject({ persons: "code", columns: [], rows: "all" });
  });
});
