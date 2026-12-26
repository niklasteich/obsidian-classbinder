import { describe, expect, it } from "vitest";
import { decodeCsv, parseCsvTable } from "../../plugin/src/csv.js";
import { guessColumns, nameKeys, planResults, type PlanStudent } from "../../plugin/src/results-import.js";

// Made-up people of a made-up class.
const people: PlanStudent[] = [
  { studentId: "AB123", names: nameKeys({ firstName: "Anna", lastName: "Beispiel" }), allowsDecimals: true },
  { studentId: "CD456", names: nameKeys({ firstName: "Ben Karl", lastName: "Muster" }), allowsDecimals: true },
  { studentId: "EF789", names: nameKeys({ firstName: "Cem", lastName: "Größe" }), allowsDecimals: true },
  { studentId: "GH012", names: nameKeys({ firstName: "Dana", lastName: "Probe" }), allowsDecimals: true },
  { studentId: "IJ345", names: nameKeys({ firstName: "Dana", lastName: "Probe" }), allowsDecimals: true },
];
const points = { scale: "points" as const, max: 50 };
const table = (...lines: string[]) => parseCsvTable(["Kürzel;Wert", ...lines].join("\n"));
const plan = (lines: string[], setup: Parameters<typeof planResults>[0]["setup"] = points, extra: Partial<Parameters<typeof planResults>[0]> = {}) =>
  planResults({ table: table(...lines), columns: { who: 0, value: 1 }, setup, students: people, existing: new Map(), assignments: new Map(), ...extra });

describe("plugin: reading a results file", () => {
  it("reads semicolons, tabs and commas, quotes, CRLF and a byte order mark; empty lines are dropped", () => {
    expect(parseCsvTable("\uFEFFKürzel;Wert\r\nAB123;38\r\n\r\nCD456;41\r\n").rows).toEqual([["AB123", "38"], ["CD456", "41"]]);
    expect(parseCsvTable("Kürzel\tWert\nAB123\t38").rows).toEqual([["AB123", "38"]]);
    expect(parseCsvTable('Name,Wert\n"Muster, Ben",2').rows).toEqual([["Muster, Ben", "2"]]);
  });

  it("decodes UTF-8 and falls back to Windows-1252", () => {
    expect(decodeCsv(new TextEncoder().encode("Größe").buffer)).toBe("Größe");
    expect(decodeCsv(new Uint8Array([0x47, 0x72, 0xf6, 0xdf, 0x65]).buffer)).toBe("Größe");
  });

  it("finds the columns by their names, and falls back to the first two", () => {
    expect(guessColumns(["Punkte", "Nachname", "Notiz", "Kürzel"])).toEqual({ who: 3, value: 0 });
    expect(guessColumns(["Name", "Ergebnis"])).toEqual({ who: 0, value: 1 });
    // With a code column and a name column the code is preselected, in either order and with German or English headers.
    expect(guessColumns(["Name", "Kürzel", "Punkte"])).toEqual({ who: 1, value: 2 });
    expect(guessColumns(["Kürzel", "Name", "Punkte"])).toEqual({ who: 0, value: 2 });
    expect(guessColumns(["Student", "Points", "Code"])).toEqual({ who: 2, value: 1 });
    expect(guessColumns(["Result", "Name", "ID"])).toEqual({ who: 2, value: 0 });
    expect(guessColumns(["A", "B", "C"])).toEqual({ who: 0, value: 1 });
  });
});

describe("plugin: planning the results from a file", () => {
  it("matches the code exactly (any letter case) and fills the value", () => {
    const result = plan(["AB123;38", "cd456;41,5"]);
    expect([...result.fill]).toEqual([["AB123", "38"], ["CD456", "41,5"]]);
    expect(result).toMatchObject({ total: 5, taken: 2, unmatched: [], invalid: [], conflicts: [] });
  });

  it("matches a name written 'Last, First' or 'First Last' when exactly one student has it", () => {
    const result = plan(["Beispiel, Anna;12", "ben karl muster;13", "Größe, Cem;14"]);
    expect([...result.fill].map(([id]) => id)).toEqual(["AB123", "CD456", "EF789"]);
  });

  it("never guesses: an unknown or ambiguous name goes to the unmatched ones", () => {
    const result = plan(["Dana Probe;20", "Nobody Known;21"]);
    expect(result.fill.size).toBe(0);
    expect(result.unmatched).toEqual([
      { line: 2, who: "Dana Probe", raw: "20", problem: "ambiguous", candidates: ["GH012", "IJ345"] },
      { line: 3, who: "Nobody Known", raw: "21", problem: "unknown", candidates: [] },
    ]);
  });

  it("puts every line of a student who appears twice among the unmatched ones", () => {
    const result = plan(["AB123;38", "Anna Beispiel;40"]);
    expect(result.fill.size).toBe(0);
    expect(result.unmatched.map((u) => [u.line, u.problem])).toEqual([[2, "duplicate"], [3, "duplicate"]]);
  });

  it("takes a line the teacher assigned, and leaves one the teacher left out", () => {
    const base = ["Dana Probe;20", "Nobody Known;21"];
    const result = plan(base, points, { assignments: new Map([[2, "IJ345"], [3, null]]) });
    expect([...result.fill]).toEqual([["IJ345", "20"]]);
    expect(result.unmatched).toEqual([]);
  });

  it("reads E as excused, in either case, and leaves an empty value empty", () => {
    const result = plan(["AB123;E", "CD456;e", "EF789;"]);
    expect([...result.fill]).toEqual([["AB123", "excused"], ["CD456", "excused"]]);
    expect(result.blank).toEqual(["EF789"]);
  });

  it("keeps a value that is too high or invalid out of the table and says what the file had", () => {
    const result = plan(["AB123;58", "CD456;abc", "EF789;-1"]);
    expect(result.fill.size).toBe(0);
    expect(result.invalid).toEqual([
      { line: 2, studentId: "AB123", raw: "58", reason: { kind: "high", limit: 50 } },
      { line: 3, studentId: "CD456", raw: "abc", reason: { kind: "range" } },
      { line: 4, studentId: "EF789", raw: "-1", reason: { kind: "range" } },
    ]);
  });

  it("reads percent with a percent sign and a grade with a decimal point", () => {
    expect([...plan(["AB123;83 %", "CD456;83,5%"], { scale: "percent", max: undefined }).fill]).toEqual([["AB123", "83"], ["CD456", "83,5"]]);
    expect([...plan(["AB123;2.3"], { scale: "grade", max: undefined }).fill]).toEqual([["AB123", "2,3"]]);
    expect(plan(["AB123;7"], { scale: "grade", max: undefined }).invalid[0]?.reason).toEqual({ kind: "high", limit: 6 });
  });

  it("does not take a decimal grade where decimals are not allowed", () => {
    const whole = people.map((p) => ({ ...p, allowsDecimals: false }));
    expect(plan(["AB123;2,3"], { scale: "grade", max: undefined }, { students: whole }).invalid).toHaveLength(1);
  });

  it("never replaces a value that is already entered: a different one is shown, the same one is not a change", () => {
    const existing = new Map([["AB123", "38"], ["CD456", "excused"], ["EF789", "41"]]);
    const result = plan(["AB123;41", "CD456;E", "EF789;41,0"], points, { existing });
    expect(result.fill.size).toBe(0);
    expect(result.conflicts).toEqual([{ line: 2, studentId: "AB123", was: "38", now: "41" }]);
    expect(result.same).toEqual(["CD456", "EF789"]);
    expect(result.taken).toBe(2);
  });

  it("names who is missing in the file", () => {
    expect(plan(["AB123;38"]).missing).toEqual(["CD456", "EF789", "GH012", "IJ345"]);
  });

  it("ignores every other column", () => {
    const wide = parseCsvTable("Kürzel;Wert;Geburtstag;Telefon\nAB123;38;01.01.2000;0170 000");
    const result = planResults({ table: wide, columns: { who: 0, value: 1 }, setup: points, students: people, existing: new Map(), assignments: new Map() });
    expect(JSON.stringify(result)).not.toMatch(/2000|0170/);
  });
});
