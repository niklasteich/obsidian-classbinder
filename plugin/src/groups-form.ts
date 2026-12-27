/** The form "Neue Gruppen" / "Gruppen bearbeiten": its fields and what they mean. */
import { messages } from "../../src/core/index.js";
import type { FormField, FormProblem } from "./form-modal.js";
import { JOB_MAX } from "./group-rules.js";
import { SET_NAME_MAX, SIZES, TOPIC_MAX, type GroupSet, type GroupSetEdit } from "./groups.js";

const t = messages.plugin.groups.form;
const { sides } = messages.plugin.groups;
const RETURNS = "returns";
const MIN_TOPICS = 2;
/** Jobs ticked in new groups. */
const JOBS_AT_FIRST = 4;

export type Choice = readonly (readonly [string, string])[];

/** "Gruppen 28.12.", the second one of a day "Gruppen 28.12. (2)". */
export function nameOfDay(day: string, taken: readonly string[]): string {
  const name = t.nameOfDay(day);
  let number = 1;
  const numbered = () => (number === 1 ? name : `${name} (${number})`);
  while (taken.includes(numbered())) number++;
  return numbered();
}

export const newEdit = (name: string, jobs: readonly string[]): GroupSetEdit => ({ name, kind: "groups", size: 4, rest: "larger", jobs: jobs.slice(0, JOBS_AT_FIRST), topics: [], startsWith: "experts", returns: true });

export interface GroupsFormInput {
  edit: GroupSetEdit;
  isNew: boolean;
  /** The jobs of the administration. */
  jobs: readonly string[];
  people: Choice;
  absent: ReadonlySet<string>;
}

const isJigsaw = (value: (key: string) => string) => value("kind") === "jigsaw";
const isPlain = (value: (key: string) => string) => !isJigsaw(value);

export function groupsFields(input: GroupsFormInput): FormField[] {
  const { edit } = input;
  const jobs = [...new Set([...input.jobs, ...edit.jobs])];
  return [
    { key: "name", label: t.name, kind: "text", value: edit.name, placeholder: t.namePlaceholder },
    { key: "kind", label: t.kind, kind: "select", value: edit.kind, options: [["groups", t.kinds.groups], ["jigsaw", t.kinds.jigsaw]] },
    { key: "size", label: t.size, description: (value) => [isJigsaw(value) ? t.sizeJigsawDescription : "", input.isNew ? "" : t.sizeEditDescription].filter(Boolean).join(" "), kind: "select", value: String(edit.size), options: SIZES.map((n) => [String(n), String(n)] as const) },
    { key: "rest", label: t.rest, kind: "select", value: edit.rest, options: [["larger", t.rests.larger], ["smaller", t.rests.smaller]], visibleWhen: isPlain },
    absentField(input.people, input.absent, t.absentDescription),
    { key: "startsWith", label: t.startsWith, description: (value) => t.startsWithDescriptions[value("startsWith") as GroupSet["startsWith"]], kind: "select", value: edit.startsWith, options: [["experts", sides.experts], ["homes", sides.homes]], visibleWhen: isJigsaw },
    { key: "returns", label: t.returns, kind: "checklist", value: edit.returns ? RETURNS : "", options: [[RETURNS, t.returnsOption]], visibleWhen: isJigsaw },
    { key: "topics", label: t.topics, description: t.topicsDescription, kind: "textarea", value: edit.topics.join("\n"), placeholder: t.topicsPlaceholder, visibleWhen: isJigsaw },
    { key: "jobs", label: t.jobs, description: t.jobsDescription, kind: "checklist", value: edit.jobs.join("\n"), options: jobs.map((j) => [j, j] as const), visibleWhen: isPlain },
    { key: "ownJob", label: t.ownJob, description: t.ownJobDescription, kind: "text", value: "", visibleWhen: isPlain },
  ];
}

export const absentField = (people: Choice, absent: ReadonlySet<string>, description: string): FormField => ({ key: "absent", label: t.absent, description, kind: "checklist", arePeople: true, value: people.map(([id]) => id).filter((id) => absent.has(id)).join("\n"), options: people });

export const linesOf = (value: string | undefined): string[] => [...new Set((value ?? "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean))];

/** What was typed as an edit; or what is wrong, at its field. */
export function readGroupsForm(v: Record<string, string>): { edit: GroupSetEdit; absent: Set<string> } | Exclude<FormProblem, string | null> {
  const name = (v.name ?? "").replace(/\s+/g, " ").trim().slice(0, SET_NAME_MAX).trim();
  if (name === "") return { field: "name", message: t.nameEmpty };
  const kind: GroupSet["kind"] = v.kind === "jigsaw" ? "jigsaw" : "groups";
  const size = Number(v.size);
  const topics = kind === "jigsaw" ? linesOf(v.topics).map((l) => l.slice(0, TOPIC_MAX).trim()) : [];
  if (topics.length > size || (topics.length > 0 && topics.length < MIN_TOPICS)) return { field: "topics", message: t.topicsCount(size) };
  const own = linesOf(v.ownJob).map((l) => l.slice(0, JOB_MAX).trim());
  const jobs = kind === "jigsaw" ? [] : [...new Set([...linesOf(v.jobs), ...own])];
  return { edit: { name, kind, size, rest: v.rest === "smaller" ? "smaller" : "larger", jobs, topics, startsWith: v.startsWith === "homes" ? "homes" : "experts", returns: v.returns === RETURNS }, absent: new Set(linesOf(v.absent)) };
}
