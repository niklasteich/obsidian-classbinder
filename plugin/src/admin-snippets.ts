/** The group "Textbausteine" of the administration area "Noten": the snippets offered for a remark. */
import { group, groupNote } from "./admin-rows.js";
import { renderTextList } from "./admin-text-list.js";
import type { AdminContext } from "./admin-view.js";
import { SNIPPETS_FILE, textListChange } from "./text-list-store.js";
import { messages } from "../../src/core/index.js";

const t = messages.plugin.snippets;

export function renderSnippets(main: HTMLElement, ctx: AdminContext): void {
  if (ctx.snippets.isBroken) return void groupNote(group(main, t.words.title), messages.plugin.textList.unreadable(SNIPPETS_FILE));
  renderTextList(main, ctx, {
    key: "snippet",
    words: t.words,
    note: t.note,
    texts: ctx.snippets.texts,
    save: (texts) => ctx.write([textListChange(ctx.store.root, SNIPPETS_FILE, texts)], t.saved),
  });
}
