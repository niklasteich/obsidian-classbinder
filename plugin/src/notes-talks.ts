/** The talks in the tab "Notizen": the button of each student, the day of the last talk, and the order by the longest pause. */
import { setIcon, type Setting } from "obsidian";
import { messages } from "../../src/core/index.js";
import type { NoteListing } from "./notes-targets.js";
import { byLongestPause } from "./talks.js";
import { TALK_ICON } from "./view-shared.js";

const t = messages.plugin.talks;

export interface NotesTalks {
  /** Student → day of the last talk. */
  last: ReadonlyMap<string, string>;
  sortsByPause: boolean;
  sort: (byPause: boolean) => void;
  open: (studentId: string) => void;
}

export function inOrderOfTalks(students: readonly NoteListing[], talks: NotesTalks): NoteListing[] {
  if (!talks.sortsByPause) return [...students];
  const byId = new Map(students.map((s) => [s.target.key, s]));
  return byLongestPause([...byId.keys()], talks.last).map((id) => byId.get(id)!);
}

/** The two columns above the students; a click sorts by one of them. */
export function renderColumns(box: HTMLElement, talks: NotesTalks): void {
  const head = box.createDiv({ cls: "classbinder-note-columns" });
  const column = (name: string, tooltip: string, byPause: boolean) => {
    const isOn = talks.sortsByPause === byPause;
    const button = head.createEl("button", { cls: "classbinder-note-sort", attr: { type: "button", "aria-pressed": String(isOn), "aria-label": tooltip } });
    button.createSpan({ text: name });
    if (isOn) setIcon(button.createSpan({ attr: { "aria-hidden": "true" } }), "arrow-up");
    button.addEventListener("click", () => !isOn && talks.sort(byPause));
  };
  column(t.columnName, t.sortByName, false);
  column(t.columnLast, t.sortByPause, true);
}

export function addTalk(setting: Setting, listing: NoteListing, talks: NotesTalks, shownDate: (iso: string) => string): void {
  const { key } = listing.target;
  setting.settingEl.addClass("classbinder-note-student");
  const last = talks.last.get(key);
  const day = createDiv({ cls: "classbinder-note-talk classbinder-muted" });
  day.createSpan({ cls: "classbinder-note-talk-label", text: `${t.columnLast}: ` });
  day.createSpan({ text: last ? shownDate(last) : t.never });
  setting.controlEl.before(day);
  setting.addExtraButton((button) => {
    button.setIcon(TALK_ICON).setTooltip(t.holdWith(listing.title)).onClick(() => talks.open(key));
    button.extraSettingsEl.setAttr("aria-label", t.holdWith(listing.title));
  });
}
