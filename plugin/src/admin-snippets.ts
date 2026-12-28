/** The two lists of texts to tap: the snippets for remarks (area "Noten") and the topics of talks (area "Gespräche"). */
import { group, groupNote, pageHead } from "./admin-rows.js";
import { admin } from "./admin-shared.js";
import { renderTextList, type TextListWords } from "./admin-text-list.js";
import type { AdminContext } from "./admin-view.js";
import { SNIPPETS_FILE, textListChange, TOPICS_FILE, type TextList } from "./text-list-store.js";
import { messages } from "../../src/core/index.js";

const { snippets, talks, textList } = messages.plugin;

/** A list with a file of its own; one that cannot be read is said to be so and not changed. */
function renderFile(main: HTMLElement, ctx: AdminContext, list: TextList, options: { file: string; words: TextListWords; saved: string; note?: string }): void {
  const { file, words, saved, note } = options;
  if (list.isBroken) return void groupNote(group(main, words.title), textList.unreadable(file));
  renderTextList(main, ctx, { key: file, words, ...(note ? { note } : {}), texts: list.texts, save: (texts) => ctx.write([textListChange(ctx.store.root, file, texts)], saved) });
}

export const renderSnippets = (main: HTMLElement, ctx: AdminContext): void => renderFile(main, ctx, ctx.snippets, { file: SNIPPETS_FILE, words: snippets.words, saved: snippets.saved, note: snippets.note });

export function renderTopics(main: HTMLElement, ctx: AdminContext): void {
  pageHead(main, admin.areas.conversations, talks.admin.description);
  renderFile(main, ctx, ctx.topics, { file: TOPICS_FILE, words: talks.admin.words, saved: talks.admin.saved });
}
