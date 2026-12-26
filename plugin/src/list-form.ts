/** The dialog to create or edit a list: name, columns (each with an optional amount), and the people. */
import { Modal, Setting, setIcon, type App } from "obsidian";
import { messages } from "../../src/core/index.js";
import { checkListForm, type FormColumn } from "./list-form-check.js";
import { ConfirmModal } from "./form-modal.js";
import { COLUMNS_MAX, hasRemarks, removedTicks, typedAmount, type Checklist, type ChecklistEdit } from "./lists.js";

const text = messages.plugin;
const t = messages.plugin.lists.form;

export interface ListFormOptions {
  /** Null for a new list. */
  list: Checklist | null;
  /** Everybody the form offers: [code, label], in the order to show. */
  people: readonly (readonly [string, string])[];
  /** The people left out so far. */
  excluded: ReadonlySet<string>;
  /** Called with the edit; the answer is a sentence that says why it was refused, or null. */
  onSubmit: (edit: ChecklistEdit, old: Checklist | null) => Promise<string | null>;
}

export class ListFormModal extends Modal {
  private name: string;
  private hasRemarks: boolean;
  private due: string;
  private columns: FormColumn[];
  private readonly chosen: Set<string>;
  private columnsBox!: HTMLElement;
  private error!: HTMLElement;

  constructor(app: App, private readonly options: ListFormOptions) {
    super(app);
    const list = options.list;
    this.name = list?.name ?? "";
    this.hasRemarks = list ? hasRemarks(list) : false;
    this.due = list?.due ?? "";
    this.columns = list ? list.columns.map((c) => ({ id: c.id, name: c.name, amount: c.amountCents === undefined ? "" : typedAmount(c.amountCents, messages.format.decimalSeparator) })) : [{ name: "", amount: "" }];
    this.chosen = new Set(options.people.map(([id]) => id).filter((id) => !options.excluded.has(id)));
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(this.options.list ? t.editTitle : t.newTitle);
    contentEl.addClass("classbinder-modal");
    let first: HTMLElement | null = null;
    new Setting(contentEl).setName(t.name).addText((input) => {
      input.setValue(this.name).setPlaceholder(t.namePlaceholder).onChange((v) => (this.name = v));
      input.inputEl.setAttr("aria-label", t.name);
      first = input.inputEl;
    });
    new Setting(contentEl).setName(t.due).setDesc(t.dueDescription).addText((input) => {
      input.inputEl.type = "date";
      input.setValue(this.due).onChange((v) => (this.due = v));
      input.inputEl.setAttr("aria-label", t.due);
    });
    const columnsSetting = new Setting(contentEl).setName(t.columns).setDesc(t.columnsDescription);
    columnsSetting.settingEl.addClass("classbinder-setting-stacked");
    this.columnsBox = columnsSetting.controlEl.createDiv({ cls: "classbinder-list-columns" });
    this.drawColumns();
    new Setting(contentEl).setName(t.remarks).setDesc(t.remarksDescription).addToggle((toggle) => toggle.setValue(this.hasRemarks).onChange((on) => (this.hasRemarks = on)));
    this.drawPeople();
    this.error = contentEl.createDiv({ cls: "classbinder-error-text", attr: { role: "alert" } });
    new Setting(contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) => b.setButtonText(this.options.list ? t.save : t.create).setCta().onClick(() => void this.submit()));
    window.setTimeout(() => first?.focus(), 0);
  }

  private drawColumns(): void {
    const box = this.columnsBox;
    box.empty();
    this.columns.forEach((column, index) => {
      const row = box.createDiv({ cls: "classbinder-list-column" });
      const name = row.createEl("input", { type: "text", value: column.name, placeholder: t.columnPlaceholder, attr: { "aria-label": t.columnName(index + 1) } });
      name.addEventListener("input", () => (column.name = name.value));
      const amount = row.createEl("input", { type: "text", value: column.amount, placeholder: t.amountPlaceholder, attr: { "aria-label": `${t.amount}: ${t.columnName(index + 1)}`, inputmode: "decimal" } });
      amount.addClass("classbinder-list-amount");
      amount.addEventListener("input", () => (column.amount = amount.value));
      const remove = row.createEl("button", { cls: "clickable-icon", attr: { type: "button", "aria-label": `${t.removeColumn}: ${t.columnName(index + 1)}` } });
      setIcon(remove, "x");
      remove.disabled = this.columns.length === 1;
      remove.addEventListener("click", () => {
        this.columns.splice(index, 1);
        this.drawColumns();
      });
    });
    const add = box.createEl("button", { cls: "classbinder-button", text: t.addColumn, attr: { type: "button" } });
    add.disabled = this.columns.length >= COLUMNS_MAX;
    add.addEventListener("click", () => {
      this.columns.push({ name: "", amount: "" });
      this.drawColumns();
      box.querySelectorAll<HTMLInputElement>("input[type=text]:not(.classbinder-list-amount)")[this.columns.length - 1]?.focus();
    });
  }

  private drawPeople(): void {
    const setting = new Setting(this.contentEl).setName(t.people).setDesc(this.options.people.length === 0 ? t.noPeople : t.peopleDescription);
    setting.settingEl.addClass("classbinder-setting-stacked");
    const group = setting.controlEl.createDiv({ cls: "classbinder-checklist", attr: { role: "group", "aria-label": t.people } });
    for (const [id, label] of this.options.people) {
      const row = group.createEl("label", { cls: "classbinder-check" });
      const box = row.createEl("input", { type: "checkbox" });
      box.checked = this.chosen.has(id);
      row.createSpan({ text: label });
      box.addEventListener("change", () => (box.checked ? this.chosen.add(id) : this.chosen.delete(id)));
    }
  }

  private async submit(): Promise<void> {
    const everybody = this.options.people.map(([id]) => id);
    const edit = checkListForm({ name: this.name, hasRemarks: this.hasRemarks, due: this.due, columns: this.columns, chosen: [...this.chosen], everybody }, this.options.list);
    if ("problem" in edit) return void this.error.setText(edit.problem);
    const lost = this.options.list ? removedTicks(this.options.list, edit) : [];
    if (lost.length === 0) return this.save(edit);
    // The ticks of a removed column are lost: ask first; "Cancel" leaves the form as it is.
    const items = lost.map((r) => messages.plugin.lists.removeItem(r.name, r.count)).join(", ");
    new ConfirmModal(this.app, messages.plugin.lists.removeTitle, [messages.plugin.lists.removeBody(items)], messages.plugin.lists.removeConfirm, () => this.save(edit)).open();
  }

  private async save(edit: ChecklistEdit): Promise<void> {
    const problem = await this.options.onSubmit(edit, this.options.list);
    if (problem === null) this.close();
    else this.error.setText(problem);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
