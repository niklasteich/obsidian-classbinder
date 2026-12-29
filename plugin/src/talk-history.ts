/** The talks with a person, newest first; each can be changed and deleted. */
import { messages } from "../../src/core/index.js";
import { group, groupNote, rowIcon } from "./admin-rows.js";
import { foldButton } from "./talk-fold.js";
import { deleteTalk, editTalk } from "./talk-actions.js";
import { talksOf } from "./talk-state.js";
import { shownExact } from "./talk-grades.js";
import { hasContent, type Talk, type TalkGrades } from "./talks.js";
import { shownDate } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.talks;

/** `inForm`: the talk that is open in the form above. */
export function renderTalkHistory(view: GradesView, main: HTMLElement, studentId: string, inForm: string): void {
  const talks = talksOf(view, studentId);
  const box = group(main, t.history(talks.length));
  if (talks.length === 0) return void groupNote(box, t.noHistory);
  if (view.hidesTalkGrades) return void groupNote(box, t.hiddenHistory);
  for (const talk of talks) renderTalk(view, box, studentId, talk, talk.id === inForm);
}

/** Day, topics and goals are there at once; what was said and the grades unfold. */
function renderTalk(view: GradesView, box: HTMLElement, studentId: string, talk: Talk, isInForm: boolean): void {
  const day = shownDate(talk.date);
  const item = box.createEl("article", { cls: "classbinder-talk-item" });
  const head = item.createDiv({ cls: "classbinder-talk-item-head" });
  words(item, t.goals, talk.goals);
  const title = talk.notes === "" && !talk.grades ? head.createDiv() : unfolding(view, head, item, talk);
  title.createEl("strong", { text: day });
  const beside = [...talk.topics, ...(hasContent(talk) ? [] : [t.noEntry]), ...(isInForm ? [t.inForm] : [])];
  title.createSpan({ cls: "classbinder-muted", text: beside.map((part) => ` · ${part}`).join("") });
  const icons = head.createDiv({ cls: "classbinder-talk-icons" });
  if (!isInForm) rowIcon(icons, "pencil", t.edit(day), t.editTitle, () => void editTalk(view, studentId, talk));
  rowIcon(icons, "trash-2", t.delete(day), messages.plugin.textList.delete, () => void deleteTalk(view, studentId, talk));
}

/** The title as the button that shows and hides what was said and the grades. */
function unfolding(view: GradesView, head: HTMLElement, item: HTMLElement, talk: Talk): HTMLElement {
  const more = item.createDiv({ cls: "classbinder-talk-more" });
  if (talk.grades) more.createDiv({ cls: "classbinder-muted", text: gradesLine(talk.grades, talk.date) });
  words(more, t.notes, talk.notes);
  const onToggle = (isOpen: boolean) => {
    more.toggleClass("classbinder-hidden", !isOpen);
    if (isOpen) view.unfoldedTalks.add(talk.id);
    else view.unfoldedTalks.delete(talk.id);
  };
  const button = foldButton(head, { cls: "classbinder-talk-item-title", key: `talk-unfold:${talk.id}`, isOpen: view.unfoldedTalks.has(talk.id), onToggle });
  return button.createSpan();
}

function words(parent: HTMLElement, label: string, text: string): void {
  if (text === "") return;
  parent.createDiv({ cls: "classbinder-field-label", text: label });
  parent.createDiv({ cls: "classbinder-talk-text", text });
}

/** "Noten: D 2 (2,3) · E 3 (2,8)"; with the day where they were noted on another one. */
const gradesLine = (grades: TalkGrades, date: string): string =>
  t.notedGrades(grades.subjects.map((g) => `${g.subject} ${t.gradeOf(g.final, shownExact(g))}`).join(" · "), grades.on === date ? null : shownDate(grades.on));
