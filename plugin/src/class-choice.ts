/** The choice of the class above the tabs "Listen" and "Gruppen": one choice for both. */
import { Notice } from "obsidian";
import { FormModal } from "./form-modal.js";
import { selectField } from "./select-field.js";
import type { GradesView } from "./view.js";

export const ALL_CLASSES = "*";

/** The classes in use, and archived ones that something still belongs to. */
export function classNames(view: GradesView, used: readonly { className: string }[]): string[] {
  const names = new Set(view.notesClasses.filter((c) => !view.archivedClasses.has(c.name)).map((c) => c.name));
  for (const u of used) names.add(u.className);
  return [...names].sort((a, b) => a.localeCompare(b, "de"));
}

/** The chosen class, or null for all; the class of the grades until a choice is made. */
export function chosenClass(view: GradesView, names: readonly string[]): string | null {
  const wanted = view.listsClass ?? view.data?.course.className ?? ALL_CLASSES;
  return names.includes(wanted) ? wanted : null;
}

export function classField(view: GradesView, root: HTMLElement, names: readonly string[], text: { label: string; all: string }): void {
  const bar = root.createDiv({ cls: "classbinder-toolbar" });
  selectField(bar.createDiv({ cls: "classbinder-choice" }), text.label, [...names.map((n): [string, string] => [n, n]), [ALL_CLASSES, text.all]], chosenClass(view, names) ?? ALL_CLASSES, (value) => {
    view.listsClass = value;
    view.render();
  });
}

/** With one class chosen that one; with all classes the class is asked first. */
export function withClass(view: GradesView, names: readonly string[], text: { title: string; label: string; create: string; noClasses: string }, then: (className: string) => void): void {
  const chosen = chosenClass(view, names);
  if (chosen !== null) return then(chosen);
  if (names.length === 0) return void new Notice(text.noClasses);
  const fields = [{ key: "class", label: text.label, kind: "select" as const, value: view.data?.course.className ?? names[0]!, options: names.map((n) => [n, n] as const) }];
  new FormModal(view.app, text.title, fields, text.create, async (v) => {
    // The form closes first; the next dialog opens after it.
    window.setTimeout(() => then(v.class ?? names[0]!));
    return null;
  }).open();
}
