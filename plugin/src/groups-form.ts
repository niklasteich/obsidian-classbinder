/** The form "Neue Gruppen" / "Gruppen bearbeiten": its fields and what they mean. */
import { messages } from "../../src/core/index.js";
import type { FormField, FormProblem } from "./form-modal.js";
import { cleanJob, knownJob } from "./group-rules.js";
import { SET_NAME_MAX, SIZES, TOPIC_MAX, type GroupSet, type GroupSetEdit } from "./groups.js";

const t = messages.plugin.groups.form;
const { sides } = messages.plugin.groups;
const RETURNS = "returns";
const MIN_TOPICS = 2;

export type Choice = readonly (readonly [string, string])[];

/** "Gruppen 28.12.", the second one of a day "Gruppen 28.12. (2)". */
export function nameOfDay(day: string, taken: readonly string[]): string {
  const name = t.nameOfDay(day);
  let number = 1;
  const numbered = () => (number === 1 ? name : `${name} (${number})`);
  while (taken.includes(numbered())) number++;
  return numbered();
}

export const newEdit = (name: string): GroupSetEdit => ({ name, kind: "groups", size: 4, rest: "larger", jobs: [], topics: [], startsWith: "experts", returns: true });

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
  return [
    { key: "name", label: t.name, kind: "text", value: edit.name, placeholder: t.namePlaceholder },
    { key: "kind", label: t.kind, kind: "select", value: edit.kind, options: [["groups", t.kinds.groups], ["jigsaw", t.kinds.jigsaw]] },
    { key: "size", label: t.size, description: (value) => [isJigsaw(value) ? t.sizeJigsawDescription : "", input.isNew ? "" : t.sizeEditDescription].filter(Boolean).join(" "), kind: "select", value: String(edit.size), options: SIZES.map((n) => [String(n), String(n)] as const) },
    { key: "rest", label: t.rest, kind: "select", value: edit.rest, options: [["larger", t.rests.larger], ["smaller", t.rests.smaller]], visibleWhen: isPlain },
    absentField(input.people, input.absent, t.absentDescription),
    { key: "startsWith", label: t.startsWith, description: (value) => t.startsWithDescriptions[value("startsWith") as GroupSet["startsWith"]], kind: "select", value: edit.startsWith, options: [["experts", sides.experts], ["homes", sides.homes]], visibleWhen: isJigsaw },
    { key: "returns", label: t.returns, kind: "checklist", value: edit.returns ? RETURNS : "", options: [[RETURNS, t.returnsOption]], visibleWhen: isJigsaw },
    { key: "topics", label: t.topics, description: t.topicsDescription, kind: "textarea", value: edit.topics.join("\n"), placeholder: t.topicsPlaceholder, visibleWhen: isJigsaw },
    ...jobFields(edit.jobs, input.jobs).map((field) => ({ ...field, visibleWhen: isPlain })),
  ];
}

/** Jobs of a set that are not in the list of the administration. */
const ownJobs = (chosen: readonly string[], listed: readonly string[]): string[] => chosen.filter((job) => !listed.includes(job));

/** The jobs of a set: those of the administration to tick, and its own. */
export const jobFields = (chosen: readonly string[], listed: readonly string[]): FormField[] => [
  { key: "jobs", label: t.jobs, description: t.jobsDescription, kind: "checklist", value: listed.filter((job) => chosen.includes(job)).join("\n"), options: listed.map((job) => [job, job] as const) },
  { key: "ownJobs", label: t.ownJobs, description: t.ownJobsDescription, kind: "list", value: ownJobs(chosen, listed).join("\n"), placeholder: t.ownJobPlaceholder, list: { add: t.addOwnJob, remove: messages.plugin.groups.admin.removeJob } },
];

export interface ChosenJobs {
  jobs: string[];
  /** Own jobs that were typed over: what they were called and what they are called now. */
  renamed: [string, string][];
}

/** The jobs that were chosen. An own job that is also in the list is the one of the list, whatever its case. */
export function readJobs(v: Record<string, string>, before: readonly string[], listed: readonly string[]): ChosenJobs {
  const typed = (v.ownJobs ?? "").split("\n").map((line) => knownJob(listed, cleanJob(line)) ?? cleanJob(line));
  const jobs = [...linesOf(v.jobs), ...typed].filter((job, index, all) => job !== "" && knownJob(all, job) === job && all.indexOf(job) === index);
  const renamed = ownJobs(before, listed).flatMap((from, line): [string, string][] => (typed[line] ? [[from, knownJob(jobs, typed[line]) ?? typed[line]]] : []));
  return { jobs, renamed: renamed.filter(([from, to]) => from !== to) };
}

export const absentField = (people: Choice, absent: ReadonlySet<string>, description: string): FormField => ({ key: "absent", label: t.absent, description, kind: "checklist", arePeople: true, value: people.map(([id]) => id).filter((id) => absent.has(id)).join("\n"), options: people });

export const linesOf = (value: string | undefined): string[] => [...new Set((value ?? "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean))];

/** What was typed as an edit; or what is wrong, at its field. */
export function readGroupsForm(v: Record<string, string>, input: Pick<GroupsFormInput, "edit" | "jobs">): { edit: GroupSetEdit; absent: Set<string>; renamed: ChosenJobs["renamed"] } | Exclude<FormProblem, string | null> {
  const name = (v.name ?? "").replace(/\s+/g, " ").trim().slice(0, SET_NAME_MAX).trim();
  if (name === "") return { field: "name", message: t.nameEmpty };
  const kind: GroupSet["kind"] = v.kind === "jigsaw" ? "jigsaw" : "groups";
  const size = Number(v.size);
  const topics = kind === "jigsaw" ? linesOf(v.topics).map((l) => l.slice(0, TOPIC_MAX).trim()) : [];
  if (topics.length > size || (topics.length > 0 && topics.length < MIN_TOPICS)) return { field: "topics", message: t.topicsCount(size) };
  const { jobs, renamed } = kind === "jigsaw" ? { jobs: [], renamed: [] } : readJobs(v, input.edit.jobs, input.jobs);
  return { edit: { name, kind, size, rest: v.rest === "smaller" ? "smaller" : "larger", jobs, topics, startsWith: v.startsWith === "homes" ? "homes" : "experts", returns: v.returns === RETURNS }, absent: new Set(linesOf(v.absent)), renamed };
}
