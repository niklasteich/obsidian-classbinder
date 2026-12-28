/**
 * The constellation rules: which kinds count and in which order, once for all classes, and per class the people they name.
 * One file in the store (groups/rules.json), codes only. No reason is stored, and nothing of it is ever printed, exported or shown with the wheel.
 */
import { z } from "zod";
import { studentId } from "../../src/core/index.js";

export const JOB_MAX = 60;
const MIN_PEOPLE = 2;

/** Every kind of rule is a line in COSTS; "fresh" looks at the groups before and names no people. */
export const PEOPLE_KINDS = ["apart", "together", "spread"] as const;
export const RULE_KINDS = [...PEOPLE_KINDS, "fresh"] as const;
export type PeopleKind = (typeof PEOPLE_KINDS)[number];
export type RuleKind = (typeof RULE_KINDS)[number];

const entries = z.array(z.array(studentId).min(MIN_PEOPLE));
const classRules = z.strictObject({ apart: entries, together: entries, spread: entries });

export const groupRulesSchema = z.strictObject({
  version: z.literal(1),
  /** The first line matters most; every kind stands here once. */
  order: z.array(z.strictObject({ kind: z.enum(RULE_KINDS), isOn: z.boolean() })).refine((order) => RULE_KINDS.every((k) => order.filter((r) => r.kind === k).length === 1)),
  jobs: z.array(z.string().trim().min(1).max(JOB_MAX)),
  classes: z.record(z.string(), classRules),
});

export type GroupRules = z.infer<typeof groupRulesSchema>;
export type ClassRules = z.infer<typeof classRules>;

const noEntries: ClassRules = { apart: [], together: [], spread: [] };

export const defaultGroupRules = (jobs: readonly string[]): GroupRules => ({ version: 1, order: RULE_KINDS.map((kind) => ({ kind, isOn: true })), jobs: [...jobs], classes: {} });

export const rulesOfClass = (rules: GroupRules, className: string): ClassRules => rules.classes[className] ?? noEntries;
export const entryCount = (rules: GroupRules, className: string): number => PEOPLE_KINDS.reduce((sum, kind) => sum + rulesOfClass(rules, className)[kind].length, 0);

const withEntries = (rules: GroupRules, className: string, kind: PeopleKind, list: string[][]): GroupRules => ({ ...rules, classes: { ...rules.classes, [className]: { ...rulesOfClass(rules, className), [kind]: list } } });

/** Fewer than two people say nothing about a group: null, nothing is entered. */
export function addEntry(rules: GroupRules, className: string, kind: PeopleKind, people: readonly string[]): GroupRules | null {
  return people.length < MIN_PEOPLE ? null : withEntries(rules, className, kind, [...rulesOfClass(rules, className)[kind], [...people]]);
}

export const removeEntry = (rules: GroupRules, className: string, kind: PeopleKind, index: number): GroupRules => withEntries(rules, className, kind, rulesOfClass(rules, className)[kind].filter((_, i) => i !== index));

export function moveRule(rules: GroupRules, index: number, by: 1 | -1): GroupRules {
  const order = [...rules.order];
  const target = index + by;
  if (!order[index] || !order[target]) return rules;
  [order[index], order[target]] = [order[target], order[index]];
  return { ...rules, order };
}

export const switchRule = (rules: GroupRules, kind: RuleKind, isOn: boolean): GroupRules => ({ ...rules, order: rules.order.map((r) => (r.kind === kind ? { kind, isOn } : r)) });

export const cleanJob = (name: string): string => name.replace(/\s+/g, " ").trim().slice(0, JOB_MAX).trim();
/** A job of the list, whatever its case. */
export const knownJob = (jobs: readonly string[], name: string): string | undefined => jobs.find((j) => j.toLowerCase() === name.toLowerCase());

/** Null when the job is there already or empty. */
export function addJob(rules: GroupRules, name: string): GroupRules | null {
  const clean = cleanJob(name);
  return clean === "" || knownJob(rules.jobs, clean) !== undefined ? null : { ...rules, jobs: [...rules.jobs, clean] };
}

/** The job keeps its place; `name` is how it is called now. Null when another job has that name or it is empty. */
export function renameListedJob(rules: GroupRules, job: string, name: string): { rules: GroupRules; name: string } | null {
  const clean = cleanJob(name);
  if (clean === "" || knownJob(rules.jobs.filter((j) => j !== job), clean) !== undefined) return null;
  return { rules: { ...rules, jobs: rules.jobs.map((j) => (j === job ? clean : j)) }, name: clean };
}

export const removeJob = (rules: GroupRules, name: string): GroupRules => ({ ...rules, jobs: rules.jobs.filter((j) => j !== name) });

/** What the arrangement is judged by: the rules of the class and the groups its people were in before. */
export interface Constellation {
  order: GroupRules["order"];
  people: ClassRules;
  before: readonly (readonly string[])[];
}

const perGroup = (groups: readonly (readonly string[])[], people: readonly string[]): number[] => groups.map((g) => g.filter((id) => people.includes(id)).length);
const pairs = (n: number): number => (n * (n - 1)) / 2;

/** People who meet again, beyond what cannot be avoided when a former group is spread as evenly as possible. */
function metAgain(groups: readonly (readonly string[])[], before: readonly (readonly string[])[]): number {
  return before.reduce((sum, former) => {
    const counts = perGroup(groups, former);
    const total = counts.reduce((a, b) => a + b, 0);
    const low = Math.floor(total / groups.length);
    const higher = total % groups.length;
    const unavoidable = higher * pairs(low + 1) + (groups.length - higher) * pairs(low);
    return sum + counts.reduce((a, n) => a + pairs(n), 0) - unavoidable;
  }, 0);
}

/** How far the groups are from each rule: 0 means kept. */
const COSTS: Record<RuleKind, (groups: readonly (readonly string[])[], c: Constellation) => number> = {
  apart: (groups, c) => c.people.apart.reduce((sum, people) => sum + perGroup(groups, people).reduce((a, n) => a + Math.max(0, n - 1), 0), 0),
  together: (groups, c) => c.people.together.reduce((sum, people) => sum + Math.max(0, perGroup(groups, people).filter((n) => n > 0).length - 1), 0),
  spread: (groups, c) =>
    c.people.spread.reduce((sum, people) => {
      const counts = perGroup(groups, people);
      return sum + Math.max(0, Math.max(...counts) - Math.min(...counts) - 1);
    }, 0),
  fresh: (groups, c) => metAgain(groups, c.before),
};

/** Every division into groups the people work in: one, or the two of a jigsaw. */
export type Divisions = readonly (readonly (readonly string[])[])[];

/**
 * The cost of a rule in each division. People who belong together cannot be in both groups of a jigsaw, as each topic
 * comes once into a home group: being together in one of them is enough. All other rules hold for both.
 */
function costPerDivision(kind: RuleKind, divisions: Divisions, c: Constellation): number[] {
  if (kind !== "together") return divisions.map((groups) => COSTS[kind](groups, c));
  const apart = c.people.together.reduce((sum, people) => sum + Math.min(...divisions.map((groups) => COSTS.together(groups, { ...c, people: { ...c.people, together: [people] } }))), 0);
  return [apart];
}

/** A rule outweighs everything below it. */
const WEIGHT = 1000;

export function costOf(divisions: Divisions, c: Constellation): number {
  const sum = (kind: RuleKind) => costPerDivision(kind, divisions, c).reduce((a, b) => a + b, 0);
  return c.order.reduce((total, r) => total * WEIGHT + (r.isOn ? sum(r.kind) : 0), 0);
}

/** The rules that are switched on and not kept, the most important first, with the divisions in which they fail (none for "together"). */
export const brokenRules = (divisions: Divisions, c: Constellation): { kind: RuleKind; at: number[] }[] =>
  c.order.flatMap(({ kind, isOn }) => {
    const costs = isOn ? costPerDivision(kind, divisions, c) : [];
    if (costs.every((cost) => cost === 0)) return [];
    return [{ kind, at: kind === "together" ? [] : costs.flatMap((cost, index) => (cost > 0 ? [index] : [])) }];
  });
