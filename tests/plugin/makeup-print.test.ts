import { choices } from "../support/form-choices.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hasOpenRows, makeupFields, makeupPage, openRows, type MakeupSource } from "../../plugin/src/makeup-print.js";
import type { MakeupCourse } from "../../plugin/src/makeup.js";
import type { Entry } from "../../src/core/index.js";

const entry = (id: string, courseId: string, studentId: string, categoryId: string, date: string, extra: Partial<Entry> = {}): Entry => ({ id, courseId, studentId, categoryId, date, scale: "percent", ...extra }) as Entry;
const categories = [{ id: "written", name: "Schriftliche Leistung" }];
const make = (id: string, className: string, subject: string, entries: Entry[], studentIds: string[]): MakeupCourse => ({
  course: { id, className, subject, term: "2026/27-1" },
  categories,
  entries,
  members: studentIds.map((studentId) => ({ studentId, from: "2026-08-01" })),
});
const courses = [
  make("AX23-D", "AX23", "D", [entry("e1", "AX23-D", "CD456", "written", "2026-11-16", { status: "excused" }), entry("e2", "AX23-D", "AB123", "written", "2026-11-16", { status: "excused" })], ["AB123", "CD456"]),
  make("AX23-M", "AX23", "M", [entry("e3", "AX23-M", "AB123", "written", "2026-12-01", { status: "excused" })], ["AB123"]),
  make("BY25-M", "BY25", "M", [entry("e4", "BY25-M", "GH012", "written", "2026-12-01", { status: "excused" })], ["GH012"]),
];
const names: Record<string, string> = { AB123: "Beispiel, Zoe", CD456: "Muster, Alex", GH012: "Probe, Kim" };
const source = (over: Partial<MakeupSource> = {}): MakeupSource => ({
  courses,
  closedTerms: new Set(),
  today: "2026-12-20",
  className: "AX23",
  shown: (id) => names[id] ?? id,
  sortKey: (id) => names[id] ?? id,
  ...over,
});
const values = (over: Record<string, string> = {}) => ({ makeupScope: "class", makeupClass: openRows(source(), "class").map((r) => r.key).join("\n"), makeupAll: openRows(source(), "all").map((r) => r.key).join("\n"), ...over });
const label = (id: string) => id;

describe("plugin: the make-up list in the print dialog", () => {
  it("offers the class of the open course with all its subjects, or every class", () => {
    expect(openRows(source(), "class").map((r) => [r.className, r.subject, r.studentId])).toEqual([["AX23", "D", "AB123"], ["AX23", "D", "CD456"], ["AX23", "M", "AB123"]]);
    expect(openRows(source(), "all").map((r) => r.className)).toEqual(["AX23", "AX23", "AX23", "BY25"]);
  });

  it("orders people by the sort keys, or by the codes while names are hidden", () => {
    const hidden = source({ shown: (id) => id, sortKey: (id) => id });
    expect(openRows(hidden, "class").filter((r) => r.subject === "D").map((r) => r.studentId)).toEqual(["AB123", "CD456"]);
    const reversed = source({ sortKey: (id) => ({ AB123: "z", CD456: "a" })[id] ?? id });
    expect(openRows(reversed, "class").filter((r) => r.subject === "D").map((r) => r.studentId)).toEqual(["CD456", "AB123"]);
  });

  it("leaves out closed terms and says when nobody is open", () => {
    const closed = source({ closedTerms: new Set(["2026/27-1"]) });
    expect(hasOpenRows(closed, "all")).toBe(false);
    expect(makeupPage(closed, values(), label)).toMatch(/niemand offen|Nobody is open/);
    expect(hasOpenRows(source({ className: "ZZ99" }), "class")).toBe(false);
    expect(hasOpenRows(source({ className: "ZZ99" }), "all")).toBe(true);
  });

  it("has one list of people per scope, everybody ticked, each line with name, class, subject, assessment and date", () => {
    const fields = makeupFields(source());
    const ofClass = fields.find((f) => f.key === "makeupClass")!;
    expect(ofClass.kind).toBe("checklist");
    expect(ofClass.value.split("\n")).toHaveLength(3);
    expect(choices(ofClass).map(([, text]) => text)[0]).toMatch(/^Beispiel, Zoe · AX23 · D · SL 1 · 16\.11\./);
    expect(fields.find((f) => f.key === "makeupAll")!.value.split("\n")).toHaveLength(4);
    expect(choices(fields.find((f) => f.key === "makeupScope")!).map(([v]) => v)).toEqual(["class", "all"]);
  });

  it("shows the lists only for the choice and its scope", () => {
    const fields = makeupFields(source());
    const on = (key: string, what: string, scope: string) => fields.find((f) => f.key === key)!.visibleWhen!((k) => ({ what, makeupScope: scope })[k] ?? "");
    expect(on("makeupClass", "makeup", "class")).toBe(true);
    expect(on("makeupClass", "makeup", "all")).toBe(false);
    expect(on("makeupAll", "makeup", "all")).toBe(true);
    expect(on("makeupClass", "stats", "class")).toBe(false);
  });

  it("prints only the people still ticked, and does not remember who was unticked", () => {
    const [first, second, third] = openRows(source(), "class");
    const html = (makeupPage(source(), values({ makeupClass: [first!.key, third!.key].join("\n") }), label) as { html: string }).html;
    expect(html).toContain("AB123");
    expect(html).not.toContain("CD456");
    expect(html.match(/class="row"/g)).toHaveLength(2);
    // The next dialog starts with everybody ticked again.
    expect(makeupFields(source()).find((f) => f.key === "makeupClass")!.value.split("\n")).toContain(second!.key);
  });

  it("prints names or codes as asked, and the page of all classes goes into a folder of its own", () => {
    const page = makeupPage(source(), values({ makeupScope: "all" }), (id) => names[id] ?? id) as { html: string; fileName: string; folderClass?: string };
    expect(page.html).toContain("Probe, Kim");
    expect(page.folderClass).toMatch(/Alle Klassen|All classes/);
    expect(page.fileName).toMatch(/\.pdf$/);
    const codes = makeupPage(source(), values(), label) as { html: string; folderClass?: string };
    expect(codes.html).not.toContain("Muster");
    expect(codes.folderClass).toBeUndefined();
  });

  it("refuses a sheet without anybody", () => {
    expect(makeupPage(source(), values({ makeupClass: "" }), label)).toMatch(/niemand ausgewählt|Nobody is chosen/);
  });
});

describe("plugin: the print dialog of the grades offers the make-up list", () => {
  const dialog = readFileSync("plugin/src/view-export.ts", "utf8");
  it("lists it next to the other printouts, with names or codes, and hides both buttons while nobody is open", () => {
    expect(dialog).toMatch(/ALL_WHATS: PrintWhat\[\] = \[[^\]]*"makeup"\]/);
    expect(dialog).toMatch(/WITH_DISPLAY: readonly string\[\] = \[[^\]]*"makeup"\]/);
    expect(dialog).toContain("visible: hasRows");
    expect(dialog).toMatch(/mainVisible: [^\n]*hasRows\(value\)/);
  });

  it("is no longer a group in the tab Listen", () => {
    expect(readFileSync("plugin/src/lists-view.ts", "utf8")).not.toMatch(/makeup/i);
  });
});
