/** The talks with a person, newest first; each can be changed and deleted. */
import { messages } from "../../src/core/index.js";
import { group, groupNote, rowIcon } from "./admin-rows.js";
import { deleteTalk, editTalk } from "./talk-actions.js";
import { talksOf } from "./talk-state.js";
import { shownExact } from "./talk-grades.js";
import type { Talk, TalkGrades } from "./talks.js";
import { shownDate } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.talks;

/** `inForm`: the talk that is open in the form above. */
export function renderTalkHistory(view: GradesView, main: HTMLElement, studentId: string, inForm: string): void {
  const talks = talksOf(view, studentId);
  const box = group(main, t.history(talks.length));
  if (talks.length === 0) return void groupNote(box, t.noHistory);
  for (const talk of talks) renderTalk(view, box, studentId, talk, talk.id === inForm);
}

function renderTalk(view: GradesView, box: HTMLElement, studentId: string, talk: Talk, isInForm: boolean): void {
  const day = shownDate(talk.date);
  const item = box.createEl("article", { cls: "classbinder-talk-item" });
  const head = item.createDiv({ cls: "classbinder-talk-item-head" });
  const title = head.createDiv();
  title.createEl("strong", { text: day });
  title.createSpan({ cls: "classbinder-muted", text: [...talk.topics, ...(isInForm ? [t.inForm] : [])].map((part) => ` · ${part}`).join("") });
  const icons = head.createDiv({ cls: "classbinder-talk-icons" });
  if (!isInForm) rowIcon(icons, "pencil", t.edit(day), t.editTitle, () => void editTalk(view, studentId, talk));
  rowIcon(icons, "trash-2", t.delete(day), messages.plugin.textList.delete, () => void deleteTalk(view, studentId, talk));
  if (talk.grades && !view.hidesTalkGrades) item.createDiv({ cls: "classbinder-muted", text: gradesLine(talk.grades, talk.date) });
  for (const [label, words] of [[t.notes, talk.notes], [t.goals, talk.goals]] as const) {
    if (words === "") continue;
    item.createDiv({ cls: "classbinder-field-label", text: label });
    item.createDiv({ cls: "classbinder-talk-text", text: words });
  }
}

/** "Noten: D 2 (2,3) · E 3 (2,8)"; with the day where they were noted on another one. */
const gradesLine = (grades: TalkGrades, date: string): string =>
  t.notedGrades(grades.subjects.map((g) => `${g.subject} ${t.gradeOf(g.final, shownExact(g))}`).join(" · "), grades.on === date ? null : shownDate(grades.on));
