import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { en } from "../../src/core/messages-en.js";
import { nameKeys, type PlanStudent } from "../../plugin/src/results-import.js";
import { ResultsImportModal, type ResultsImportContext } from "../../plugin/src/results-import-modal.js";
import { startResultsImport } from "../../plugin/src/view-results-import.js";
import { FakeModal, installGlobals, optionsOf, settingsOf, type FakeEl } from "../support/fake-ui.js";

const t = messages.plugin.resultsImport;

// A made-up class of 24: "Testperson 01" to "Testperson 24", the code is TXnn.
const number = (i: number) => String(i).padStart(2, "0");
const students: PlanStudent[] = Array.from({ length: 24 }, (_, i) => ({ studentId: `TX${number(i + 1)}`, names: nameKeys({ firstName: number(i + 1), lastName: "Testperson" }), allowsDecimals: true }));
const labelOf = (id: string) => `Testperson ${id.slice(2)}`;

// The file of the report: 22 lines, then a person twice and a person that does not exist.
const VALUES = ["38", "41,5", "E", "58", "27", "33", "44", "19", "30,5", "36", "", "48", "22", "abc", "40", "29", "35", "12", "45", "31", "26", "39"];
const CSV = "\uFEFFName;Punkte\r\n" + [...VALUES.map((v, i) => `Testperson ${number(i + 1)};${v}`), "Testperson 10;20", "Testperson 99;33"].join("\r\n") + "\r\n";

beforeEach(() => {
  installGlobals();
  FakeModal.opened.length = 0;
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const buttonsOf = (modal: FakeModal, label: string) => modal.contentEl.all().filter((e) => e.tag === "button" && e.textContent === label);

function openModal(overrides: Partial<ResultsImportContext> = {}) {
  const filled: Map<string, string>[] = [];
  const ctx: ResultsImportContext = {
    setup: { scale: "points", max: 50 },
    unit: "Punkte (Höchstpunkte 50)",
    students,
    labelOf,
    showNames: true,
    existing: () => new Map(),
    onFill: (values) => filled.push(values),
    ...overrides,
  };
  new ResultsImportModal({} as never, ctx).open();
  return { modal: FakeModal.opened[FakeModal.opened.length - 1]!, filled };
}

async function chooseFile(modal: FakeModal, content: string): Promise<void> {
  const input = modal.contentEl.all().find((e) => e.tag === "input" && e.attrs.type === "file")!;
  const bytes = new TextEncoder().encode(content);
  (input as FakeEl & { files: unknown }).files = [{ name: "klausur-ax23.csv", arrayBuffer: async () => bytes.buffer }];
  input.fire("change");
  await settle();
}

const personSelects = (modal: FakeModal) => modal.contentEl.all().filter((e) => e.tag === "select" && optionsOf(e).some(([, label]) => label === t.choosePerson));

describe("plugin: the dialog 'Fill from CSV'", () => {
  it("fills the table although some lines are invalid, missing, blank or not matched", async () => {
    const { modal, filled } = openModal();
    await chooseFile(modal, CSV);
    const [fill] = buttonsOf(modal, t.fill);
    expect(fill!.disabled).toBe(false);
    fill!.fire("click");
    expect(filled).toHaveLength(1);
    const values = filled[0]!;
    expect(values.get("TX01")).toBe("38");
    expect(values.get("TX02")).toBe("41,5");
    expect(values.get("TX03")).toBe("excused");
    for (const left of ["TX04", "TX10", "TX11", "TX14", "TX23", "TX24"]) expect(values.has(left)).toBe(false);
    expect(values.size).toBe(18);
    expect(modal.isOpen).toBe(false);
  });

  it("fills after a person was chosen for a line and the other lines were left out", async () => {
    const { modal, filled } = openModal();
    await chooseFile(modal, CSV);
    const [first] = personSelects(modal);
    first!.value = "TX10";
    first!.fire("change");
    // The line that was resolved stays; the two others are left out.
    for (const skip of buttonsOf(modal, t.skip).slice(1)) skip.fire("click");
    const [fill] = buttonsOf(modal, t.fill);
    expect(fill!.disabled).toBe(false);
    fill!.fire("click");
    expect(filled).toHaveLength(1);
    expect(filled[0]!.get("TX10")).toBe("36");
    expect(modal.isOpen).toBe(false);
  });

  it("fills when the file has nothing but blank and excused cells", async () => {
    const { modal, filled } = openModal();
    await chooseFile(modal, "Name;Punkte\nTestperson 01;E\nTestperson 02;\n");
    buttonsOf(modal, t.fill)[0]!.fire("click");
    expect([...filled[0]!]).toEqual([["TX01", "excused"]]);
  });

  it("says so and stays open when filling the table fails", async () => {
    const { modal } = openModal({ onFill: () => { throw new Error("kaputt"); } });
    await chooseFile(modal, CSV);
    buttonsOf(modal, t.fill)[0]!.fire("click");
    expect((Notice as unknown as { shown: string[] }).shown).toContain(t.fillFailed("kaputt"));
    expect(modal.isOpen).toBe(true);
  });

  it("cannot be filled while nothing can be entered", async () => {
    const { modal, filled } = openModal();
    await chooseFile(modal, "Name;Punkte\nTestperson 01;abc\n");
    const [fill] = buttonsOf(modal, t.fill);
    expect(fill!.disabled).toBe(true);
    fill!.fire("click");
    expect(filled).toHaveLength(0);
  });

  it("offers the people in the order it was given", async () => {
    const { modal } = openModal();
    await chooseFile(modal, CSV);
    expect(optionsOf(personSelects(modal)[0]!).map(([, label]) => label)).toEqual([t.choosePerson, ...students.map((s) => labelOf(s.studentId))]);
  });

  it("counts the blank cells, so that the people add up to the class", async () => {
    const { modal } = openModal();
    await chooseFile(modal, CSV);
    const summary = modal.contentEl.all().find((e) => e.textContent.startsWith("18 von 24"));
    expect(summary?.textContent).toBe(t.summary({ taken: 18, total: 24, differ: 0, unmatched: 3, invalid: 2, blank: 1, missing: 2 }));
    expect(summary?.textContent).toContain("1 leer");
  });
});

describe("plugin: the wiring of 'Fill from CSV' in the entry table", () => {
  it("lists the people like the table, writes the values into the results and renders", async () => {
    // The table sorts by "Nachname Vorname"; the rows arrive in another order.
    const names: [string, string][] = [["TX01", "Zander"], ["TX02", "Arnold"], ["TX03", "Mayer"]];
    const rows = names.map(([studentId, label]) => ({ studentId, label, sortKey: label, student: { profile: { allowsDecimalGrades: true } } }));
    const results = new Map<string, string>();
    const render = vi.fn();
    const view = {
      app: {},
      people: new Map(),
      results,
      status: null as unknown,
      render,
      plugin: { settings: { showNames: true } },
    };
    startResultsImport(view as never, { rows } as never, { scale: "points", max: 50 } as never);
    const modal = FakeModal.opened[FakeModal.opened.length - 1]!;
    await chooseFile(modal, "Kürzel;Punkte\nTX01;12\nTX02;E\nTX03;\nTX09;5\n");
    expect(optionsOf(personSelects(modal)[0]!).map(([, label]) => label)).toEqual([t.choosePerson, "Arnold", "Mayer", "Zander"]);
    buttonsOf(modal, t.fill)[0]!.fire("click");
    expect([...results]).toEqual([["TX01", "12"], ["TX02", "excused"]]);
    expect(render).toHaveBeenCalled();
  });

  it("shows the code behind a name only where two people share it, and never guesses between them", async () => {
    const names: [string, string][] = [["AB101", "Dana Probe"], ["AB102", "Dana Probe"], ["AB103", "Ben Muster"]];
    const rows = names.map(([studentId, label]) => ({ studentId, label, sortKey: label, student: { profile: { allowsDecimalGrades: true } } }));
    const people = new Map(names.map(([id, label]) => [id, { firstName: label.split(" ")[0], lastName: label.split(" ")[1] }]));
    const results = new Map<string, string>();
    const view = { app: {}, people, results, status: null as unknown, render: vi.fn(), plugin: { settings: { showNames: true } } };
    startResultsImport(view as never, { rows } as never, { scale: "points", max: 50 } as never);
    const modal = FakeModal.opened[FakeModal.opened.length - 1]!;
    await chooseFile(modal, "Name;Punkte\nDana Probe;20\nBen Muster;30\n");
    expect(optionsOf(personSelects(modal)[0]!).map(([, label]) => label)).toEqual([t.choosePerson, "Ben Muster", "Dana Probe (AB101)", "Dana Probe (AB102)"]);
    expect(modal.contentEl.all().some((e) => settingsOf.get(e)?.description === t.problems.ambiguous)).toBe(true);
    buttonsOf(modal, t.fill)[0]!.fire("click");
    expect([...results]).toEqual([["AB103", "30"]]);
  });

  it.each([
    [1, "1 von 3 übernommen, 1 weicht ab, 1 fehlt in der Datei.", "1 of 3 taken over, 1 differs, 1 missing in the file."],
    [2, "1 von 3 übernommen, 2 weichen ab, 2 fehlen in der Datei.", "1 of 3 taken over, 2 differ, 2 missing in the file."],
  ])("puts the summary in the right number for %i", (n, german, english) => {
    const counts = { taken: 1, total: 3, differ: n, unmatched: 0, invalid: 0, blank: 0, missing: n };
    expect(t.summary(counts)).toBe(german);
    expect(en.plugin.resultsImport.summary(counts)).toBe(english);
  });
});
