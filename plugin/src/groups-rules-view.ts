/** The constellation rules of one class: per kind the people it names. Order and switches are set once in the administration. */
import { setIcon, Setting } from "obsidian";
import { messages } from "../../src/core/index.js";
import { actionButton, backBar, groupNote, pageHead, styleButton } from "./admin-rows.js";
import { mustBeSaved } from "./dialog-save.js";
import { FormModal } from "./form-modal.js";
import { addEntry, PEOPLE_KINDS, removeEntry, rulesOfClass, type PeopleKind } from "./group-rules.js";
import { entryProblem, savedEntryProblem, type EntryProblem } from "./group-rules-check.js";
import { linesOf } from "./groups-form.js";
import { changeRules } from "./groups-save.js";
import { currentIds, labelOf } from "./lists-people.js";
import type { GradesView } from "./view.js";
import { renderStatus } from "./view-widgets.js";

const t = messages.plugin.groups;

export function renderGroupRules(view: GradesView, root: HTMLElement, page: { className: string; back: () => void; backLabel: string }): void {
  const main = root.createDiv({ cls: "classbinder-admin-main classbinder-notes-main" });
  backBar(main, page.backLabel, page.back);
  pageHead(main, t.rules.title, t.rules.subtitle(page.className));
  const box = main.createDiv({ cls: "classbinder-group" }).createDiv({ cls: "classbinder-group-box" });
  if (view.groups.areRulesBroken) groupNote(box, t.rulesLocked);
  else {
    // The kinds stand in the order that counts; the one without people is left to the administration.
    for (const { kind, isOn } of view.groups.rules.order) if (isPeopleKind(kind)) ruleRow(view, box, page.className, kind, isOn);
  }
  const hint = main.createDiv({ cls: "classbinder-groups-priority" });
  hint.createSpan({ cls: "classbinder-muted", text: t.rules.priority });
  actionButton(hint, { label: t.rules.openAdmin, icon: "settings", isPrimary: false, onClick: () => void view.startAdmin("groups") });
  renderStatus(view, root);
}

function problemText(view: GradesView, kind: PeopleKind, problem: EntryProblem): string {
  if (problem.isDouble) return t.rules.double(t.rules.names[kind]);
  return t.rules.against(problem.people.map((id) => labelOf(view, id)).join(", "), t.rules.names[problem.against]);
}

const isPeopleKind = (kind: string): kind is PeopleKind => (PEOPLE_KINDS as readonly string[]).includes(kind);

function ruleRow(view: GradesView, box: HTMLElement, className: string, kind: PeopleKind, isOn: boolean): void {
  const entries = rulesOfClass(view.groups.rules, className)[kind];
  const name = t.rules.names[kind];
  const row = new Setting(box).setName(isOn ? name : t.rules.off(name)).setDesc(entries.length === 0 ? `${t.rules.descriptions[kind]} ${t.rules.nobody}` : t.rules.descriptions[kind]);
  const chips = row.infoEl.createDiv({ cls: "classbinder-groups-chips" });
  entries.forEach((people, index) => {
    const names = people.map((id) => labelOf(view, id)).join(", ");
    const problem = savedEntryProblem(rulesOfClass(view.groups.rules, className), kind, index);
    const chip = chips.createSpan({ cls: `classbinder-groups-chip${problem ? " is-wrong" : ""}` });
    if (problem) setIcon(chip.createSpan({ cls: "classbinder-groups-broken", attr: { "aria-hidden": "true" } }), "alert-triangle");
    const text = chip.createSpan({ text: names });
    if (problem) text.createDiv({ cls: "classbinder-groups-problem", text: problemText(view, kind, problem) });
    const remove = chip.createEl("button", { cls: "clickable-icon", attr: { type: "button", "aria-label": t.rules.remove(names) } });
    setIcon(remove, "x");
    remove.addEventListener("click", () => void changeRules(view, (rules) => removeEntry(rules, className, kind, index)));
  });
  row.addButton((b) => {
    styleButton(b.buttonEl, t.rules.enter, "plus");
    b.onClick(() => enterPeople(view, className, kind));
  });
}

function enterPeople(view: GradesView, className: string, kind: PeopleKind): void {
  const people = currentIds(view, className).map((id) => [id, labelOf(view, id)] as const);
  const field = { key: "people", label: t.rules.people, description: t.rules.peopleDescription, kind: "checklist" as const, arePeople: true, value: "", options: people };
  new FormModal(view.app, t.rules.enterTitle(t.rules.names[kind], className), [field], t.rules.enter, async (v) => {
    const chosen = linesOf(v.people);
    if (chosen.length < 2) return { field: "people", message: t.rules.tooFew };
    const problem = entryProblem(rulesOfClass(view.groups.rules, className), kind, chosen);
    if (problem) return { field: "people", message: problemText(view, kind, problem) };
    mustBeSaved(await changeRules(view, (rules) => addEntry(rules, className, kind, chosen)));
    return null;
  }).open();
}
