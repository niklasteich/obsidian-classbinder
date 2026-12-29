/** The page "Gespräch mit …": the grades and remarks on the left, what is written on the right, the earlier talks below. */
import { setTooltip } from "obsidian";
import { messages } from "../../src/core/index.js";
import { backBar, group, groupNote, rowIcon } from "./admin-rows.js";
import { neighbour } from "./conversation.js";
import { currentIds, labelOf } from "./lists-people.js";
import { openGradeView, openTalk } from "./talk-actions.js";
import { foldButton } from "./talk-fold.js";
import { draftFor, isPast, talksOf } from "./talk-state.js";
import { renderTalkForm } from "./talk-form.js";
import { gradesNow, remarksSince, shownExact, type TalkCourses } from "./talk-grades.js";
import { renderTalkHistory } from "./talk-history.js";
import { talkBefore, type SubjectGrade, type Talk } from "./talks.js";
import { plainDate, shortDate } from "./view-helpers.js";
import { renderStatus } from "./view-widgets.js";
import type { Mode } from "./view-shared.js";
import type { GradesView } from "./view.js";

const text = messages.plugin;
const t = messages.plugin.talks;
type TalkMode = Extract<Mode, { kind: "talk" }>;

/** What stands beside the form. */
interface Beside {
  courses: TalkCourses;
  /** The talk before the one in the form. */
  last: Talk | undefined;
  /** The talk in the form when it is one of an earlier day. */
  past: Talk | null;
}

export function renderTalkPage(view: GradesView, root: HTMLElement, mode: TalkMode): void {
  const { studentId } = mode;
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-talk" });
  backBar(main, mode.from === "notes" ? text.tabs.notes : text.tabs.grades, () => view.escape());
  const draft = draftFor(view, studentId);
  const past = isPast(view, studentId, draft) ? draft.talk : null;
  renderHead(view, main, mode, past);
  for (const problem of view.talks.problems) groupNote(main, problem);
  const last = talkBefore(talksOf(view, studentId), draft.talk);
  const columns = main.createDiv({ cls: "classbinder-talk-columns" });
  const left = columns.createDiv({ cls: "classbinder-talk-side" });
  if (view.talkCourses?.studentId === studentId) renderSide(view, left, { courses: view.talkCourses, last, past });
  const drawState = renderTalkForm(view, columns.createDiv({ cls: "classbinder-talk-form" }), studentId, draft, last);
  renderTalkHistory(view, main, studentId, draft.talk.id);
  renderStatus(view, root);
  view.drawTalkState = () => {
    drawState();
    root.querySelector(".classbinder-status")?.remove();
    renderStatus(view, root);
  };
}

function renderHead(view: GradesView, main: HTMLElement, mode: TalkMode, past: Talk | null): void {
  const ids = currentIds(view, mode.className);
  const head = main.createDiv({ cls: "classbinder-admin-head" });
  const titles = head.createDiv();
  const name = labelOf(view, mode.studentId);
  titles.createEl("h3", { text: past ? t.titleOfPast(name, plainDate(past.date)) : t.title(name) });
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

/** The grades and remarks; on a phone one line that unfolds them. */
function renderSide(view: GradesView, left: HTMLElement, beside: Beside): void {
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
  const head = left.querySelector<HTMLElement>(".classbinder-group-head")!;
  const onToggle = (isOpen: boolean) => {
    view.unfoldsTalkGrades = isOpen;
    left.toggleClass("is-folded", !isOpen);
  };
  const fold = foldButton(head, { cls: "classbinder-talk-fold", key: "talk-fold", isOpen: view.unfoldsTalkGrades, onToggle });
  fold.createSpan({ text: t.fold });
  head.prepend(fold);
  if (beside.past) renderGradesThen(box, beside.past, beside.last);
  else renderGradesNow(view, box, beside);
  renderRemarks(left, beside);
}

function renderGradesNow(view: GradesView, box: HTMLElement, { courses, last }: Beside): void {
  const rows = gradesNow(courses);
  if (rows.length === 0) return void groupNote(box, t.noSubjects);
  const body = gradeTable(box, t.columns.today, last);
  for (const { course, grade } of rows) {
    const subject = gradeRow(body, grade, last).createEl("button", { cls: "classbinder-groups-link", text: course.subject, attr: { type: "button", "aria-label": t.openGrades(course.subject) } });
    setTooltip(subject, t.openGrades(course.subject));
    subject.addEventListener("click", () => void openGradeView(view, course, courses.studentId));
  }
}

/** The grades noted with a past talk, never those of today. The subjects are no links: the grade view shows today. */
function renderGradesThen(box: HTMLElement, { grades }: Talk, last: Talk | undefined): void {
  if (!grades) return void groupNote(box, t.noGradesThen);
  const body = gradeTable(box, t.columns.last(shortDate(grades.on)), last);
  for (const grade of grades.subjects) gradeRow(body, grade, last).setText(grade.subject);
}

function gradeTable(box: HTMLElement, day: string, last: Talk | undefined): HTMLElement {
  const table = box.createEl("table", { cls: "classbinder-talk-grades" });
  const head = table.createEl("thead").createEl("tr");
  const lastTitle = last?.grades ? t.columns.last(shortDate(last.grades.on)) : t.columns.noLast;
  for (const title of [t.columns.subject, day, t.columns.exact, lastTitle]) head.createEl("th", { text: title, attr: { scope: "col" } });
  return table.createEl("tbody");
}

/** One subject beside its grade of the talk before; returns the empty cell for its name. */
function gradeRow(body: HTMLElement, grade: SubjectGrade, last: Talk | undefined): HTMLElement {
  const tr = body.createEl("tr");
  const subject = tr.createEl("th", { attr: { scope: "row" } });
  const before = last?.grades?.subjects.find((g) => g.subject === grade.subject);
  tr.createEl("td", { cls: "classbinder-talk-final", text: String(grade.final ?? text.empty) });
  tr.createEl("td", { text: shownExact(grade) ?? text.empty });
  tr.createEl("td", { cls: "classbinder-muted", text: before ? t.gradeOf(before.final, shownExact(before)) : text.empty });
  return subject;
}

function remarksTitle({ past, last }: Beside): string {
  if (past) return last ? t.remarksBetween(shortDate(last.date), shortDate(past.date)) : t.remarksOfTermUntil(shortDate(past.date));
  return last ? t.remarksSince(shortDate(last.date)) : t.remarksOfTerm;
}

function renderRemarks(left: HTMLElement, beside: Beside): void {
  const { courses, last, past } = beside;
  const box = group(left, remarksTitle(beside));
  if (courses.unreadable.length > 0) groupNote(box, t.unreadableSubjects(courses.unreadable.join(", ")));
  const remarks = remarksSince(courses, last?.date ?? null, past?.date ?? null);
  if (remarks.length === 0) return void groupNote(box, t.noRemarks);
  const list = box.createEl("ul", { cls: "classbinder-remarks classbinder-talk-remarks" });
  for (const remark of remarks) {
    const item = list.createEl("li");
    item.createSpan({ cls: "classbinder-remark-date", text: shortDate(remark.date) });
    item.createSpan({ text: remark.note });
    item.createSpan({ cls: "classbinder-muted", text: remark.subject });
  }
}
