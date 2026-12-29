import { readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice, Platform } from "obsidian";
import { messages } from "../../src/core/index.js";
import { applyChanges } from "../../plugin/src/changes.js";
import { currentIds, labelOf } from "../../plugin/src/lists-people.js";
import { openTalk, saveTalkQuietly } from "../../plugin/src/talk-actions.js";
import { coursesFor, gradesNow, remarksSince } from "../../plugin/src/talk-grades.js";
import { renderTalkPage } from "../../plugin/src/talk-page.js";
import type { Talk } from "../../plugin/src/talks.js";
import { talkChanges } from "../../plugin/src/talks-store.js";
import { holdTalk, renderNotesSection } from "../../plugin/src/view-notes.js";
import { shownDate, today } from "../../plugin/src/view-helpers.js";
import { renderPanel } from "../../plugin/src/view-panel.js";
import { FakeEl, focused, rowsIn } from "../support/fake-ui.js";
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
/** Somebody who has a grade in the open course. */
const graded = () => o.view.table()!.rows.find((r) => r.final.grade !== null)!.studentId;
/** A talk that is in the store already. */
const savedOn = async (studentId: string, date: string, over: Partial<Talk>) => {
  const talk: Talk = { id: `t${date.replaceAll("-", "")}`, date, topics: [], notes: "Notiert", goals: "", ...over };
  const before = o.view.talks.byPerson.get(studentId) ?? [];
  await applyChanges(o.view.plugin.files, talkChanges("Store", studentId, before, [...before, talk]));
  await o.view.loadLists();
};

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

  it("shows the goals of the last time in a block of their own above the new ones, and has no outline to insert", async () => {
    await open(ids[0]!);
    expect(texts(page().querySelector(".classbinder-talk-goals")!)).toEqual(["Ziele"]);
    type("talk-goals", "Vokabeln lernen");
    await press(t.save);
    await press(t.another);
    const frame = page().querySelector(".classbinder-talk-goals")!;
    const block = frame.querySelector(".classbinder-talk-last")!;
    expect(texts(block)).toEqual(["Ziele vom letzten Mal", shownDate(today()), "Vokabeln lernen"]);
    expect(texts(frame).slice(3)).toEqual(["Neue Ziele"]);
    expect(field(block, "talk-goals") === undefined).toBe(true);
    expect(field(frame, "talk-goals").value).toBe("");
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

  it("is not written over what another device wrote while this one was in the background, and stays in the form", async () => {
    await savedOn(ids[0]!, today(), { notes: "Alt" });
    await open(ids[0]!);
    button(page(), t.edit(shownDate(today()))).click();
    await settle();
    type("talk-notes", "Von hier");
    o.elsewhere(files()[0]!, (content) => content.replace("Alt", "Von dort"));
    await saveTalkQuietly(o.view);
    expect(saved(ids[0]!).map((talk) => talk.notes)).toEqual(["Von dort"]);
    expect(field(page(), "talk-notes").value).toBe("Von hier");
  });

  it.each([
    ["the button", () => press(t.save)],
    ["the way into the background", () => saveTalkQuietly(o.view)],
  ])("leaves a damaged file of talks as it is when saved by %s, says so and keeps the text", async (_name, save) => {
    await savedOn(ids[0]!, today(), { notes: "Alt" });
    const path = files()[0]!;
    o.elsewhere(path, (content) => content.slice(0, -20));
    const damaged = o.disk.files.get(path);
    await o.view.loadLists();
    await open(ids[0]!);
    shown.length = 0;
    type("talk-notes", "Neu");
    await save();
    expect(o.disk.files.get(path)).toBe(damaged);
    expect(shown).toEqual([messages.plugin.textList.unreadable(path.slice(path.lastIndexOf("/") + 1))]);
    expect(field(page(), "talk-notes").value).toBe("Neu");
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

  it("has the talk entered last at the top on the same day, also after changing and undoing, and shows its goals as the last ones", async () => {
    await savedOn(ids[0]!, "2026-11-12", { id: "ta001", goals: "Erstes" });
    await savedOn(ids[0]!, "2026-11-12", { id: "ta002", goals: "Zweites" });
    await savedOn(ids[0]!, "2026-11-12", { id: "ta003", goals: "Drittes" });
    const goals = () => items().map((i) => texts(i).find((x) => /tes$/.test(x)));
    const lastGoals = () => texts(page().querySelector(".classbinder-talk-last")!).at(-1);
    await open(ids[0]!);
    expect(goals()).toEqual(["Drittes", "Zweites", "Erstes"]);
    expect(lastGoals()).toBe("Drittes");
    items()[1]!.all().find((e) => e.attrs["aria-label"]?.startsWith(t.edit("").trim()))!.click();
    await settle();
    expect(lastGoals()).toBe("Erstes");
    type("talk-notes", "Ergänzt");
    await press(t.save);
    expect(goals()).toEqual(["Drittes", "Zweites", "Erstes"]);
    await o.view.undo();
    expect(goals()).toEqual(["Drittes", "Zweites", "Erstes"]);
  });

  it("says so when a talk holds nothing but its day", async () => {
    await savedOn(ids[0]!, "2026-11-12", { notes: "" });
    await savedOn(ids[0]!, "2026-11-13", { notes: "Neu" });
    await open(ids[0]!);
    expect(items().map((i) => texts(i).some((x) => x.includes("Ohne Eintrag")))).toEqual([false, true]);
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

describe("hiding what is known, while somebody looks at the screen", () => {
  const known = ["Alte Mitschrift", "Altes Ziel", "Noten:", t.admin.start[2]!];
  const knownIn = (root: FakeEl) => {
    const chips = root.querySelector(".classbinder-chips")!.all();
    const words = root.all().filter((e) => !chips.includes(e)).map((e) => e.textContent);
    return known.filter((k) => words.some((w) => w.includes(k)));
  };

  it("takes the earlier talks and the goals of the last time away too, says so, and brings everything back", async () => {
    const id = graded();
    await savedOn(id, "2026-11-12", { topics: [t.admin.start[2]!], notes: "Alte Mitschrift", goals: "Altes Ziel", grades: { on: "2026-11-12", subjects: [{ subject: "D", final: 4, exact: "3.7" }] } });
    await open(id);
    type("talk-notes", "Gerade getippt");
    type("talk-goals", "Neues Ziel");
    expect(knownIn(page())).toEqual(known);
    await press(t.hide);
    const hidden = page();
    expect(knownIn(hidden)).toEqual([]);
    expect(texts(hidden)).toEqual(expect.arrayContaining([t.hidden, t.hiddenGoals, t.hiddenHistory]));
    expect([field(hidden, "talk-notes").value, field(hidden, "talk-goals").value]).toEqual(["Gerade getippt", "Neues Ziel"]);
    await press(t.show);
    expect(knownIn(page())).toEqual(known);
    expect(texts(page())).not.toContain(t.hiddenHistory);
  });
});

describe("a talk of the past in the form", () => {
  const grades = (on: string, final: number, exact: string) => ({ on, subjects: [{ subject: "D", final, exact }] });
  const cells = () => page().querySelector(".classbinder-talk-grades")?.all().map((e) => e.textContent).filter(Boolean);
  const heading = (root: FakeEl) => root.all().find((e) => e.tag === "h3")!.textContent;
  const edit = async (date: string) => {
    button(page(), t.edit(shownDate(date))).click();
    await settle();
  };

  it("has its day in the title and the grades noted then beside those of the talk before", async () => {
    const id = graded();
    await savedOn(id, "2026-09-24", { grades: grades("2026-09-24", 5, "4.9") });
    await savedOn(id, "2026-11-12", { grades: grades("2026-11-12", 4, "3.7") });
    await open(id);
    expect(heading(page())).toBe(t.title(labelOf(o.view, id)));
    await edit("2026-11-12");
    // These goals are not new any more; those of the time before were none.
    expect(texts(page().querySelector(".classbinder-talk-goals")!)).toEqual(["Ziele vom letzten Mal", shownDate("2026-09-24"), t.noGoals, "Ziele"]);
    expect(heading(page())).toBe(`Gespräch vom 12.11.2026 mit ${labelOf(o.view, id)}`);
    expect(cells()).toEqual(["Fach", "Am 12.11.", "Genau", "Am 24.09.", "D", "4", "3,7", "5 (4,9)"]);
    await press(t.another);
    expect(heading(page())).toBe(t.title(labelOf(o.view, id)));
    expect(cells()).toContain("Heute");
  });

  it("says when no grades were noted then, and never notes those of today in their place", async () => {
    const id = graded();
    await savedOn(id, "2026-11-12", {});
    await open(id);
    await edit("2026-11-12");
    expect(cells()).toBeUndefined();
    expect(texts(page())).toContain(t.noGradesThen);
    expect(field(page(), "talk-grades")).toBeUndefined();
    type("talk-notes", "Ergänzt");
    await press(t.save);
    expect(saved(id)[0]).toMatchObject({ notes: "Ergänzt" });
    expect(saved(id)[0]).not.toHaveProperty("grades");
  });

  it("does not note the grades of today either when a talk of today is moved to an earlier day", async () => {
    const id = graded();
    await open(id);
    const box = field(page(), "talk-grades");
    box.checked = false;
    box.fire("change");
    type("talk-notes", "a");
    await press(t.save);
    const again = field(page(), "talk-grades");
    again.checked = true;
    again.fire("change");
    const date = field(page(), "talk-date");
    date.value = "2026-11-12";
    date.fire("change");
    date.fire("blur");
    await settle();
    await press(t.save);
    expect(saved(id)[0]).toMatchObject({ date: "2026-11-12" });
    expect(saved(id)[0]).not.toHaveProperty("grades");
    expect(texts(page())).toContain(t.isSaved);
  });

  it("keeps the noted grades whatever is changed, and offers the way back to a new talk at any time", async () => {
    const id = graded();
    const noted = grades("2026-11-12", 4, "3.7");
    await savedOn(id, "2026-11-12", { grades: noted });
    await open(id);
    await edit("2026-11-12");
    type("talk-notes", "Ergänzt");
    expect(button(page(), t.another).classes.has("classbinder-hidden")).toBe(false);
    await press(t.another);
    expect(saved(id)).toHaveLength(1);
    expect(saved(id)[0]).toMatchObject({ notes: "Ergänzt", grades: noted });
    expect(field(page(), "talk-notes").value).toBe("");
  });

  it("shows only the remarks from the talk before it up to its own day", async () => {
    const id = graded();
    const remark = (date: string) => ({ studentId: id, courseId: "AX23-D", date, note: `am ${date}` });
    o.elsewhere(REMARKS, () => JSON.stringify(["2026-09-01", "2026-09-24", "2026-10-15", "2026-11-12", "2026-11-13"].map(remark)));
    await o.view.reload(false);
    const shownRemarks = () => page().querySelector(".classbinder-remarks")!.all().map((e) => e.textContent).filter((x) => x.startsWith("am ")).map((x) => x.slice(3));
    await savedOn(id, "2026-11-12", {});
    await open(id);
    await edit("2026-11-12");
    expect(shownRemarks()).toEqual(["2026-11-12", "2026-10-15", "2026-09-24", "2026-09-01"]);
    expect(texts(page())).toContain("Bemerkungen im Halbjahr bis zum 12.11.");
    await savedOn(id, "2026-09-24", {});
    await o.view.redrawTalk();
    expect(shownRemarks()).toEqual(["2026-11-12", "2026-10-15", "2026-09-24"]);
    expect(texts(page())).toContain("Bemerkungen vom 24.09. bis zum 12.11.");
  });
});

describe("changing the person with something unsaved", () => {
  /** Everything on the page that can be read, seen or heard. */
  const everything = () => page().all().flatMap((e) => [e.textContent, ...Object.values(e.attrs)]).join("\n");

  it("says that it was saved without the name, and undo brings back that talk, not the one that is open", async () => {
    const first = labelOf(o.view, ids[0]!);
    await open(ids[0]!);
    type("talk-notes", "Für die erste");
    await press(t.next);
    expect(o.view.mode).toMatchObject({ studentId: ids[1] });
    expect(o.view.status).toEqual({ message: "Voriges Gespräch gespeichert.", canUndo: true });
    // The next person may be looking at the screen already.
    expect(everything()).toContain("Voriges Gespräch gespeichert.");
    expect(everything()).not.toContain(first);
    expect(everything()).not.toContain(ids[0]!);
    type("talk-notes", "Für die zweite");
    await o.view.undo();
    await settle();
    expect(everything()).not.toContain(first);
    expect(everything()).not.toContain(ids[0]!);
    expect([saved(ids[0]!), saved(ids[1]!)]).toEqual([[], []]);
    expect(field(page(), "talk-notes").value).toBe("Für die zweite");
    await press(t.previous);
    expect(field(page(), "talk-notes").value).toBe("Für die erste");
  });

  it("leaves the name out too when the next person is opened while the talk that was left is still being saved", async () => {
    await open(ids[0]!);
    type("talk-notes", "Für die erste");
    o.view.escape();
    o.view.render();
    await open(ids[1]!);
    expect(o.view.status).toEqual({ message: "Voriges Gespräch gespeichert.", canUndo: true });
  });

  it("still names the person on the way back to the notes", async () => {
    await open(ids[0]!);
    type("talk-notes", "Für die erste");
    o.view.escape();
    o.view.render();
    await settle();
    expect(o.view.status).toEqual({ message: t.saved(shownDate(today()), labelOf(o.view, ids[0]!)), canUndo: true });
  });

  it("names the open talk once that was saved in the background, as undo then takes back that one", async () => {
    await open(ids[0]!);
    type("talk-notes", "Für die erste");
    await press(t.next);
    type("talk-notes", "Für die zweite");
    await saveTalkQuietly(o.view);
    expect(o.view.status).toEqual({ message: t.saved(shownDate(today()), labelOf(o.view, ids[1]!)), canUndo: true });
    await o.view.undo();
    expect([saved(ids[0]!).length, saved(ids[1]!).length]).toEqual([1, 0]);
  });

  it("says nothing when nothing was saved", async () => {
    await open(ids[0]!);
    await press(t.next);
    expect(o.view.status).toBeNull();
  });

  it("keeps what was added to a saved talk when that is undone, also when the person is open again", async () => {
    await savedOn(ids[0]!, today(), { notes: "Alt" });
    await open(ids[0]!);
    button(page(), t.edit(shownDate(today()))).click();
    await settle();
    type("talk-notes", "Alt und neu");
    await press(t.next);
    await press(t.previous);
    await o.view.undo();
    await settle();
    expect(saved(ids[0]!).map((talk) => talk.notes)).toEqual(["Alt"]);
    expect(field(page(), "talk-notes").value).toBe("Alt und neu");
  });
});

describe("an earlier talk in the list", () => {
  it("shows day, topics and goals; what was said and the grades unfold by a button that says its state", async () => {
    const id = ids[0]!;
    await savedOn(id, "2026-11-12", { topics: ["Praktikum"], notes: "Lang", goals: "Bewerben", grades: { on: "2026-11-12", subjects: [{ subject: "D", final: 4, exact: "3.7" }] } });
    await savedOn(id, "2026-09-24", { notes: "", goals: "Nur ein Ziel" });
    await open(id);
    const items = () => page().querySelectorAll(".classbinder-talk-item");
    const item = items()[0]!;
    const fold = () => item.all().find((e) => "aria-expanded" in e.attrs)!;
    const visible = () => {
      const closed = item.querySelectorAll(".classbinder-hidden").flatMap((e) => [e, ...e.all()]);
      return item.all().filter((e) => !closed.includes(e)).map((e) => e.textContent).join(" ");
    };
    expect(fold().tag).toBe("button");
    expect(visible()).toMatch(/12\.11\.2026.*Praktikum.*Bewerben/);
    expect(visible()).not.toMatch(/Lang|Noten:/);
    fold().click();
    expect(fold().attrs["aria-expanded"]).toBe("true");
    expect(visible()).toMatch(/Noten: D 4 \(3,7\).*Lang/);
    // Still open when the page is drawn anew.
    expect(items()[0]!.querySelector('[aria-expanded="true"]')).not.toBeNull();
    fold().click();
    expect(visible()).not.toContain("Lang");
    // Nothing to unfold: no button that does nothing.
    expect(items()[1]!.all().some((e) => "aria-expanded" in e.attrs)).toBe(false);
  });
});

describe("the page of a talk on a phone and at a computer", () => {
  it("folds the grades and remarks on a phone until they are wanted, also for the next person", async () => {
    await open(ids[0]!);
    const side = () => page().querySelector(".classbinder-talk-side")!;
    const fold = () => side().querySelector(".classbinder-talk-fold")!;
    expect([side().classes.has("is-folded"), fold().attrs["aria-expanded"]]).toEqual([true, "false"]);
    fold().click();
    await press(t.next);
    expect([side().classes.has("is-folded"), fold().attrs["aria-expanded"]]).toEqual([false, "true"]);
    await press(t.hide);
    expect(side().classes.has("is-folded")).toBe(false);
    expect(side().querySelector(".classbinder-talk-fold")).toBeNull();
  });

  it("puts the cursor into the notes at a computer, not where a keyboard would jump up", async () => {
    // The stand-in view draws no page of its own.
    const draw = () => {
      o.view.contentEl.empty();
      if (o.view.mode.kind === "talk") renderTalkPage(o.view, o.view.contentEl, o.view.mode);
    };
    o.view.renderPage = draw;
    const focusedKey = async (action: () => Promise<unknown>) => {
      focused.el = null;
      await action();
      return (focused.el as FakeEl | null)?.attrs["data-key"] ?? null;
    };
    const platform = Platform as { isMobile: boolean };
    expect(await focusedKey(() => open(ids[0]!))).toBe("talk-notes");
    expect(await focusedKey(() => press(t.next))).toBe("talk-notes");
    platform.isMobile = true;
    try {
      expect(await focusedKey(() => press(t.next))).toBeNull();
    } finally {
      platform.isMobile = false;
    }
  });

  it("lets the text fields grow with their text", async () => {
    await open(ids[0]!);
    type("talk-notes", "Eine\nZwei\nDrei");
    const area = field(page(), "talk-notes");
    expect(area.parent!.attrs["data-text"]).toBe("Eine\nZwei\nDrei");
    area.value = "Neu";
    area.fire("input");
    expect(area.parent!.attrs["data-text"]).toBe("Neu");
  });
});

describe("the look of a talk", () => {
  const css = readFileSync("plugin/styles.css", "utf8");
  const rule = (selector: string): string => css.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";
  const looks: [string, string, string[], string[]][] = [
    ["a field and the copy of its text lie in one cell", ".classbinder-talk-grow::after,\n.classbinder-view .classbinder-talk-area", ["grid-area: 1 / 1", "white-space: pre-wrap"], []],
    ["the copy is measured, not seen", ".classbinder-talk-grow::after", ["content: attr(data-text)", "visibility: hidden"], []],
    ["no frame around the goals", ".classbinder-talk-goals", ["gap: var(--size-4-5)"], ["border"]],
    ["the goals of the last time on a ground of their own, without a line", ".classbinder-talk-last", ["background: var(--background-secondary)", "padding:"], ["border-inline"]],
    ["topics, goals and notes of a talk begin below its day, with the arrow before them", ".classbinder-talk-item", ["padding-inline-start: calc(var(--size-4-4) + var(--icon-s) + var(--size-4-1))"], []],
    ["the arrow stands in that space", ".classbinder-view .classbinder-talk-item-title", ["margin-inline-start: calc(-1 * (var(--icon-s) + var(--size-4-1)))"], []],
    ["where the fields are filled, that block is not", "body:is(.theme-dark, .is-mobile) .classbinder-talk-last", ["background: transparent", "border-color: var(--background-modifier-border)"], []],
    ["the tick is as large as the other text", ".classbinder-talk-form :is(.classbinder-check, .classbinder-talk-state)", ["font-size: var(--font-ui-small)"], []],
    ["a subject is a large target", ".classbinder-view .classbinder-talk-grades .classbinder-groups-link", ["min-height: 40px", "width: 100%"], []],
  ];
  it("is as described", () => {
    for (const [name, selector, has, hasNot] of looks) {
      const found = rule(selector);
      for (const part of has) expect(found, name).toContain(part);
      for (const part of hasNot) expect(found, name).not.toContain(part);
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
