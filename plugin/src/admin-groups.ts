/** The administration area "Gruppen": order and switches of the constellation rules, and the list of jobs, for all classes. */
import { Setting } from "obsidian";
import type { AdminContext } from "./admin-view.js";
import { group, groupNote, pageHead, rowIcon } from "./admin-rows.js";
import { admin } from "./admin-shared.js";
import { FormModal } from "./form-modal.js";
import { renameJob } from "./group-jobs.js";
import { addJob, moveRule, removeJob, renameListedJob, switchRule, type GroupRules } from "./group-rules.js";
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

function renderJobs(main: HTMLElement, ctx: AdminContext): void {
  const { rules } = ctx.groups;
  const box = group(main, t.admin.jobsGroup, { label: t.admin.addJob, icon: "plus", onClick: () => jobForm(ctx) });
  if (rules.jobs.length === 0) groupNote(box, t.admin.noJobs);
  for (const job of rules.jobs) {
    const row = new Setting(box).setName(job);
    rowIcon(row.controlEl, "pencil", t.admin.renameJob(job), t.admin.renameTitle, () => renameForm(ctx, job));
    rowIcon(row.controlEl, "trash-2", t.admin.removeJob(job), t.page.delete, () => void withoutDialog(save(ctx, removeJob(rules, job), t.status.jobsSaved)));
  }
}

function jobForm(ctx: AdminContext): void {
  new FormModal(ctx.app, t.admin.addJob, [{ key: "job", label: t.admin.jobLabel, kind: "text", value: "", placeholder: t.admin.jobPlaceholder }], t.admin.create, async (v) => {
    const next = addJob(ctx.groups.rules, v.job ?? "");
    if (next === null) return { field: "job", message: t.admin.jobInvalid };
    await save(ctx, next, t.status.jobsSaved);
    return null;
  }).open();
}

/** The job gets its new name in the list and in all groups that use it, in one step. */
function renameForm(ctx: AdminContext, job: string): void {
  new FormModal(ctx.app, t.admin.renameTitle, [{ key: "job", label: t.admin.jobLabel, description: t.admin.renameNote, kind: "text", value: job }], t.form.save, async (v) => {
    const next = renameListedJob(ctx.groups.rules, job, v.job ?? "");
    if (next === null) return { field: "job", message: t.admin.jobInvalid };
    if (next.name === job) return null;
    const sets = ctx.groups.sets.flatMap((set) => {
      const renamed = renameJob(set, job, next.name);
      return renamed === set ? [] : [groupSetChange(ctx.store.root, set.id, renamed)];
    });
    await ctx.write([groupRulesChange(ctx.store.root, next.rules), ...sets], t.status.jobsSaved);
    return null;
  }).open();
}
