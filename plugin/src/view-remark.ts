/** Writing the remark on a person in a lesson: a field, and the snippets to tap below it. */
import { Notice } from "obsidian";
import { REMARK_MAX, remarksSchema } from "../../src/core/index.js";
import { isNodeOf } from "./dom.js";
import { setRemark } from "./grade-book.js";
import { hasSnippet, toggleSnippet } from "./remark-snippets.js";
import type { Row } from "./table-model.js";
import { json } from "./view-helpers.js";
import { text } from "./view-shared.js";
import { inOrder } from "./view-write.js";
import type { GradesView } from "./view.js";

/** Replaces the text of a remark with a field: Enter or leaving saves, Esc cancels, empty deletes. */
export function remarkInput(view: GradesView, target: HTMLElement, row: Row, date: string, current: string, onCancel: () => void): void {
  const shown = target.getText();
  target.empty();
  const editor = target.createDiv({ cls: "classbinder-remark-editor" });
  const input = editor.createEl("input", {
    type: "text",
    cls: "classbinder-remark-input",
    attr: { maxlength: String(REMARK_MAX), placeholder: text.remarkPlaceholder, "aria-label": text.remarkButton(row.label) },
  });
  input.value = current;
  let done = false;
  const finish = (save: boolean) => {
    if (done) return;
    done = true;
    if (save && input.value.trim() !== current) {
      void saveRemark(view, row, date, input.value);
      return;
    }
    target.setText(shown);
    onCancel();
    if (view.mode.kind === "lesson") view.render();
  };
  editor.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    } else if (event.target !== input) {
      // On a snippet the keys of the lesson (1 to 6, E, B) must not grade anybody.
      event.stopPropagation();
    } else if (event.key === "Enter") {
      event.preventDefault();
      finish(true);
    }
  });
  // From the field to a snippet and back is no leaving.
  editor.addEventListener("focusout", (event) => {
    if (!isNodeOf(event.relatedTarget, "Node") || !editor.contains(event.relatedTarget)) finish(true);
  });
  renderSnippetButtons(editor, input, view.snippets.texts);
  input.focus();
}

function renderSnippetButtons(editor: HTMLElement, input: HTMLInputElement, snippets: readonly string[]): void {
  if (snippets.length === 0) return;
  const group = editor.createDiv({ cls: "classbinder-chips", attr: { role: "group", "aria-label": text.snippets.words.title } });
  const buttons = snippets.map((snippet) => ({ snippet, el: group.createEl("button", { cls: "classbinder-button classbinder-chip", text: snippet, attr: { type: "button" } }) }));
  const mark = () => {
    for (const { snippet, el } of buttons) {
      const isIn = hasSnippet(input.value, snippet);
      el.toggleClass("is-active", isIn);
      el.setAttr("aria-pressed", String(isIn));
    }
  };
  // The field keeps the keyboard: losing it would save and close the field.
  group.addEventListener("mousedown", (event) => event.preventDefault());
  for (const { snippet, el } of buttons) {
    el.addEventListener("click", () => {
      const next = toggleSnippet(input.value, snippet);
      if (next === null) return void new Notice(text.snippets.full(REMARK_MAX));
      input.value = next;
      mark();
    });
  }
  input.addEventListener("input", mark);
  mark();
}

async function saveRemark(view: GradesView, row: Row, date: string, note: string): Promise<void> {
  const status = note.trim() === "" ? text.remarkRemoved(row.label) : text.remarkSaved(row.label);
  await inOrder(view, () => {
    const { course, paths, remarks } = view.data!;
    const list = setRemark(remarks, { studentId: row.studentId, courseId: course.id, date, note });
    return view.write([{ path: paths.remarks, content: json(remarksSchema.parse(list)) }], status);
  });
}
