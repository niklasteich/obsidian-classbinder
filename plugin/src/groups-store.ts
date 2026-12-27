/** Reading the groups of the store (groups/*.json): one file per set of groups, and rules.json with the rules and jobs. */
import { messages } from "../../src/core/index.js";
import type { FileChange } from "./changes.js";
import type { FileAccess } from "./file-access.js";
import { defaultGroupRules, groupRulesSchema, type GroupRules } from "./group-rules.js";
import { groupSetSchema, type GroupSet } from "./groups.js";
import { json } from "./view-helpers.js";

export const GROUPS_FOLDER = "groups";
const RULES_FILE = "rules.json";

export interface LoadedGroups {
  sets: GroupSet[];
  rules: GroupRules;
  /** The rules file cannot be read: the standard rules are used, and nothing is saved over the file. */
  areRulesBroken: boolean;
  /** One sentence per file that could not be read; the file is left as it is. */
  problems: string[];
}

const t = messages.plugin.groups;
export const noGroups = (): LoadedGroups => ({ sets: [], rules: defaultGroupRules(t.defaultJobs), areRulesBroken: false, problems: [] });

const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const groupSetPath = (root: string, id: string) => `${root}/${GROUPS_FOLDER}/${id}.json`;
const rulesPath = (root: string) => `${root}/${GROUPS_FOLDER}/${RULES_FILE}`;

export async function loadGroups(files: FileAccess, root: string): Promise<LoadedGroups> {
  const loaded = noGroups();
  for (const path of (await files.list(`${root}/${GROUPS_FOLDER}`)).filter((p) => p.endsWith(".json")).sort()) {
    const isRules = nameOf(path) === RULES_FILE;
    try {
      const content: unknown = JSON.parse(((await files.read(path)) ?? "").replace(/^\uFEFF/, ""));
      if (isRules) loaded.rules = groupRulesSchema.parse(content);
      else loaded.sets.push(groupSetSchema.parse(content));
    } catch {
      loaded.areRulesBroken ||= isRules;
      loaded.problems.push(isRules ? t.rulesUnreadable(nameOf(path)) : t.unreadable(nameOf(path)));
    }
  }
  // Without the file, removing it in between must not go unnoticed: it is known to be missing.
  if (!loaded.areRulesBroken) await files.read(rulesPath(root));
  return loaded;
}

/** The file of a set of groups as a change; null removes it. */
export const groupSetChange = (root: string, id: string, set: GroupSet | null): FileChange => ({ path: groupSetPath(root, id), content: set === null ? null : json(groupSetSchema.parse(set)) });
export const groupRulesChange = (root: string, rules: GroupRules): FileChange => ({ path: rulesPath(root), content: json(groupRulesSchema.parse(rules)) });
