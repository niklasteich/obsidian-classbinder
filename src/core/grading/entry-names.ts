import { messages } from "../messages.js";
import type { Entry } from "../schemas/entries.js";
import type { Category } from "../schemas/profile.js";

/** "Klassenarbeit vom 26.12.2026": how a hint names an assessment, never by its internal ID. */
export function entryName(entry: Entry, categories: readonly Category[]): string {
  const what = entry.kind ?? categories.find((c) => c.id === entry.categoryId)?.name ?? entry.categoryId;
  return entry.date === undefined ? what : messages.hints.entryOn(what, messages.format.date(entry.date));
}

/** Oldest first, those without a date last. */
export const entryNames = (entries: readonly Entry[], categories: readonly Category[]): string[] =>
  [...entries].sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9")).map((e) => entryName(e, categories));
