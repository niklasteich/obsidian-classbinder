import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { currentIds } from "../../plugin/src/lists-people.js";
import { openTalk, saveTalkQuietly } from "../../plugin/src/talk-actions.js";
import { coursesFor, gradesNow, remarksSince } from "../../plugin/src/talk-grades.js";
import { renderTalkPage } from "../../plugin/src/talk-page.js";
import type { Talk } from "../../plugin/src/talks.js";
import { holdTalk, renderNotesSection } from "../../plugin/src/view-notes.js";
import { today } from "../../plugin/src/view-helpers.js";
import { renderPanel } from "../../plugin/src/view-panel.js";
import { FakeEl, rowsIn } from "../support/fake-ui.js";
import { ENTRIES, lastModal, openGradesView, pressButton, REMARKS, settle } from "../support/grades-view.js";

const t = messages.plugin.talks;
const shown = (Notice as unknown as { shown: string[] }).shown;
let o: Awaited<ReturnType<typeof openGradesView>>;
let ids: string[];

const page = (): FakeEl => {
  const root = new FakeEl("div");
  if (o.view.mode.kind !== "talk") throw new Error("no talk is open");
  renderTalkPage(o.view, root as never, o.view.mode);
  return root;
};
const open = (studentId: string) => openTalk(o.view, { studentId, className: "AX23", from: "notes" });
const button = (root: FakeEl, label: string) => root.all().find((e) => e.tag === "button" && (e.textContent === label || e.attrs["aria-label"] === label || e.children.some((c) => c.textContent === label)))!;
const press = async (label: string) => {
  button(page(), label).click();
  await settle();
};
const field = (root: FakeEl, key: string) => root.all().find((e) => e.attrs["data-key"] === key)!;
const type = (key: string, value: string) => {
  const area = field(page(), key);
  area.value = value;
  area.fire("input");
};
const files = () => [...o.disk.files.keys()].filter((p) => p.startsWith("Store/talks/"));
const saved = (studentId: string): Talk[] => files().filter((p) => p.includes(`/${studentId}-`)).flatMap((p) => (JSON.parse(o.disk.files.get(p)!) as { talks: Talk[] }).talks);
const texts = (root: FakeEl) => root.all().map((e) => e.textContent).filter(Boolean);

beforeEach(async () => {
  shown.length = 0;
  o = await openGradesView();
  ids = currentIds(o.view, "AX23");
});

describe("holding a talk", () => {
  it("saves topics, notes, goals and the grades of today", async () => {
    await open(ids[0]!);
    await press(t.admin.start[1]!);
    type("talk-notes", "Fühlt sich sicher.");
    type("talk-goals", "Im Januar präsentieren");
    await press(t.save);
    const [talk] = saved(ids[0]!);
    expect(talk).toMatchObject({ date: today(), topics: [t.admin.start[1]], notes: "Fühlt sich sicher.", goals: "Im Januar präsentieren" });
    const grade = o.row(ids[0]!);
    expect(talk!.grades!.on).toBe(today());
    expect(talk!.grades!.subjects.find((s) => s.subject === "D")).toEqual({ subject: "D", final: grade.final.grade, exact: grade.student.decimalGrade });
    expect(o.disk.files.get(files()[0]!)).not.toContain(o.view.names.get(ids[0]!) ?? "no name at all");
  });

  it("never calculates the noted grades again", async () => {
    const id = o.view.table()!.rows.find((r) => r.final.grade !== null)!.studentId;
    await open(id);
    type("talk-notes", "a");
    await press(t.save);
    const noted = saved(id)[0]!.grades;
    o.elsewhere(ENTRIES, (content) => JSON.stringify({ ...JSON.parse(content), entries: [] }));
    await o.view.reload(false);
    type("talk-notes", "b");
    await press(t.save);
    expect(saved(id)[0]).toMatchObject({ notes: "b", grades: noted });
    expect(gradesNow(o.view.talkCourses!).find((g) => g.course.subject === "D")!.grade.exact).toBeNull();
  });

  it("leaves the grades out when they are not ticked", async () => {
    await open(ids[0]!);
    const box = field(page(), "talk-grades");
    expect(box.checked).toBe(true);
    box.checked = false;
    box.fire("change");
    type("talk-notes", "a");
    await press(t.save);
    expect(saved(ids[0]!)[0]).not.toHaveProperty("grades");
  });

  it("shows the goals of the last time inside the frame of the new ones, and has no outline to insert", async () => {
    await open(ids[0]!);
    type("talk-goals", "Vokabeln lernen");
    await press(t.save);
    await press(t.another);
    const frame = page().querySelector(".classbinder-talk-goals")!;
    expect(texts(frame).join(" ")).toMatch(/Beim letzten Mal, .*: Vokabeln lernen Ziele/);
    expect(field(page(), "talk-goals").value).toBe("");
  });

  it("does not save an empty talk", async () => {
    await open(ids[0]!);
    expect(button(page(), t.save).disabled).toBe(true);
    await open(ids[1]!);
    await settle();
    expect(files()).toEqual([]);
  });
});

describe("what was typed in a talk is not lost", () => {
  const leave: [string, () => Promise<unknown> | void][] = [
    ["the next person", () => press(t.next)],
    ["back to the notes", () => o.view.escape()],
    ["another tab", () => o.view.startStats()],
    ["another subject", () => o.view.selectCourse(o.view.store!.courses.courses.find((c) => c.id === "AX23-E"))],
    ["the window in the background", () => saveTalkQuietly(o.view)],
  ];
  it.each(leave)("when it is left by %s", async (_name, action) => {
    await open(ids[0]!);
    type("talk-notes", "Wichtig");
    await action();
    await settle();
    expect(saved(ids[0]!).map((talk) => talk.notes)).toEqual(["Wichtig"]);
    expect(saved(ids[1]!)).toEqual([]);
  });

  it("stays as a draft when the disk refuses, with one notice, and can be saved later", async () => {
    await open(ids[0]!);
    type("talk-notes", "Wichtig");
    const year = today() >= `${today().slice(0, 4)}-08-01` ? Number(today().slice(0, 4)) : Number(today().slice(0, 4)) - 1;
    const path = `Store/talks/${ids[0]}-${year}-${String((year + 1) % 100).padStart(2, "0")}.json`;
    o.disk.failWrite.set(path, "disk full");
    o.view.escape();
    await settle();
    o.view.render();
    await settle();
    expect(shown).toHaveLength(1);
    o.disk.failWrite.clear();
    await open(ids[0]!);
    expect(field(page(), "talk-notes").value).toBe("Wichtig");
    await press(t.save);
    expect(saved(ids[0]!)).toHaveLength(1);
  });

  it("goes back into the form when saving is undone, and is not saved again by itself", async () => {
    await open(ids[0]!);
    type("talk-notes", "Wichtig");
    o.view.escape();
    await settle();
    await o.view.undo();
    await settle();
    expect(files()).toEqual([]);
    await open(ids[0]!);
    expect(field(page(), "talk-notes").value).toBe("Wichtig");
    o.view.escape();
    await settle();
    expect(files()).toEqual([]);
  });

  it("is kept beside what another device wrote for the same person meanwhile", async () => {
    await open(ids[0]!);
    type("talk-notes", "Eins");
    await press(t.save);
    const path = files()[0]!;
    o.elsewhere(path, (content) => {
      const file = JSON.parse(content) as { talks: Talk[] };
      return JSON.stringify({ ...file, talks: [...file.talks, { ...file.talks[0]!, id: "tother1", notes: "Anderswo" }] });
    });
    type("talk-notes", "Eins und mehr");
    await press(t.save);
    await press(t.save);
    expect(saved(ids[0]!).map((talk) => talk.notes).sort()).toEqual(["Anderswo", "Eins und mehr"]);
  });

  it("is only discarded after a question", async () => {
    await open(ids[0]!);
    type("talk-notes", "Wichtig");
    await press(t.discard);
    expect(field(page(), "talk-notes").value).toBe("Wichtig");
    pressButton(t.discard, lastModal());
    await settle();
    expect(field(page(), "talk-notes").value).toBe("");
  });
});

describe("the history of the talks", () => {
  const two = async () => {
    await open(ids[0]!);
    type("talk-notes", "Alt");
    const date = field(page(), "talk-date");
    date.value = `${Number(today().slice(0, 4)) - 1}-11-12`;
    date.fire("change");
    await press(t.save);
    await press(t.another);
    type("talk-notes", "Neu");
    await press(t.save);
    await press(t.another);
  };
  const items = () => page().querySelectorAll(".classbinder-talk-item");

  it("stands newest first over all school years, and each one can be changed", async () => {
    await two();
    expect(items().map((i) => texts(i).find((x) => ["Alt", "Neu"].includes(x)))).toEqual(["Neu", "Alt"]);
    items()[1]!.all().find((e) => e.attrs["aria-label"]?.startsWith(t.edit("").trim()))!.click();
    await settle();
    type("talk-notes", "Alt, ergänzt");
    await press(t.save);
    expect(saved(ids[0]!).map((talk) => talk.notes).sort()).toEqual(["Alt, ergänzt", "Neu"]);
    expect(files()).toHaveLength(2);
  });

  it("loses a talk at once, with undo", async () => {
    await two();
    items()[0]!.all().find((e) => e.attrs["aria-label"]?.startsWith(t.delete("").trim()))!.click();
    await settle();
    expect(saved(ids[0]!).map((talk) => talk.notes)).toEqual(["Alt"]);
    expect(o.view.status?.canUndo).toBe(true);
    await o.view.undo();
    expect(saved(ids[0]!).map((talk) => talk.notes).sort()).toEqual(["Alt", "Neu"]);
  });

  it("can be saved in a closed term, as it belongs to the person", async () => {
    o.view.plugin.settings.closedTerms = [o.view.data!.course.term];
    await two();
    expect(saved(ids[0]!)).toHaveLength(2);
  });
});

describe("the grades and remarks beside a talk", () => {
  it("cover every subject the person is in, and only the remarks of that person", async () => {
    const remarks = JSON.parse(o.disk.files.get(REMARKS)!) as { studentId: string; date: string; note: string }[];
    const { studentId } = remarks[0]!;
    await open(studentId);
    const courses = o.view.talkCourses!;
    expect(gradesNow(courses).map((g) => g.course.subject)).toContain("D");
    const own = remarks.filter((r) => r.studentId === studentId).map((r) => r.note).sort();
    expect(remarksSince(courses, null).map((r) => r.note).sort()).toEqual(own);
    expect(remarksSince(courses, "2999-01-01")).toEqual([]);
  });
  it("read the terms since the last talk, and only the one of today without a talk", () => {
    const { courses } = o.view.store!;
    const classes = o.view.notesClasses;
    const terms = (day: string, since: string | null) => [...new Set(coursesFor(courses, classes, ids[0]!, day, since).courses.map((c) => c.term))].sort();
    expect(terms("2027-03-01", null)).toEqual(["2026/27-2"]);
    expect(terms("2027-03-01", "2026-11-12")).toEqual(["2026/27-1", "2026/27-2"]);
    expect(terms("2026-11-12", null)).toEqual(["2026/27-1"]);
  });
  it("disappear with one click, also from the history, and stay hidden for the next person", async () => {
    const id = o.view.table()!.rows.find((r) => r.final.grade !== null)!.studentId;
    await open(id);
    type("talk-notes", "a");
    await press(t.save);
    expect(page().querySelector(".classbinder-talk-grades")).not.toBeNull();
    await press(t.hide);
    for (const _ of [0, 1]) {
      const root = page();
      expect(root.querySelector(".classbinder-talk-grades")).toBeNull();
      expect(root.querySelector(".classbinder-remarks")).toBeNull();
      expect(texts(root).some((x) => x.startsWith("Noten:"))).toBe(false);
      await press(t.next);
    }
  });
});

describe("the ways to a talk", () => {
  it("stand among the actions of a person: only the grade view has its name, the others are symbols", async () => {
    const root = new FakeEl("div");
    // Without entries the panel draws no chart, which the stand-in cannot.
    const row = { ...o.view.table()!.rows[0]!, hasNoEntries: true };
    renderPanel(o.view, root as never, row);
    const actions = root.querySelector(".classbinder-panel-actions")!.children;
    expect(actions.map((e) => texts(e).join("") || e.attrs["aria-label"])).toEqual([messages.plugin.conversation.open, messages.plugin.notesTab.noteButtonFor(row.label), t.holdWith(row.label), messages.plugin.printDialog.iconLabel]);
    actions[2]!.click();
    await settle();
    expect(o.view.mode).toMatchObject({ kind: "talk", studentId: row.studentId, className: "AX23", from: "grades" });
  });

  const notesPage = () => {
    const root = new FakeEl("div");
    (o.view.plugin as unknown as { notes: object }).notes = { onCleared: null, ownTitles: () => [], state: async () => ({ exists: false }), trashKind: () => "system" };
    o.view.mode = { kind: "notes" };
    renderNotesSection(o.view, root as never);
    return root;
  };
  const people = () => rowsIn(notesPage()).filter((r) => r.setting.settingEl.classes.has("classbinder-note-student"));

  it("stand in every row of the students, with the day of the last talk and the longest pause first", async () => {
    const byName = people().map((r) => r.label);
    await open(ids[0]!);
    type("talk-notes", "a");
    o.view.escape();
    await settle();
    const root = notesPage();
    expect(root.querySelectorAll(".classbinder-note-talk").filter((e) => !e.children.some((c) => c.textContent === t.never))).toHaveLength(1);
    button(root, t.sortByPause).click();
    const first = o.view.names.get(ids[0]!) ?? ids[0]!;
    expect(people().map((r) => r.label)).toEqual([...byName.filter((n) => n !== first), first]);
    people()[0]!.setting.controlEl.all().find((e) => e.attrs["aria-label"]?.includes(byName[1]!))!.click();
    await settle();
    expect(o.view.mode).toMatchObject({ kind: "talk", from: "notes", className: "AX23" });
  });

  it("begin with the person whose panel is open, else with a search", async () => {
    o.view.selectedId = ids[2]!;
    await holdTalk(o.view);
    await settle();
    expect(o.view.mode).toMatchObject({ kind: "talk", studentId: ids[2], from: "grades" });
    o.view.escape();
    expect(o.view.mode.kind).toBe("table");
  });
});

describe("talks stay out of everything that is shown or given away", () => {
  it("are unknown to the grade view, print, PDF and export", () => {
    const outside = readdirSync("plugin/src").filter((f) => /^(conversation|data-sheet|view-export|view-print|pdf|print|grade-overview|stats|notes-service)/.test(f));
    expect(outside.length).toBeGreaterThan(5);
    for (const file of outside) expect(readFileSync(`plugin/src/${file}`, "utf8"), file).not.toMatch(/from "\.\/(talk|notes-talks)|\.talks\b|talkDrafts|TALKS_FOLDER/);
  });
});
