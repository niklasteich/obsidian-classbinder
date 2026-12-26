import { Modal, Notice, Setting, type App, type ButtonComponent } from "obsidian";
import { messages, STUDENT_ID_PATTERN } from "../../src/core/index.js";
import { decodeCsv, parseCsvTable, type CsvTable } from "./csv.js";
import { rangeOf } from "./marks.js";
import { EXCUSED, guessColumns, planResults, type Columns, type ImportSetup, type PlanStudent, type ResultsPlan } from "./results-import.js";

const text = messages.plugin;
const t = messages.plugin.resultsImport;

export interface ResultsImportContext {
  setup: ImportSetup;
  /** "Punkte (Höchstpunkte 50)": what the values of the file are read as. */
  unit: string;
  students: readonly PlanStudent[];
  /** What the table shows for a student: the name, or the code while names are hidden. */
  labelOf: (studentId: string) => string;
  showNames: boolean;
  /** What the table holds now (typed text or "excused"). */
  existing: () => ReadonlyMap<string, string>;
  onFill: (values: Map<string, string>) => void;
}

/**
 * "Fill from CSV" in the entry table of an assessment: choose the file, check how its lines were matched, then fill the table.
 * Nothing is saved here; the table is saved with "Save results" like every typed value.
 */
export class ResultsImportModal extends Modal {
  private table: CsvTable | null = null;
  private columns: Columns = { who: 0, value: 1 };
  private readonly assignments = new Map<number, string | null>();
  private readonly accepted = new Set<string>();
  private preview!: HTMLElement;
  private fill!: ButtonComponent;
  private plan: ResultsPlan | null = null;
  private fileName = "";

  constructor(app: App, private readonly ctx: ResultsImportContext) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(t.title);
    contentEl.addClass("classbinder-modal");
    const input = createEl("input", { attr: { type: "file", accept: ".csv,.txt,text/csv,text/plain", "aria-label": t.fileLabel } });
    input.addClass("classbinder-sr-only");
    new Setting(contentEl)
      .setName(t.fileLabel)
      .setDesc(t.fileDescription)
      .addButton((b) => b.setButtonText(t.chooseFile).onClick(() => input.click()));
    contentEl.appendChild(input);
    input.addEventListener("change", () => void this.read(input.files?.[0]));
    this.preview = contentEl.createDiv({ cls: "classbinder-import-preview", attr: { "aria-live": "polite" } });
    this.preview.createEl("p", { cls: "classbinder-muted", text: t.noFile });
    new Setting(contentEl)
      .addButton((b) => b.setButtonText(text.cancel).onClick(() => this.close()))
      .addButton((b) => {
        this.fill = b;
        b.setButtonText(t.fill).setCta().setDisabled(true).onClick(() => this.apply());
      });
  }

  private async read(file: File | undefined): Promise<void> {
    if (!file) return;
    this.table = parseCsvTable(decodeCsv(await file.arrayBuffer()));
    this.columns = guessColumns(this.table.header);
    this.assignments.clear();
    this.accepted.clear();
    this.fileName = file.name;
    this.render();
  }

  private values(): Map<string, string> {
    const values = new Map(this.plan?.fill);
    for (const c of this.plan?.conflicts ?? []) if (this.accepted.has(c.studentId)) values.set(c.studentId, c.now);
    return values;
  }

  private apply(): void {
    try {
      this.ctx.onFill(this.values());
    } catch (error) {
      // Never silent: the dialog stays open and says why.
      new Notice(t.fillFailed(error instanceof Error ? error.message : String(error)));
      return;
    }
    this.close();
  }

  private render(): void {
    const table = this.table!;
    const p = this.preview;
    p.empty();
    p.createEl("p", { cls: "classbinder-muted", text: t.chosen(this.fileName) });
    this.columnChoice(p, t.whoColumn, "who", table.header);
    this.columnChoice(p, t.valueColumn, "value", table.header);
    p.createEl("p", { cls: "classbinder-muted", text: t.kindLine(this.ctx.unit) });
    this.plan = planResults({ table, columns: this.columns, setup: this.ctx.setup, students: this.ctx.students, existing: this.ctx.existing(), assignments: this.assignments });
    const plan = this.plan;
    p.createEl("p", { text: t.summary({ taken: plan.taken, total: plan.total, differ: plan.conflicts.length, unmatched: plan.unmatched.length, invalid: plan.invalid.length, blank: plan.blank.length, missing: plan.missing.length }) });
    this.unmatchedList(p, plan);
    this.invalidList(p, plan);
    this.differList(p, plan);
    this.names(p, t.missingHeading(plan.missing.length), plan.missing);
    const count = this.values().size;
    // setDisabled, not the element's own flag: the button of Obsidian ignores a click while the component is disabled.
    this.fill.setDisabled(count === 0);
    if (count === 0 && plan.taken === 0) p.createEl("p", { cls: "classbinder-muted", text: t.nothingToFill });
  }

  private columnChoice(parent: HTMLElement, label: string, which: keyof Columns, header: readonly string[]): void {
    new Setting(parent).setName(label).addDropdown((d) => {
      for (const [i, name] of header.entries()) d.addOption(String(i), name === "" ? String(i + 1) : name);
      d.setValue(String(this.columns[which])).onChange((value) => {
        this.columns[which] = Number(value);
        this.assignments.clear();
        this.accepted.clear();
        this.render();
      });
    });
  }

  /** What the file says in a cell: a code always, a name only while names are shown. */
  private whoShown(who: string, line: number): string {
    return STUDENT_ID_PATTERN.test(who.toUpperCase()) || this.ctx.showNames ? who : t.hiddenName(line);
  }

  private valueShown = (value: string) => (value === EXCUSED ? text.excused : value);

  private section(parent: HTMLElement, title: string, count: number): HTMLElement | null {
    if (count === 0) return null;
    parent.createEl("h3", { text: title });
    return parent.createDiv({ cls: "classbinder-import-list" });
  }

  private unmatchedList(parent: HTMLElement, plan: ResultsPlan): void {
    const box = this.section(parent, t.unmatchedHeading(plan.unmatched.length), plan.unmatched.length);
    if (!box) return;
    for (const u of plan.unmatched) {
      const row = new Setting(box).setName(t.unmatchedLine(u.line, this.whoShown(u.who, u.line), u.raw)).setDesc(t.problems[u.problem]);
      row.addDropdown((d) => {
        d.addOption("", t.choosePerson);
        for (const s of this.ctx.students) d.addOption(s.studentId, this.ctx.labelOf(s.studentId));
        d.onChange((id) => {
          if (id !== "") this.assignments.set(u.line, id);
          this.render();
        });
      });
      row.addButton((b) => b.setButtonText(t.skip).onClick(() => {
        this.assignments.set(u.line, null);
        this.render();
      }));
    }
  }

  private invalidList(parent: HTMLElement, plan: ResultsPlan): void {
    const box = this.section(parent, t.invalidHeading(plan.invalid.length), plan.invalid.length);
    if (!box) return;
    for (const i of plan.invalid) {
      const student = this.ctx.students.find((s) => s.studentId === i.studentId);
      const hint = i.reason.kind === "high" ? t.tooHigh(i.raw, String(i.reason.limit).replace(".", messages.format.decimalSeparator)) : t.notAllowed(i.raw, rangeOf(this.ctx.setup.scale, this.ctx.setup.max, student?.allowsDecimals ?? true));
      new Setting(box).setName(`${this.ctx.labelOf(i.studentId)}`).setDesc(hint);
    }
  }

  private differList(parent: HTMLElement, plan: ResultsPlan): void {
    const box = this.section(parent, t.differHeading(plan.conflicts.length), plan.conflicts.length);
    if (!box) return;
    new Setting(box).addButton((b) => b.setButtonText(t.takeAll).onClick(() => {
      for (const c of plan.conflicts) this.accepted.add(c.studentId);
      this.render();
    }));
    for (const c of plan.conflicts) {
      const isTaken = this.accepted.has(c.studentId);
      new Setting(box)
        .setName(this.ctx.labelOf(c.studentId))
        .setDesc(t.differLine(this.valueShown(c.was), this.valueShown(c.now)))
        .addButton((b) => b.setButtonText(isTaken ? t.taken : t.take).onClick(() => {
          if (isTaken) this.accepted.delete(c.studentId);
          else this.accepted.add(c.studentId);
          this.render();
        }));
    }
  }

  private names(parent: HTMLElement, title: string, ids: readonly string[]): void {
    if (ids.length === 0) return;
    parent.createEl("h3", { text: title });
    parent.createEl("p", { cls: "classbinder-muted", text: ids.map((id) => this.ctx.labelOf(id)).join(", ") });
  }

  onClose(): void {
    this.table = null;
    this.contentEl.empty();
  }
}
