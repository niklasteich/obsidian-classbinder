import { messages } from "../../src/core/index.js";
import { describe, expect, it } from "vitest";
import { checklistHtml, makeupHtml, type PrintPerson } from "../../plugin/src/lists-html.js";
import { newChecklist, toggleDone, setRemark } from "../../plugin/src/lists.js";

const list = newChecklist({ id: "lprint001", name: "Ausflug", className: "AX23", columns: [{ id: "c1", name: "Zettel" }, { id: "c2", name: "Geld", amountCents: 1500 }] });
const people = (n: number): PrintPerson[] => Array.from({ length: n }, (_, i) => ({ studentId: `AB${100 + i}`, label: `Person ${i + 1}`, isCurrent: true }));
const rowCount = (html: string) => (html.match(/<tr class="row/g) ?? []).length;

describe("plugin: printing a list", () => {
  it.each([5, 24, 30, 45])("has one row for each of %i people and the head repeats on following pages", (n) => {
    const html = checklistHtml({ list, people: people(n), what: "empty", withRemarks: false, language: "de", heading: "Liste" });
    expect(rowCount(html)).toBe(n);
    expect(html).toContain("display: table-header-group");
  });

  it("makes the rows as high as the page allows up to 30 people, and keeps the height beyond", () => {
    const height = (n: number) => Number(/<tr class="row" style="height:([\d.]+)mm/.exec(checklistHtml({ list, people: people(n), what: "empty", withRemarks: false, language: "de", heading: "x" }))![1]);
    expect(height(5)).toBeGreaterThan(height(24));
    expect(height(30)).toBeCloseTo(height(45), 5);
    expect(height(30) * 30).toBeLessThanOrEqual(222);
  });

  it("prints empty boxes for 'empty', ticks for 'filled', and the open ones only for 'open'", () => {
    const ticked = toggleDone(toggleDone(list, "AB100", "c1"), "AB100", "c2");
    const all = people(3);
    const filled = checklistHtml({ list: ticked, people: all, what: "filled", withRemarks: false, language: "de", heading: "x" });
    expect((filled.match(/class="box on"/g) ?? []).length).toBe(2);
    const empty = checklistHtml({ list: ticked, people: all, what: "empty", withRemarks: false, language: "de", heading: "x" });
    expect(empty).not.toContain("box on");
    const open = checklistHtml({ list: ticked, people: all, what: "open", withRemarks: false, language: "de", heading: "x" });
    expect(rowCount(open)).toBe(2);
    expect(open).not.toContain("Person 1<");
  });

  it("has a total row under the columns for 'filled', with the money, and not for the others", () => {
    const ticked = toggleDone(list, "AB100", "c2");
    const html = checklistHtml({ list: ticked, people: people(3), what: "filled", withRemarks: false, language: "de", heading: "x" });
    expect(html).toContain("<tfoot>");
    expect(html).toContain("0 von 3");
    expect(html).toContain("1 von 3");
    expect(html.replace(/\s/g, " ")).toMatch(/15 € von 45 €/);
    expect(checklistHtml({ list: ticked, people: people(3), what: "empty", withRemarks: false, language: "de", heading: "x" })).not.toContain("<tfoot>");
  });

  it("names the due day in the head only when there is one", () => {
    const html = checklistHtml({ list: { ...list, due: "2027-01-15" }, people: people(2), what: "empty", withRemarks: false, language: "de", heading: "x" });
    expect(html).toContain(messages.plugin.lists.print.dueLabel);
    expect(html).toContain("15.01.2027");
    expect(checklistHtml({ list, people: people(2), what: "empty", withRemarks: false, language: "de", heading: "x" })).not.toContain(messages.plugin.lists.print.dueLabel);
  });

  it("draws ticks that read well in black and white and stay inside the box", () => {
    const html = checklistHtml({ list, people: people(2), what: "filled", withRemarks: false, language: "de", heading: "x" });
    expect(html).toMatch(/\.box \{[^}]*border: 0\.9pt/);
    expect(html).toMatch(/-webkit-text-stroke: 0\.3pt/);
  });

  it("prints remarks only when asked and switched on in the list, and escapes them", () => {
    const withRemark = { ...setRemark(list, "AB100", "<b>später</b>"), hasRemarks: true };
    const off = checklistHtml({ list: withRemark, people: people(2), what: "filled", withRemarks: false, language: "de", heading: "x" });
    expect(off).not.toContain("später");
    const on = checklistHtml({ list: withRemark, people: people(2), what: "filled", withRemarks: true, language: "de", heading: "x" });
    expect(on).toContain("&lt;b&gt;später&lt;/b&gt;");
    expect(checklistHtml({ list: withRemark, people: people(2), what: "empty", withRemarks: true, language: "de", heading: "x" })).not.toContain("später");
    expect(checklistHtml({ list: { ...withRemark, hasRemarks: false }, people: people(2), what: "filled", withRemarks: true, language: "de", heading: "x" })).not.toContain("später");
  });

  it("is black and white and loads nothing from outside", () => {
    const html = checklistHtml({ list, people: people(3), what: "empty", withRemarks: false, language: "de", heading: "x" });
    expect(html).not.toMatch(/https?:|<script|<img|<link/);
    expect(html).not.toMatch(/#[0-9a-f]{3,6}.*?(red|blue)|color: ?(red|blue|green)/i);
  });

  it("escapes names and the list name", () => {
    const html = checklistHtml({ list, people: [{ studentId: "AB100", label: "<i>X</i>", isCurrent: true }], what: "empty", withRemarks: false, language: "de", heading: "A&B <x>" });
    expect(html).toContain("A&amp;B &lt;x&gt;");
    expect(html).toContain("&lt;i&gt;X&lt;/i&gt;");
  });
});

describe("plugin: printing the make-up list", () => {
  it("has a row for each entry with name, class and subject, assessment and date", () => {
    const html = makeupHtml({ rows: [{ who: "Person 1", where: "AX23 · D", what: "SL 1", date: "16.11.2026" }, { who: "Person 2", where: "AX23 · D", what: "T1.1", date: "23.11.2026" }], heading: "Nachschreiben", scope: "Alle Klassen", heads: { who: "Name", where: "Klasse und Fach", what: "Leistung", date: "Datum" }, language: "de" });
    expect(rowCount(html)).toBe(2);
    expect(html).toContain("T1.1");
    expect(html).toContain("Alle Klassen");
  });
});
