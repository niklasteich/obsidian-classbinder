/** A talk while it is written. It is kept in the view until it is saved, so drawing the page anew or going elsewhere never loses it. Pure. */
import { hasContent, type Talk, type TalkGrades } from "./talks.js";

export interface TalkDraft {
  talk: Talk;
  /** Whether the grades are noted with the talk. */
  keepsGrades: boolean;
  /** Set when its saving was undone: it stays on the page, and is not saved by itself until something is typed. */
  isHeld: boolean;
}

export const newDraft = (id: string, date: string): TalkDraft => ({ talk: { id, date, topics: [], notes: "", goals: "" }, keepsGrades: true, isHeld: false });
export const draftOf = (talk: Talk): TalkDraft => ({ talk, keepsGrades: talk.grades !== undefined, isHeld: false });

/** What would be saved: the grades noted once stay as they are; else those of today. */
export function talkToSave({ talk, keepsGrades }: TalkDraft, today: TalkGrades | null): Talk {
  const { grades, ...rest } = talk;
  const noted = keepsGrades ? (grades ?? today) : null;
  return { ...rest, notes: talk.notes.trim(), goals: talk.goals.trim(), ...(noted ? { grades: noted } : {}) };
}

/** Whether something would be lost without saving. `saved` is the talk as it stands in the store. */
export function isUnsaved(draft: TalkDraft, saved: Talk | undefined): boolean {
  if (!saved) return hasContent(draft.talk);
  if (draft.keepsGrades !== (saved.grades !== undefined)) return true;
  const words = ({ date, topics, notes, goals }: Talk) => JSON.stringify([date, topics, notes.trim(), goals.trim()]);
  return words(draft.talk) !== words(saved);
}

/** The talks of a person with this one in place of the saved one, or added. */
export const withTalk = (talks: readonly Talk[], talk: Talk): Talk[] => (talks.some((t) => t.id === talk.id) ? talks.map((t) => (t.id === talk.id ? talk : t)) : [...talks, talk]);
