/** A list of short texts in the administration: create, rename, move (by dragging or with the arrow keys on the handle), delete. */
import { Setting } from "obsidian";
import { group, groupNote, rowIcon } from "./admin-rows.js";
import type { AdminContext } from "./admin-view.js";
import { withoutDialog } from "./dialog-save.js";
import { FormModal } from "./form-modal.js";
import { enableDragging } from "./groups-drag.js";
import { addText, moveText, removeText, renameText } from "./text-list.js";
import { messages } from "../../src/core/index.js";

const t = messages.plugin.textList;

/** What a list calls its texts ("Rolle", "Thema"). */
export interface TextListWords {
  title: string;
  none: string;
  add: string;
  label: string;
  placeholder: string;
  invalid: string;
  renameTitle: string;
  renameNote: string;
  rename: (text: string) => string;
  remove: (text: string) => string;
}

export interface TextListSpec {
  /** Finds the handles again after the page was drawn anew. */
  key: string;
  words: TextListWords;
  texts: readonly string[];
  /** A line below the list. */
  note?: string;
  /** `renamed` is set when a text got a new name. */
  save: (texts: string[], renamed?: { from: string; to: string }) => Promise<void>;
}

export function renderTextList(main: HTMLElement, ctx: AdminContext, spec: TextListSpec): void {
  const { words, texts } = spec;
  const box = group(main, words.title, { label: words.add, icon: "plus", onClick: () => addForm(ctx, spec) });
  if (texts.length === 0) return void groupNote(box, words.none);
  box.addClass("classbinder-text-list");
  texts.forEach((text, index) => renderText(box, ctx, spec, text, index));
  if (spec.note) groupNote(box, spec.note);
  const scroller = box.closest<HTMLElement>(".classbinder-view") ?? box;
  enableDragging(box, scroller, {
    labelOf: (index) => texts[Number(index)]!,
    onDrop: (from, to) => from !== to && void withoutDialog(spec.save(moveText(texts, Number(from), Number(to)))),
  });
}

function renderText(box: HTMLElement, ctx: AdminContext, spec: TextListSpec, text: string, index: number): void {
  const row = new Setting(box).setName(text);
  row.settingEl.setAttr("data-person", String(index));
  row.settingEl.setAttr("data-group", String(index));
  rowIcon(row.controlEl, "pencil", spec.words.rename(text), spec.words.renameTitle, () => renameForm(ctx, spec, text));
  rowIcon(row.controlEl, "trash-2", spec.words.remove(text), t.delete, () => void withoutDialog(spec.save(removeText(spec.texts, text))));
  const grip = rowIcon(row.controlEl, "grip-vertical", t.move(text), t.moveTitle, () => undefined);
  grip.addClass("classbinder-groups-grip");
  grip.setAttr("data-ignore-swipe", "true");
  const key = (at: number) => `${spec.key}:${at}`;
  grip.setAttr("data-key", key(index));
  grip.addEventListener("keydown", (event) => {
    const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : index;
    if (to === index) return;
    event.preventDefault();
    if (spec.texts[to] === undefined) return;
    ctx.state.focusKey = key(to);
    void withoutDialog(spec.save(moveText(spec.texts, index, to)));
  });
}

function addForm(ctx: AdminContext, { words, texts, save }: TextListSpec): void {
  new FormModal(ctx.app, words.add, [{ key: "text", label: words.label, kind: "text", value: "", placeholder: words.placeholder }], t.create, async (v) => {
    const next = addText(texts, v.text ?? "");
    if (next === null) return { field: "text", message: words.invalid };
    await save(next);
    return null;
  }).open();
}

function renameForm(ctx: AdminContext, { words, texts, save }: TextListSpec, text: string): void {
  new FormModal(ctx.app, words.renameTitle, [{ key: "text", label: words.label, description: words.renameNote, kind: "text", value: text }], t.save, async (v) => {
    const next = renameText(texts, text, v.text ?? "");
    if (next === null) return { field: "text", message: words.invalid };
    if (next.name !== text) await save(next.list, { from: text, to: next.name });
    return null;
  }).open();
}
