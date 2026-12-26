import { describe, expect, it } from "vitest";
import { dismissedSchema, makeupRows, setDismissed, type MakeupCourse } from "../../plugin/src/makeup.js";
import type { Entry } from "../../src/core/index.js";

const entry = (id: string, studentId: string, categoryId: string, date: string, extra: Partial<Entry> = {}): Entry =>
  ({ id, courseId: "AX23-D", studentId, categoryId, date, scale: "percent", ...extra }) as Entry;
const members = [
  { studentId: "AB123", from: "2026-08-01" },
  { studentId: "CD456", from: "2026-08-01" },
  { studentId: "EF789", from: "2026-08-01", to: "2026-11-15" },
];
const course = (over: Partial<MakeupCourse> = {}): MakeupCourse => ({
  course: { id: "AX23-D", className: "AX23", subject: "D", term: "2026/27-1" },
  categories: [
    { id: "written", name: "Schriftliche Leistung" },
    { id: "partial1", name: "Teilleistung 1" },
    { id: "participation", name: "Mitarbeit" },
  ],
  entries: [
    entry("e001", "AB123", "written", "2026-11-16", { value: 80 }),
    entry("e002", "CD456", "written", "2026-11-16", { status: "excused" }),
    entry("e003", "CD456", "written", "2026-12-14", { value: 70 }),
    entry("e004", "AB123", "written", "2026-12-14", { value: 60 }),
    entry("e005", "AB123", "partial1", "2026-11-23", { status: "excused" }),
    entry("e006", "CD456", "participation", "2026-11-24", { status: "excused", scale: "grade" }),
    entry("e007", "EF789", "written", "2026-11-16", { status: "excused" }),
  ],
  members,
  ...over,
});
const today = "2026-12-20";

describe("plugin: the make-up list", () => {
  it("does not list a student whose result for the same assessment is entered next to the excused entry", () => {
    const both = course({ entries: [entry("e1", "AB123", "written", "2026-11-16", { status: "excused" }), entry("e2", "AB123", "written", "2026-11-16", { value: 66 })] });
    expect(makeupRows([both], new Set(), today)).toEqual([]);
  });

  it("lists who is excused from a written or partial assessment and has no result", () => {
    const rows = makeupRows([course()], new Set(), today);
    expect(rows.map((r) => [r.studentId, r.label, r.date])).toEqual([
      ["CD456", "SL 1", "2026-11-16"],
      ["AB123", "T1.1", "2026-11-23"],
    ]);
    expect(rows[0]).toMatchObject({ className: "AX23", subject: "D", courseId: "AX23-D", categoryId: "written" });
  });

  it("leaves out participation, a student who left, and a closed term", () => {
    const rows = makeupRows([course()], new Set(), today);
    expect(rows.map((r) => r.studentId)).not.toContain("EF789");
    expect(rows.some((r) => r.categoryId === "participation")).toBe(false);
    expect(makeupRows([course()], new Set(["2026/27-1"]), today)).toEqual([]);
  });

  it("is gone as soon as a result stands for the same assessment", () => {
    const done = course({ entries: [entry("e002", "CD456", "written", "2026-11-16", { value: 66 })] });
    expect(makeupRows([done], new Set(), today)).toEqual([]);
  });

  it("names the assessment as the column head does: the n-th of its category by date", () => {
    const later = course({ entries: [entry("e1", "AB123", "written", "2026-10-01", { value: 70 }), entry("e2", "AB123", "written", "2026-12-14", { status: "excused" })] });
    expect(makeupRows([later], new Set(), today)[0]?.label).toBe("SL 2");
  });

  it("sorts by class, subject, date, then student", () => {
    const other = course({ course: { id: "BY25-M", className: "BY25", subject: "M", term: "2026/27-1" }, entries: [entry("e1", "GH012", "written", "2026-10-01", { courseId: "BY25-M", status: "excused" })], members: [{ studentId: "GH012", from: "2026-08-01" }] });
    expect(makeupRows([other, course()], new Set(), today).map((r) => r.className)).toEqual(["AX23", "AX23", "BY25"]);
  });
});

describe("plugin: what falls away", () => {
  it("is kept in a file of its own with the keys, and can be taken back", () => {
    const key = makeupRows([course()], new Set(), today)[0]!.key;
    const file = setDismissed({ version: 1, dismissed: [] }, key, true);
    expect(dismissedSchema.parse(file)).toEqual({ version: 1, dismissed: [key] });
    expect(setDismissed(file, key, true).dismissed).toEqual([key]);
    expect(setDismissed(file, key, false).dismissed).toEqual([]);
  });

  it("holds no name", () => {
    const key = makeupRows([course()], new Set(), today)[0]!.key;
    expect(key).toMatch(/CD456/);
    expect(JSON.stringify(setDismissed({ version: 1, dismissed: [] }, key, true))).not.toMatch(/Anna|Beispiel/);
  });
});
