/**
 * Talks with a person ("Gespräche"): date, topics, what was said, the goals, and the grades as they stood then.
 * They belong to the person, not to a subject. One file per person and school year, codes only. Pure functions.
 * They are never part of print, PDF, export or the grade view.
 */
import { z } from "zod";
import { reportDuplicateIds, studentId } from "../../src/core/index.js";
import { termOfDate } from "./grade-book.js";
import { schoolYearOf } from "./notes.js";
import { TEXT_MAX } from "./text-list.js";

export const TALK_TEXT_MAX = 20000;

/** The grades of one subject as they were shown on the day; never calculated again. */
const subjectGradeSchema = z.strictObject({
  subject: z.string().min(1),
  final: z.number().int().nullable(),
  /** The exact value as shown without its sign, with a point: "2.3" or "81.4". */
  exact: z.string().regex(/^\d+(\.\d+)?$/).nullable(),
  isPercent: z.boolean().optional(),
});

const talkSchema = z.strictObject({
  id: z.string().regex(/^t[a-z0-9]{4,24}$/),
  date: z.iso.date(),
  /** As text: a later change to the list of topics leaves old talks alone. */
  topics: z.array(z.string().trim().min(1).max(TEXT_MAX)),
  notes: z.string().max(TALK_TEXT_MAX),
  goals: z.string().max(TALK_TEXT_MAX),
  /** The day the grades were noted (a talk can be entered later) and the subjects. */
  grades: z.strictObject({ on: z.iso.date(), subjects: z.array(subjectGradeSchema).min(1) }).optional(),
});

export const talkFileSchema = z.strictObject({
  version: z.literal(1),
  studentId,
  schoolYear: z.string().regex(/^\d{4}-\d{2}$/),
  talks: z.array(talkSchema).min(1).superRefine(reportDuplicateIds("duplicate id")),
});

export type Talk = z.infer<typeof talkSchema>;
export type SubjectGrade = z.infer<typeof subjectGradeSchema>;
export type TalkGrades = NonNullable<Talk["grades"]>;

/** A fresh id from the time and a random number; both come from the caller, so a test can pass fixed ones. */
export const newTalkId = (now: number, random: number): string => `t${now.toString(36)}${Math.floor(random * 36 ** 3).toString(36)}`;

export const schoolYearOfDay = (date: string): string => schoolYearOf(termOfDate(date));

/** Later day first; on the same day the talk entered later. The id begins with the time of entry, so neither a change nor the order of the list matters. */
const newestFirst = (a: Pick<Talk, "id" | "date">, b: Pick<Talk, "id" | "date">): number => compareText(b.date, a.date) || compareText(b.id, a.id);
const compareText = (a: string, b: string): number => (a < b ? -1 : Number(a > b));

export const byNewest = (talks: readonly Talk[]): Talk[] => [...talks].sort(newestFirst);

/** The talk before this one: the newest of the older ones. */
export const talkBefore = (talks: readonly Talk[], current: Pick<Talk, "id" | "date">): Talk | undefined => byNewest(talks).find((talk) => newestFirst(current, talk) < 0);

/** Whether there is anything to keep: a date or ticked grades alone are no talk. */
export const hasContent = (talk: Talk): boolean => talk.topics.length > 0 || talk.notes.trim() !== "" || talk.goals.trim() !== "";

export const toggleTopic = (topics: readonly string[], topic: string): string[] => (topics.includes(topic) ? topics.filter((t) => t !== topic) : [...topics, topic]);

/** The people who were not talked to for longest first; whoever never had a talk stands at the top. `ids` come in the order of names. */
export const byLongestPause = (ids: readonly string[], lastTalk: ReadonlyMap<string, string>): string[] => [...ids].sort((a, b) => (lastTalk.get(a) ?? "").localeCompare(lastTalk.get(b) ?? ""));
