/** What is written in a talk: date, topics to tap, what was said and the goals. Every key goes into the draft at once. */
import { messages } from "../../src/core/index.js";
import { actionButton } from "./admin-rows.js";
import { ConfirmModal } from "./form-modal.js";
import { discardDraft, editTalk, saveTalk } from "./talk-actions.js";
import { isDraftSaved, isDraftUnsaved, isPast } from "./talk-state.js";
import type { TalkDraft } from "./talk-draft.js";
import { TALK_TEXT_MAX, toggleTopic, type Talk } from "./talks.js";
import { shownDate, today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.talks;

/** Returns what draws the buttons and the line beside them anew. */
export function renderTalkForm(view: GradesView, form: HTMLElement, studentId: string, draft: TalkDraft, last: Talk | undefined): () => void {
  const change = (next: Partial<Talk>) => {
    draft.talk = { ...draft.talk, ...next };
    draft.isHeld = false;
    drawState();
  };
  renderDate(view, form, draft, change);
  renderTopics(view, form, draft, change);
  textField(form, { key: "talk-notes", label: t.notes, rows: 10, value: draft.talk.notes, onInput: (notes) => change({ notes }) });
  const goals = form.createDiv({ cls: "classbinder-talk-goals" });
  if (last) renderLastGoals(goals, last, view.hidesTalkGrades);
  const goalsLabel = last && !isPast(view, studentId, draft) ? t.newGoals : t.goals;
  textField(goals, { key: "talk-goals", label: goalsLabel, rows: 6, value: draft.talk.goals, onInput: (typed) => change({ goals: typed }) });
  // A past talk without grades gets none: those of today are not its own.
  if (draft.talk.grades || !isPast(view, studentId, draft)) renderKeepGrades(form, draft, () => change({}));
  const drawState = renderActions(view, form, studentId, draft);
  drawState();
  return drawState;
}

/** The goals of the talk before, to read only. */
function renderLastGoals(parent: HTMLElement, last: Talk, isHidden: boolean): void {
  const block = parent.createDiv({ cls: "classbinder-talk-last" });
  if (isHidden) return void block.createDiv({ cls: "classbinder-muted", text: t.hiddenGoals });
  const head = block.createDiv({ cls: "classbinder-talk-last-head" });
  head.createSpan({ cls: "classbinder-field-label", text: t.lastGoals });
  head.createSpan({ cls: "classbinder-field-label", text: shownDate(last.date) });
  const hasGoals = last.goals !== "";
  block.createDiv({ cls: hasGoals ? "classbinder-talk-text" : "classbinder-muted", text: hasGoals ? last.goals : t.noGoals });
}

function renderDate(view: GradesView, form: HTMLElement, draft: TalkDraft, change: (next: Partial<Talk>) => void): void {
  const label = form.createEl("label", { cls: "classbinder-talk-date" });
  label.createSpan({ cls: "classbinder-field-label", text: messages.plugin.date });
  const input = label.createEl("input", { type: "date", attr: { max: today(), "data-key": "talk-date" } });
  input.value = draft.talk.date;
  input.addEventListener("change", () => {
    if (!input.value) return void (input.value = draft.talk.date);
    change({ date: input.value });
  });
  // What stands beside the form ("last time") goes by the date; it is drawn again once the field is left, not while a year is typed.
  const drawn = draft.talk.date;
  input.addEventListener("blur", () => draft.talk.date !== drawn && void view.redrawTalk());
}

/** The topics of the administration, and those of this talk that are no longer in the list. */
function renderTopics(view: GradesView, form: HTMLElement, draft: TalkDraft, change: (next: Partial<Talk>) => void): void {
  const field = form.createDiv({ cls: "classbinder-field" });
  field.createSpan({ cls: "classbinder-field-label", text: t.topics });
  const topics = [...new Set([...view.topics.texts, ...draft.talk.topics])];
  if (topics.length === 0) return void field.createDiv({ cls: "classbinder-muted", text: t.noTopics });
  const chips = field.createDiv({ cls: "classbinder-chips", attr: { role: "group", "aria-label": t.topics } });
  for (const topic of topics) {
    const chip = chips.createEl("button", { cls: "classbinder-button classbinder-chip", text: topic, attr: { type: "button" } });
    const mark = () => {
      const isOn = draft.talk.topics.includes(topic);
      chip.toggleClass("is-active", isOn);
      chip.setAttr("aria-pressed", String(isOn));
    };
    mark();
    chip.addEventListener("click", () => {
      change({ topics: toggleTopic(draft.talk.topics, topic) });
      mark();
    });
  }
}

/** The field grows with its text: the copy in `data-text`, drawn unseen by the styles in the same cell, gives it its height. */
function textField(parent: HTMLElement, field: { key: string; label: string; rows: number; value: string; onInput: (text: string) => void }): void {
  const label = parent.createEl("label", { cls: "classbinder-field" });
  label.createSpan({ cls: "classbinder-field-label", text: field.label });
  const grow = label.createDiv({ cls: "classbinder-talk-grow" });
  const area = grow.createEl("textarea", { cls: "classbinder-talk-area", attr: { rows: String(field.rows), maxlength: String(TALK_TEXT_MAX), "data-key": field.key } });
  area.value = field.value;
  const fit = () => grow.setAttr("data-text", area.value);
  fit();
  area.addEventListener("input", () => {
    fit();
    field.onInput(area.value);
  });
}

/** Grades noted on another day stay those of that day. */
function renderKeepGrades(form: HTMLElement, draft: TalkDraft, onChange: () => void): void {
  const label = form.createEl("label", { cls: "classbinder-check" });
  const box = label.createEl("input", { type: "checkbox", attr: { "data-key": "talk-grades" } });
  box.checked = draft.keepsGrades;
  const noted = draft.talk.grades?.on;
  label.createSpan({ text: noted ? t.keepNotedGrades(shownDate(noted)) : t.keepGrades });
  box.addEventListener("change", () => {
    draft.keepsGrades = box.checked;
    onChange();
  });
}

/** Save, discard and the line that says whether everything is saved. Returns what draws them anew. */
function renderActions(view: GradesView, form: HTMLElement, studentId: string, draft: TalkDraft): () => void {
  const actions = form.createDiv({ cls: "classbinder-talk-actions" });
  const save = actionButton(actions, { label: t.save, icon: "check", isPrimary: true, key: "talk-save", onClick: () => void saveTalk(view, studentId) });
  const discard = actionButton(actions, { label: t.discard, icon: "x", isPrimary: false, onClick: () => askDiscard(view, studentId) });
  const another = actionButton(actions, { label: t.another, icon: "plus", isPrimary: false, onClick: () => void editTalk(view, studentId, null) });
  const state = actions.createSpan({ cls: "classbinder-muted classbinder-talk-state" });
  const draw = () => {
    const isUnsaved = isDraftUnsaved(view, studentId, draft);
    const isSaved = isDraftSaved(view, studentId, draft);
    save.disabled = !isUnsaved;
    discard.toggleClass("classbinder-hidden", !isUnsaved);
    // In a past talk it is the way back to one of today, so it is always there.
    another.toggleClass("classbinder-hidden", !isSaved && !isPast(view, studentId, draft));
    state.setText(isUnsaved ? t.unsaved : isSaved ? t.isSaved : "");
  };
  return draw;
}

function askDiscard(view: GradesView, studentId: string): void {
  new ConfirmModal(view.app, t.discardTitle, [t.discardLine], t.discard, async () => discardDraft(view, studentId)).open();
}
