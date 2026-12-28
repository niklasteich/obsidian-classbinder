/** The form "Neue Gruppen" / "Gruppeneinstellungen": its fields and what they mean. */
import { messages } from "../../src/core/index.js";
import type { FormField, FormProblem } from "./form-modal.js";
import { cleanText, knownText } from "./text-list.js";
import { isHandy, JIGSAW_MIN, jigsawPlan, sizeAdvice, suggestedTopics, topicChoices, topicLimit, TOPICS_MIN } from "./jigsaw-plan.js";
import { SET_NAME_MAX, SIZES, TOPIC_MAX, type GroupSet, type GroupSetEdit } from "./groups.js";

const t = messages.plugin.groups.form;
const { sides } = messages.plugin.groups;
const RETURNS = "returns";

export type Choice = readonly (readonly [string, string])[];

/** "Gruppen 28.12.", the second one of a day "Gruppen 28.12. (2)". */
export function nameOfDay(day: string, taken: readonly string[]): string {
  const name = t.nameOfDay(day);
  let number = 1;
  const numbered = () => (number === 1 ? name : `${name} (${number})`);
  while (taken.includes(numbered())) number++;
  return numbered();
}

export const newEdit = (name: string): GroupSetEdit => ({ name, kind: "groups", size: PLAIN_SIZE, rest: "larger", jobs: [], topics: [], startsWith: "experts", returns: true });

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

type Reader = (key: string) => string;
const PLAIN_SIZE = 4;

const hereCount = (people: number, value: Reader): number => people - linesOf(value("absent")).length;

/** Why this number of topics does not go with the people who are here; null when it does. */
function topicsProblem(here: number, topics: number): string | null {
  if (here < JIGSAW_MIN) return t.jigsawTooFew(JIGSAW_MIN, here);
  if (topics < TOPICS_MIN) return t.topicsTooFew(TOPICS_MIN);
  return topics > topicLimit(here) ? t.topicsTooMany(topicLimit(here), here) : null;
}

/** What the number of topics means for the people who are here: the groups in the order of the lesson, and a word about sizes that are unhandy. */
function planText(here: number, value: Reader): string {
  const topics = Number(value("topicCount"));
  const problem = topicsProblem(here, topics);
  if (problem !== null) return problem;
  const plan = jigsawPlan(here, topics);
  const groups = { experts: t.planned.experts(plan.experts), homes: t.planned.homes(plan.homes) };
  const [first, second] = value("startsWith") === "homes" ? [groups.homes, groups.experts] : [groups.experts, groups.homes];
  const advice = sizeAdvice(here, topics);
  return [t.planned.sentence(here, first, second), advice ? t.advice(advice) : "", topics === topicLimit(here) ? t.topicsMost(topics) : ""].filter(Boolean).join(" ");
}

/** The numbers of topics to choose from; `fixed`, the one typed or the one a set has, stays, whoever is absent today. */
function topicOptions(here: number, fixed: number | null): Choice {
  const choices = topicChoices(here);
  const all = fixed === null || choices.includes(fixed) ? choices : [...choices, fixed];
  if (all.length === 0) return [["", t.noTopicCount]];
  return all.map((n) => [String(n), choices.includes(n) && isHandy(here, n) ? t.handy(n) : String(n)] as const);
}

/** The topics as typed, one per line: every line counts, a repeated one too. */
const typedTopics = (value: string | undefined): string[] => (value ?? "").split("\n").map((l) => l.replace(/\s+/g, " ").trim().slice(0, TOPIC_MAX).trim()).filter(Boolean);

/** What is wrong with two topics of the same name, whatever their case; null when each has its own. */
function repeatedTopic(topics: readonly string[]): string | null {
  const same = (a: string) => topics.filter((b) => b.toLowerCase() === a.toLowerCase()).length;
  const twice = topics.find((topic) => same(topic) > 1);
  return twice === undefined ? null : t.topicRepeated(twice, same(twice));
}

/** The number of topics of a jigsaw: that of the topics typed. Without any it is chosen, and until then it follows the people who are here. */
function topicCountField({ edit, isNew, people }: GroupsFormInput): FormField {
  const own = edit.kind === "jigsaw" ? edit.size : null;
  const here = (value: Reader) => hereCount(people.length, value);
  const typed = (value: Reader) => typedTopics(value("topics")).length;
  const emptied = (value: Reader) => {
    if (isNew) return "";
    return own !== null && Number(value("topicCount")) !== own ? t.topicCountChanged : t.topicCountEditDescription;
  };
  return {
    key: "topicCount",
    label: t.topicCount,
    description: (value) => [planText(here(value), value), typed(value) > 0 ? t.topicCountFollows : "", emptied(value)].filter(Boolean).join(" "),
    kind: "select",
    value: own === null ? "" : String(own),
    options: (value) => topicOptions(here(value), typed(value) || (isNew ? null : own)),
    follows: (value) => (typed(value) > 0 ? String(typed(value)) : null),
    ...(own === null ? { preset: (value: Reader) => String(suggestedTopics(here(value)) ?? "") } : {}),
    visibleWhen: isJigsaw,
  };
}

export function groupsFields(input: GroupsFormInput): FormField[] {
  const { edit, people } = input;
  return [
    { key: "name", label: t.name, kind: "text", value: edit.name, placeholder: t.namePlaceholder },
    { key: "absent", label: t.absent, description: input.isNew ? t.absentDescription : t.absentEditDescription, kind: "checklist", arePeople: true, value: people.map(([id]) => id).filter((id) => input.absent.has(id)).join("\n"), options: people },
    { key: "kind", label: t.kind, kind: "select", value: edit.kind, options: [["groups", t.kinds.groups], ["jigsaw", t.kinds.jigsaw]] },
    { key: "size", label: t.size, ...(input.isNew ? {} : { description: t.sizeEditDescription }), kind: "select", value: String(edit.kind === "jigsaw" ? PLAIN_SIZE : edit.size), options: SIZES.map((n) => [String(n), String(n)] as const), visibleWhen: isPlain },
    { key: "topics", label: t.topics, description: t.topicsDescription, kind: "textarea", value: edit.topics.join("\n"), placeholder: t.topicsPlaceholder, visibleWhen: isJigsaw },
    topicCountField(input),
    { key: "rest", label: t.rest, kind: "select", value: edit.rest, options: [["larger", t.rests.larger], ["smaller", t.rests.smaller]], visibleWhen: isPlain },
    { key: "startsWith", label: t.startsWith, description: (value) => t.startsWithDescriptions[value("startsWith") as GroupSet["startsWith"]], kind: "select", value: edit.startsWith, options: [["experts", sides.experts], ["homes", sides.homes]], visibleWhen: isJigsaw },
    { key: "returns", label: t.returns, kind: "checklist", value: edit.returns ? RETURNS : "", options: [[RETURNS, t.returnsOption]], visibleWhen: isJigsaw },
    ...jobFields(edit.jobs, input.jobs).map((field) => ({ ...field, visibleWhen: isPlain })),
  ];
}

/** Jobs of a set that are not in the list of the administration. */
const ownJobs = (chosen: readonly string[], listed: readonly string[]): string[] => chosen.filter((job) => !listed.includes(job));

/** The jobs of a set: those of the administration to tick, and its own. */
export const jobFields = (chosen: readonly string[], listed: readonly string[]): FormField[] => [
  { key: "jobs", label: t.jobs, description: t.jobsDescription, kind: "checklist", value: listed.filter((job) => chosen.includes(job)).join("\n"), options: listed.map((job) => [job, job] as const) },
  { key: "ownJobs", label: t.ownJobs, description: t.ownJobsDescription, kind: "list", value: ownJobs(chosen, listed).join("\n"), placeholder: t.ownJobPlaceholder, list: { add: t.addOwnJob, remove: messages.plugin.groups.admin.jobs.remove } },
];

export interface ChosenJobs {
  jobs: string[];
  /** Own jobs that were typed over: what they were called and what they are called now. */
  renamed: [string, string][];
}

/** The jobs that were chosen. An own job that is also in the list is the one of the list, whatever its case. */
export function readJobs(v: Record<string, string>, before: readonly string[], listed: readonly string[]): ChosenJobs {
  const typed = (v.ownJobs ?? "").split("\n").map((line) => knownText(listed, cleanText(line)) ?? cleanText(line));
  const jobs = [...linesOf(v.jobs), ...typed].filter((job, index, all) => job !== "" && knownText(all, job) === job && all.indexOf(job) === index);
  const renamed = ownJobs(before, listed).flatMap((from, line): [string, string][] => (typed[line] ? [[from, knownText(jobs, typed[line]) ?? typed[line]]] : []));
  return { jobs, renamed: renamed.filter(([from, to]) => from !== to) };
}

export const linesOf = (value: string | undefined): string[] => [...new Set((value ?? "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean))];

/** What was typed as an edit; or what is wrong, at its field. */
export function readGroupsForm(v: Record<string, string>, input: Pick<GroupsFormInput, "edit" | "jobs" | "isNew" | "people">): { edit: GroupSetEdit; absent: Set<string>; renamed: ChosenJobs["renamed"] } | Exclude<FormProblem, string | null> {
  const name = (v.name ?? "").replace(/\s+/g, " ").trim().slice(0, SET_NAME_MAX).trim();
  if (name === "") return { field: "name", message: t.nameEmpty };
  const kind: GroupSet["kind"] = v.kind === "jigsaw" ? "jigsaw" : "groups";
  const topics = kind === "jigsaw" ? typedTopics(v.topics) : [];
  const repeated = repeatedTopic(topics);
  if (repeated !== null) return { field: "topics", message: repeated };
  const size = kind === "jigsaw" ? topics.length || Number(v.topicCount) : Number(v.size);
  const isKept = !input.isNew && input.edit.kind === "jigsaw" && input.edit.size === size;
  const problem = kind === "jigsaw" && !isKept ? topicsProblem(hereCount(input.people.length, (key) => v[key] ?? ""), size) : null;
  if (problem !== null) return { field: topics.length > 0 ? "topics" : "topicCount", message: problem };
  const { jobs, renamed } = kind === "jigsaw" ? { jobs: [], renamed: [] } : readJobs(v, input.edit.jobs, input.jobs);
  return { edit: { name, kind, size, rest: v.rest === "smaller" ? "smaller" : "larger", jobs, topics, startsWith: v.startsWith === "homes" ? "homes" : "experts", returns: v.returns === RETURNS }, absent: new Set(linesOf(v.absent)), renamed };
}
