/** The two questions before a student is deleted: what goes and what stays, then the code typed by hand. */
import { Modal, Setting, type App, type ButtonComponent } from "obsidian";
import { messages } from "../../src/core/index.js";
import { SaveLock } from "./dialog-save.js";
import { markDestructive } from "./dom.js";
import type { EraseInfo } from "./view-erase.js";

const text = messages.plugin;
const t = messages.plugin.admin.erase;

export interface EraseRequest {
  id: string;
  /** The name while names are shown, else the code. */
  label: string;
  info: EraseInfo;
  courseName: (courseId: string) => string;
  /** Deletes; the answer is why it did not work, or null. */
  onErase: () => Promise<string | null>;
}

/** One line per kind of data there is; what the student does not have is not named. */
export function erasedLines(info: EraseInfo, courseName: (courseId: string) => string): string[] {
  const some = (count: number, line: (count: number) => string): string[] => (count > 0 ? [line(count)] : []);
  return [
    ...info.courses.filter((c) => c.entries + c.remarks > 0).map((c) => t.course(courseName(c.courseId), c.entries, c.remarks)),
    ...some(info.setGrades, t.setGrades),
    ...some(info.talks, t.talks),
    ...some(info.notes, t.notes),
    ...some(info.lists, t.lists),
    ...some(info.groups, t.groups),
    ...some(info.rules, t.rules),
    t.membership(info.classes),
  ];
}

export class EraseModal extends Modal {
  private readonly lock = new SaveLock();

  constructor(app: App, private readonly request: EraseRequest) {
    super(app);
  }

  onOpen(): void {
    const { id, label } = this.request;
    this.setTitle(t.title(label === id ? id : `${label} (${id})`));
    this.contentEl.addClass("classbinder-modal");
    this.showOverview();
  }

  private list(title: string, lines: readonly string[]): void {
    this.contentEl.createEl("p", { cls: "classbinder-erase-heading", text: title });
    const list = this.contentEl.createEl("ul", { cls: "classbinder-erase-list" });
    for (const line of lines) list.createEl("li", { text: line });
  }

  private showOverview(): void {
    const { info, courseName } = this.request;
    this.contentEl.createEl("p", { cls: "classbinder-erase-instead", text: t.instead });
    this.list(t.goes, erasedLines(info, courseName));
    this.list(t.stays, [t.code, t.backups, t.exports, ...(info.notes > 0 && info.hasTrash ? [t.trash] : []), t.typed]);
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) => b.setButtonText(t.next).onClick(() => this.showConfirmation()));
  }

  private showConfirmation(): void {
    const { id, onErase } = this.request;
    this.contentEl.empty();
    this.contentEl.createEl("p", { text: t.noUndo });
    let typed = "";
    let erase: ButtonComponent | null = null;
    const isRight = () => typed.trim().toUpperCase() === id;
    const error = createDiv({ cls: "classbinder-error-text", attr: { role: "alert" } });
    const run = async (): Promise<void> => {
      if (!isRight()) return;
      const problem = await this.lock.run(onErase);
      if (problem === null) this.close();
      else if (problem !== undefined) error.setText(problem);
    };
    new Setting(this.contentEl).setName(t.typeCode(id)).addText((field) => {
      field.onChange((value) => {
        typed = value;
        erase?.setDisabled(!isRight());
      });
      field.inputEl.setAttr("aria-label", t.typeCode(id));
      field.inputEl.setAttr("autocapitalize", "characters");
      field.inputEl.setAttr("autocomplete", "off");
      field.inputEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter") void run();
      });
      window.setTimeout(() => field.inputEl.focus(), 0);
    });
    this.contentEl.appendChild(error);
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) => {
        erase = b;
        this.lock.add(b);
        markDestructive(b.setButtonText(t.confirm)).setDisabled(true).onClick(() => void run());
      });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
