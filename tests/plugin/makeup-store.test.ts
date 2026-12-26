import { describe, expect, it } from "vitest";
import { loadMakeupCourses } from "../../plugin/src/makeup-store.js";
import { makeupRows } from "../../plugin/src/makeup.js";
import { loadStore } from "../../plugin/src/store.js";
import { MemoryFiles } from "./memory-files.js";

const ROOT = "Classbinder";
const vault = () => MemoryFiles.fromFolder("fixtures/store", ROOT);

describe("plugin: reading the make-up courses from the store", () => {
  it("finds an excused written assessment of the demo class, with the label of its column", async () => {
    const files = vault();
    const path = `${ROOT}/courses/AX23-D/entries.json`;
    const file = JSON.parse(files.files.get(path)!);
    const entry = file.entries.find((e: { studentId: string; categoryId: string; date?: string }) => e.categoryId === "written" && e.date === "2026-12-14");
    delete entry.value;
    entry.status = "excused";
    files.files.set(path, JSON.stringify(file));
    const store = await loadStore(files, ROOT);
    const rows = makeupRows(await loadMakeupCourses(files, store, new Set(), new Set()), new Set(), "2026-12-20");
    expect(rows.filter((r) => r.courseId === "AX23-D").map((r) => [r.studentId, r.label, r.date])).toEqual([[entry.studentId, "SL 2", "2026-12-14"]]);
  });

  it("leaves out archived classes and closed terms", async () => {
    const files = vault();
    const store = await loadStore(files, ROOT);
    expect(await loadMakeupCourses(files, store, new Set(), new Set(["AX23"]))).toSatisfy((c: { course: { className: string } }[]) => c.length > 0 && c.every((x) => x.course.className !== "AX23"));
    const term = store.courses.courses[0]!.term;
    expect(await loadMakeupCourses(files, store, new Set([term]), new Set())).toSatisfy((c: { course: { term: string } }[]) => c.every((x) => x.course.term !== term));
  });
});
