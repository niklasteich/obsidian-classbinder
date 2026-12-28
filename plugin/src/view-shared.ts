import { messages, type Category } from "../../src/core/index.js";
import type { FileChange } from "./changes.js";
import type { AssessmentSetup } from "./assessment-modal.js";

export const text = messages.plugin;
/** The rosette: the icon of the tab "Noten" and of the administration area "Noten". */
export const GRADES_ICON = "award";
/** Four parts of a whole: the groups, apart from the classes ("users") and from mixing ("shuffle"). */
export const GROUPS_ICON = "component";
/** Two speech bubbles: a talk with a person. */
export const TALK_ICON = "messages-square";
export const PANEL_ID = "classbinder-panel";
/** Lines left and right of the participation column. */
export const SET_APART = "is-set-apart";
export const GRADES = [1, 2, 3, 4, 5, 6] as const;
export const MAX_REASON = 200;

export type Mode =
  | { kind: "table" }
  | { kind: "lesson"; date: string; category: Category }
  | { kind: "assessment"; setup: AssessmentSetup }
  | { kind: "stats" }
  | { kind: "notes" }
  /** The tab "Listen": the overview, or one list when an id is given. */
  | { kind: "lists"; listId?: string }
  /** The tab "Gruppen": the overview, one set of groups, or the rules of a class (opened from the overview or from a set). */
  | { kind: "groups"; setId?: string; rulesOf?: string }
  /** A talk with a person; `from` is the tab it was opened from and leads back to. */
  | { kind: "talk"; studentId: string; className: string; from: "notes" | "grades" }
  | { kind: "admin" };

/**
 * One user action can change several files (entries and manual grades); undo restores all of them. Content null removes a file.
 * `written` is what the action left in the file: a file that holds anything else now was changed by somebody else and is not overwritten.
 */
export type UndoStep = (FileChange & { written: string | null })[];
