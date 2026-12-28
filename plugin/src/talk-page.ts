/** The page "Gespräch mit …": the grades and remarks on the left, what is written on the right, the earlier talks below. */
import { setTooltip } from "obsidian";
import { messages } from "../../src/core/index.js";
import { actionButton, backBar, group, groupNote, rowIcon } from "./admin-rows.js";
import { neighbour } from "./conversation.js";
import { currentIds, labelOf } from "./lists-people.js";
import { openGradeView, openTalk } from "./talk-actions.js";
import { draftFor, talksOf } from "./talk-state.js";
import { renderTalkForm } from "./talk-form.js";
import { gradesNow, remarksSince, shownExact, type TalkCourses } from "./talk-grades.js";
import { renderTalkHistory } from "./talk-history.js";
import { talkBefore, type Talk } from "./talks.js";
import { shortDate } from "./view-helpers.js";
import { renderStatus } from "./view-widgets.js";
import { TALK_ICON, type Mode } from "./view-shared.js";
import type { GradesView } from "./view.js";

const text = messages.plugin;
const t = messages.plugin.talks;
type TalkMode = Extract<Mode, { kind: "talk" }>;

export function renderTalkPage(view: GradesView, root: HTMLElement, mode: TalkMode): void {
  const { studentId } = mode;
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-talk" });
  backBar(main, mode.from === "notes" ? text.tabs.notes : text.tabs.grades, () => view.escape());
  renderHead(view, main, mode);
  for (const problem of view.talks.problems) groupNote(main, problem);
  const draft = draftFor(view, studentId);
  const last = talkBefore(talksOf(view, studentId), draft.talk);
  const columns = main.createDiv({ cls: "classbinder-talk-columns" });
  const left = columns.createDiv({ cls: "classbinder-talk-side" });
  if (view.talkCourses?.studentId === studentId) renderGrades(view, left, view.talkCourses, last);
  renderTalkForm(view, columns.createDiv({ cls: "classbinder-talk-form" }), studentId, draft, last);
  renderTalkHistory(view, main, studentId, draft.talk.id);
  renderStatus(view, root);
}

function renderHead(view: GradesView, main: HTMLElement, mode: TalkMode): void {
  const ids = currentIds(view, mode.className);
  const head = main.createDiv({ cls: "classbinder-admin-head" });
  const titles = head.createDiv();
  titles.createEl("h3", { text: t.title(labelOf(view, mode.studentId)) });
  titles.createDiv({ cls: "classbinder-muted", text: text.groups.rowClass(mode.className) });
  // Somebody who has left the class is still shown, but has no neighbours.
  const index = ids.indexOf(mode.studentId);
  if (index < 0 || ids.length < 2) return;
  const nav = head.createDiv({ cls: "classbinder-actions" });
  const step = (icon: string, label: string, by: 1 | -1) => {
    const button = rowIcon(nav, icon, label, label, () => void openTalk(view, { ...mode, studentId: neighbour(ids, mode.studentId, by)! }));
    button.setAttr("data-key", `talk-step:${by}`);
  };
  step("chevron-left", t.previous, -1);
  nav.createSpan({ cls: "classbinder-muted", text: text.conversation.position(index + 1, ids.length) });
  step("chevron-right", t.next, 1);
}

function renderGrades(view: GradesView, left: HTMLElement, courses: TalkCourses, last: Talk | undefined): void {
  const isHidden = view.hidesTalkGrades;
  const box = group(left, t.gradesTitle, {
    label: isHidden ? t.show : t.hide,
    icon: isHidden ? "eye" : "eye-off",
    isPrimary: false,
    key: "talk-hide",
    onClick: () => {
      view.hidesTalkGrades = !isHidden;
      view.render();
    },
  });
  if (isHidden) return void groupNote(box, t.hidden);
  const rows = gradesNow(courses);
  if (rows.length === 0) groupNote(box, t.noSubjects);
  else gradeTable(view, box, courses.studentId, rows, last);
  if (courses.unreadable.length > 0) groupNote(box, t.unreadableSubjects(courses.unreadable.join(", ")));
  renderRemarks(left, courses, last);
}

function gradeTable(view: GradesView, box: HTMLElement, studentId: string, rows: ReturnType<typeof gradesNow>, last: Talk | undefined): void {
  const table = box.createEl("table", { cls: "classbinder-talk-grades" });
  const head = table.createEl("thead").createEl("tr");
  const lastTitle = last?.grades ? t.columns.last(shortDate(last.grades.on)) : t.columns.noLast;
  for (const title of [t.columns.subject, t.columns.today, t.columns.exact, lastTitle]) head.createEl("th", { text: title, attr: { scope: "col" } });
  const body = table.createEl("tbody");
  for (const { course, grade } of rows) {
    const tr = body.createEl("tr");
    const subject = tr.createEl("th", { attr: { scope: "row" } }).createEl("button", { cls: "classbinder-groups-link", text: course.subject, attr: { type: "button", "aria-label": t.openGrades(course.subject) } });
    setTooltip(subject, t.openGrades(course.subject));
    subject.addEventListener("click", () => void openGradeView(view, course, studentId));
    const before = last?.grades?.subjects.find((g) => g.subject === course.subject);
    tr.createEl("td", { cls: "classbinder-talk-final", text: String(grade.final ?? text.empty) });
    tr.createEl("td", { text: shownExact(grade) ?? text.empty });
    tr.createEl("td", { cls: "classbinder-muted", text: before ? t.gradeOf(before.final, shownExact(before)) : text.empty });
  }
}

function renderRemarks(left: HTMLElement, courses: TalkCourses, last: Talk | undefined): void {
  const box = group(left, last ? t.remarksSince(shortDate(last.date)) : t.remarksOfTerm);
  const remarks = remarksSince(courses, last?.date ?? null);
  if (remarks.length === 0) return void groupNote(box, t.noRemarks);
  const list = box.createEl("ul", { cls: "classbinder-remarks classbinder-talk-remarks" });
  for (const remark of remarks) {
    const item = list.createEl("li");
    item.createSpan({ cls: "classbinder-remark-date", text: shortDate(remark.date) });
    item.createSpan({ text: remark.note });
    item.createSpan({ cls: "classbinder-muted", text: remark.subject });
  }
}

/** Tells the class of somebody opened from the grades: that of the open course. */
export function talkButton(view: GradesView, parent: HTMLElement, studentId: string): void {
  const button = actionButton(parent, { label: t.hold, icon: TALK_ICON, isPrimary: false, onClick: () => void openTalk(view, { studentId, className: view.data!.course.className, from: "grades" }) });
  setTooltip(button, t.holdWith(labelOf(view, studentId)));
}
