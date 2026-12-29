import type { GradesView } from "./view.js";
import { AssessmentModal, type AssessmentSetup, type Slot } from "./assessment-modal.js";
import { Notice } from "obsidian";
import { addAssessment, OccasionError, removeResults, setOccasionTopic, occasionTemplate, setOccasionResults, PARTICIPATION, type Mark } from "./grade-book.js";
import { button, renderStatus } from "./view-widgets.js";
import { courseScale, inputScalesOf, inputUnit, previewOf as resultPreview, rangeOf, resultOf } from "./marks.js";
import { detailLabel, type Row, type Table } from "./table-model.js";
import { entryRows } from "./entry-rows.js";
import { formatNumber, resolveProfile, type Entries } from "../../src/core/index.js";
import { shownDate, today } from "./view-helpers.js";
import { text } from "./view-shared.js";
import { inOrder } from "./view-write.js";
import { topicOfEntry } from "./topic.js";
import { startResultsImport } from "./view-results-import.js";

/** `studentId`: the entry list opens at that student (a click on their empty cell). */
export function startAssessment(view: GradesView, preselected?: string, studentId?: string, slotLabel?: string): void {
  if (!view.data || !view.store) return;
  if (view.isReadOnly) return void new Notice(text.termClosedNotice);
  const { profile } = resolveProfile(view.store.settings, view.data.course, "", view.store.gradeKeys);
  const lessonId = view.lessonCategory()?.id;
  const categories = profile.categories.filter((c) => c.isActive && c.id !== lessonId);
  if (categories.length === 0) {
    new Notice(text.noAssessmentCategory);
    return;
  }
  new AssessmentModal(view.app, categories, inputScalesOf(courseScale(view.store, view.data)), today(), (setup) => {
    view.mode = { kind: "assessment", setup };
    view.loadedResults = setup.occasion === null ? new Map<string, string>() : setupResults(view, setup);
    view.results = new Map(view.loadedResults);
    view.status = null;
    view.render();
    const own = studentId === undefined ? null : view.contentEl.querySelector<HTMLInputElement>(`input[data-student="${studentId}"]`);
    if (own) own.focus();
    else focusFirstInput(view);
  }, preselected, slots(view), slotLabel).open();
}

/** Per category the single assessments as the table shows them, and one further beyond the plan. */
export function slots(view: GradesView): Map<string, Slot[]> {
  const course = view.data!.course.id;
  const slots = new Map<string, Slot[]>();
  for (const column of view.table()?.columns ?? []) {
    if (column.id === PARTICIPATION) continue;
    const list = column.details.map((d): Slot => {
      if (d.date === null) return { label: d.label, occasion: null };
      const template = occasionTemplate(view.data!.entries, { courseId: course, categoryId: column.id, occasion: d.date });
      return { label: d.label, occasion: template ? d.date : null, date: template?.date, scale: template?.scale, max: template?.max, kind: template?.kind ?? "", topic: topicOfEntry(template) ?? "" };
    });
    list.push({ label: detailLabel(column.name, column.details.length + 1), occasion: null, isExtra: true });
    slots.set(column.id, list);
  }
  return slots;
}

/** Results already entered for an assessment, shown in the list to complete or change them. A value stored next to "not graded" does not count, so it is not offered; saving would make it count. */
function setupResults(view: GradesView, setup: AssessmentSetup): Map<string, string> {
  const results = new Map<string, string>();
  for (const e of view.data!.entries.entries) {
    if (e.courseId !== view.data!.course.id || e.categoryId !== setup.categoryId || (e.date ?? e.id) !== setup.occasion) continue;
    if (e.status === "excused") results.set(e.studentId, "excused");
    else if (e.status !== "notGraded" && e.value !== undefined) results.set(e.studentId, formatNumber(e.value));
  }
  return results;
}

function renderAssessmentBar(view: GradesView, root: HTMLElement, table: Table, setup: AssessmentSetup): void {
  const category = table.columns.find((c) => c.id === setup.categoryId)?.name ?? setup.categoryId;
  const unit = inputUnit(setup.scale, setup.max);
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  bar.createEl("h3", { cls: "classbinder-mode-title", text: `${view.courseName()} · ${text.assessmentHeader(setup.label, category, setup.kind, shownDate(setup.date))}` });
  bar.createDiv({ cls: "classbinder-meta", text: unit });
  const actions = bar.createDiv({ cls: "classbinder-actions" });
  button(view, actions, { label: text.cancel, onClick: () => view.leaveMode() });
  button(view, actions, { label: text.resultsImport.button, icon: "file-input", tooltip: text.resultsImport.buttonTooltip, onClick: () => startResultsImport(view, table, setup) });
  button(view, actions, { label: text.save, icon: "check", cta: true, onClick: () => void inOrder(view, () => saveAssessment(view, table, setup)) });
}

/** The switch "excused" of one student; while it is on, the input is off. */
function excusedSwitch(view: GradesView, item: HTMLElement, input: HTMLInputElement, row: Row): void {
  const value = view.results.get(row.studentId);
  const excused = button(view, item, {
    label: text.excused,
    pressed: value === "excused",
    onClick: () => {
      const isExcused = view.results.get(row.studentId) === "excused";
      if (isExcused) view.results.delete(row.studentId);
      else view.results.set(row.studentId, "excused");
      view.render();
    },
  });
  excused.addClass("classbinder-mark-wide");
  if (value === "excused") {
    excused.addClass("is-active");
    input.disabled = true;
  }
}

/** Typing keeps the result of the student and shows at once what it gives; Enter goes on, E excuses. */
function bindResultInput(view: GradesView, list: HTMLElement, input: HTMLInputElement, preview: HTMLElement, row: Row, setup: AssessmentSetup): void {
  const update = () => {
    if (input.disabled) return;
    const raw = input.value.trim();
    if (raw === "") view.results.delete(row.studentId);
    else view.results.set(row.studentId, raw);
    const shown = previewOf(view, row, setup, raw);
    preview.setText(shown.text);
    preview.toggleClass("classbinder-error-text", shown.isInvalid);
    if (shown.isInvalid) input.setAttr("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  };
  update();
  input.addEventListener("input", update);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const inputs = [...list.querySelectorAll<HTMLInputElement>("input.classbinder-result:not([disabled])")];
      inputs[inputs.indexOf(input) + 1]?.focus();
    } else if (event.key.toLowerCase() === "e" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      const inputs = [...list.querySelectorAll<HTMLInputElement>("input.classbinder-result:not([disabled])")];
      const next = inputs[inputs.indexOf(input) + 1]?.getAttribute("data-student");
      view.results.set(row.studentId, "excused");
      view.render();
      // The list is drawn anew; the keyboard goes on with the next person.
      if (next) view.contentEl.querySelector<HTMLInputElement>(`input[data-student="${next}"]`)?.focus();
    }
  });
}

function resultRow(view: GradesView, list: HTMLElement, row: Row, setup: AssessmentSetup): void {
  const item = list.createDiv({ cls: "classbinder-entry-row", attr: { role: "listitem" } });
  item.createDiv({ cls: "classbinder-name", text: row.label });
  const value = view.results.get(row.studentId);
  const input = item.createEl("input", {
    type: "text",
    cls: "classbinder-result",
    attr: { inputmode: "decimal", "aria-label": text.resultLabel(row.label, text.inputs[setup.scale]), "data-student": row.studentId },
  });
  input.value = typeof value === "string" && value !== "excused" ? value : "";
  excusedSwitch(view, item, input, row);
  const previewId = `classbinder-preview-${row.studentId}`;
  const preview = item.createDiv({ cls: "classbinder-muted classbinder-previously", attr: { id: previewId } });
  input.setAttr("aria-describedby", previewId);
  bindResultInput(view, list, input, preview, row, setup);
}

/** Who gets a field; whoever has a result here, typed or saved, keeps it. */
const resultRows = (view: GradesView, table: Table, setup: AssessmentSetup): Row[] =>
  entryRows(view, table, setup.date, (id) => view.results.has(id) || view.loadedResults.has(id));

export function renderAssessment(view: GradesView, root: HTMLElement, table: Table, setup: AssessmentSetup): void {
  renderAssessmentBar(view, root, table, setup);
  const list = root.createDiv({ cls: "classbinder-entry-list is-result", attr: { role: "list" } });
  for (const row of resultRows(view, table, setup)) resultRow(view, list, row, setup);
  root.createDiv({ cls: "classbinder-help classbinder-muted", text: text.assessmentHelp });
  renderStatus(view, root);
}

function focusFirstInput(view: GradesView): void {
  window.setTimeout(() => view.contentEl.querySelector<HTMLInputElement>("input.classbinder-result")?.focus(), 0);
}

function parseResult(view: GradesView, raw: string, setup: AssessmentSetup, row: Row): number | null {
  return resultOf(raw, setup.scale, setup.max, row.student.profile.allowsDecimalGrades);
}

export function previewOf(view: GradesView, row: Row, setup: AssessmentSetup, raw: string): { text: string; isInvalid: boolean } {
  if (raw === "") return { text: "", isInvalid: false };
  const value = parseResult(view, raw, setup, row);
  if (value === null) return { text: rangeOf(setup.scale, setup.max, row.student.profile.allowsDecimalGrades), isInvalid: true };
  const key = view.store!.gradeKeys.find((k) => k.id === row.student.profile.gradeKeyId);
  return { text: resultPreview(value, setup.scale, setup.max, key), isInvalid: false };
}

/** Not saved: the list comes back with what was typed; a result somebody else changed meanwhile shows its new value unless it was typed over here. */
function returnToEntry(view: GradesView, setup: AssessmentSetup): void {
  const now = setup.occasion === null ? new Map<string, string>() : setupResults(view, setup);
  const isUntouched = (id: string) => view.results.get(id) === view.loadedResults.get(id);
  for (const id of new Set([...view.loadedResults.keys(), ...now.keys()])) {
    if (!isUntouched(id)) continue;
    const value = now.get(id);
    if (value === undefined) view.results.delete(id);
    else view.results.set(id, value);
  }
  view.loadedResults = now;
  view.mode = { kind: "assessment", setup };
  view.render();
}

/** The entries with these results; a result that stood in the list and was cleared goes. */
function withResults(view: GradesView, setup: AssessmentSetup, results: ReadonlyMap<string, Mark | number>): Entries {
  const file = view.data!.entries;
  const courseId = view.data!.course.id;
  if (setup.occasion === null) {
    return addAssessment(file, {
      courseId,
      categoryId: setup.categoryId,
      kind: setup.kind || undefined,
      addition: setup.addition || undefined,
      date: setup.date,
      scale: setup.scale,
      max: setup.max,
      results,
    });
  }
  const at = { courseId, categoryId: setup.categoryId, occasion: setup.occasion };
  const cleared = [...view.loadedResults.keys()].filter((id) => !results.has(id));
  const changed = removeResults(setOccasionResults(file, at, results), at, cleared);
  return setOccasionTopic(changed, at, { ...(setup.kind ? { kind: setup.kind } : {}), ...(setup.addition ? { addition: setup.addition } : {}) });
}

async function saveAssessment(view: GradesView, table: Table, setup: AssessmentSetup): Promise<void> {
  // The second click of a double click: the first one has saved.
  if (view.mode.kind !== "assessment") return;
  const results = new Map<string, Mark | number>();
  for (const row of resultRows(view, table, setup)) {
    const raw = view.results.get(row.studentId);
    if (raw === undefined) continue;
    if (raw === "excused") {
      results.set(row.studentId, "excused");
      continue;
    }
    const value = parseResult(view, String(raw), setup, row);
    if (value === null) {
      new Notice(text.invalidResult(row.label));
      const input = view.contentEl.querySelector<HTMLInputElement>(`input[data-student="${row.studentId}"]`);
      input?.setAttr("aria-invalid", "true");
      input?.focus();
      return;
    }
    results.set(row.studentId, value);
  }
  if (results.size === 0) {
    new Notice(text.nothingEntered);
    return;
  }
  const saved = text.saved(results.size);
  try {
    const entries = withResults(view, setup, results);
    view.mode = { kind: "table" };
    if ((await view.saveEntries(entries, setup.occasion === null ? saved : `${setup.label}: ${saved}`)) !== "saved") returnToEntry(view, setup);
  } catch (error) {
    // The assessment is gone, e.g. removed on another device.
    if (!(error instanceof OccasionError)) throw error;
    new Notice(error.message);
  }
}
