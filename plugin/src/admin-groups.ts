/** The administration area "Gruppen": order and switches of the constellation rules, and the list of jobs, for all classes. */
import { Setting } from "obsidian";
import type { AdminContext } from "./admin-view.js";
import { renderTextList } from "./admin-text-list.js";
import { group, groupNote, pageHead, rowIcon } from "./admin-rows.js";
import { admin } from "./admin-shared.js";
import { renameJob } from "./group-jobs.js";
import { moveRule, switchRule, type GroupRules } from "./group-rules.js";
import { groupRulesChange, groupSetChange } from "./groups-store.js";
import { messages } from "../../src/core/index.js";
import { withoutDialog } from "./dialog-save.js";

const t = messages.plugin.groups;

export function renderGroupsAdmin(main: HTMLElement, ctx: AdminContext): void {
  pageHead(main, admin.areas.groups, t.admin.description);
  if (ctx.groups.areRulesBroken) return void groupNote(group(main, t.admin.rulesGroup), t.rulesLocked);
  renderRuleOrder(main, ctx);
  renderJobs(main, ctx);
}

const save = (ctx: AdminContext, rules: GroupRules, status: string) => ctx.write([groupRulesChange(ctx.store.root, rules)], status);

function renderRuleOrder(main: HTMLElement, ctx: AdminContext): void {
  const { rules } = ctx.groups;
  const box = group(main, t.admin.rulesGroup);
  const change = (next: GroupRules) => void withoutDialog(save(ctx, next, t.status.rulesSaved));
  rules.order.forEach(({ kind, isOn }, index) => {
    const name = t.rules.names[kind];
    const row = new Setting(box).setName(t.admin.numbered(index + 1, name)).setDesc(t.rules.descriptions[kind]);
    const arrow = (icon: string, label: string, by: 1 | -1) => {
      const button = rowIcon(row.controlEl, icon, label, label, () => change(moveRule(rules, index, by)));
      button.disabled = rules.order[index + by] === undefined;
    };
    arrow("arrow-up", t.admin.up(name), -1);
    arrow("arrow-down", t.admin.down(name), 1);
    row.addToggle((toggle) => toggle.setValue(isOn).setTooltip(t.admin.active(name)).onChange((on) => change(switchRule(rules, kind, on))));
  });
  groupNote(box, t.admin.rulesNote);
}

/** A renamed job also gets its new name in all groups that use it, in one step. */
function renderJobs(main: HTMLElement, ctx: AdminContext): void {
  const { rules, sets } = ctx.groups;
  const { root } = ctx.store;
  renderTextList(main, ctx, {
    key: "job",
    words: t.admin.jobs,
    texts: rules.jobs,
    save: (jobs, renamed) => {
      const changed = renamed ? sets.flatMap((set) => {
        const next = renameJob(set, renamed.from, renamed.to);
        return next === set ? [] : [groupSetChange(root, set.id, next)];
      }) : [];
      return ctx.write([groupRulesChange(root, { ...rules, jobs }), ...changed], t.status.jobsSaved);
    },
  });
}
