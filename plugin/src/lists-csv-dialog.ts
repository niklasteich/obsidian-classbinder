/** The dialog "Export as CSV" of a list: who, which columns, which rows; then the system dialog for the place of the file. */
import { Notice } from "obsidian";
import { languageInUse, messages } from "../../src/core/index.js";
import { systemDialog } from "./admin-keys.js";
import type { FormField } from "./form-modal.js";
import { FormModal } from "./form-modal.js";
import { csvFileName, csvPeople, listCsv, REMARK, type CsvInput, type CsvPersons, type CsvRows } from "./lists-csv.js";
import type { PrintPerson } from "./lists-html.js";
import { hasRemarks, type Checklist } from "./lists.js";
import { today } from "./view-helpers.js";
import type { GradesView } from "./view.js";

const t = messages.plugin.lists.csv;

/** What the choice makes of the list: the input of the file, read from the values of the dialog. */
export function csvInputOf(list: Checklist, people: readonly PrintPerson[], hasNames: boolean, values: Record<string, string>, language: string): CsvInput {
  const persons: CsvPersons = values.persons === "name" || values.persons === "both" ? values.persons : "code";
  return { list, people, hasNames, persons, columns: (values.columns ?? "").split("\n").filter(Boolean), rows: values.rows === "open" || values.rows === "done" ? values.rows : "all", language };
}

/** The fields: the choices for people and rows start with what was chosen last; the columns are all ticked. */
export function csvFields(list: Checklist, people: readonly PrintPerson[], hasNames: boolean, remembered: { persons: CsvPersons; rows: CsvRows }): FormField[] {
  const optionsOf = (names: Record<string, string>, keys: readonly string[]) => keys.map((k) => [k, names[k]!] as const);
  const columns = [...list.columns.map((c) => [c.id, c.name] as const), ...(hasRemarks(list) ? [[REMARK, t.remark] as const] : [])];
  const summary = (value: (key: string) => string) => {
    const input = csvInputOf(list, people, hasNames, { persons: value("persons"), columns: value("columns"), rows: value("rows") }, "de");
    return csvPeople(input).length === 0 ? t.nothing : t.summary(csvPeople(input).length, input.columns.length);
  };
  return [
    {
      key: "persons",
      label: t.persons,
      ...(hasNames ? {} : { description: t.personsNoNames }),
      kind: "select",
      value: hasNames ? remembered.persons : "code",
      options: hasNames ? optionsOf(t.personsOptions, ["both", "name", "code"]) : optionsOf(t.personsOptions, ["code"]),
    },
    { key: "columns", label: t.columns, description: t.columnsDescription, kind: "checklist", value: columns.map(([id]) => id).join("\n"), options: columns },
    { key: "rows", label: t.rows, description: t.rowsDescription, kind: "select", value: remembered.rows, options: optionsOf(t.rowsOptions, ["all", "open", "done"]) },
    { key: "summary", label: "", kind: "note", value: "", description: summary },
  ];
}

export function openCsvExport(view: GradesView, list: Checklist, people: readonly PrintPerson[], hasNames: boolean): void {
  const dialog = systemDialog();
  if (!dialog) return void new Notice(messages.plugin.lists.page.csvDesktopOnly);
  const { settings } = view.plugin;
  const hasRows = (value: (key: string) => string) => csvPeople(csvInputOf(list, people, hasNames, { persons: value("persons"), columns: value("columns"), rows: value("rows") }, "de")).length > 0;
  const run = async (values: Record<string, string>): Promise<string | null> => {
    const input = csvInputOf(list, people, hasNames, values, languageInUse());
    if (csvPeople(input).length === 0) return t.nothing;
    const path = dialog.showSaveDialogSync({ title: t.dialogTitle(list.name), defaultPath: csvFileName(list.name, today()), filters: [{ name: "CSV", extensions: ["csv"] }] });
    // A cancelled system dialog leaves this one open for another try.
    if (!path) return "";
    await view.plugin.files.write(path, listCsv(input));
    if (hasNames) settings.csvPersons = input.persons;
    settings.csvRows = input.rows;
    await view.plugin.saveData(settings);
    new Notice(messages.plugin.lists.page.csvDone(path));
    return null;
  };
  new FormModal(view.app, t.title(list.name), csvFields(list, people, hasNames, { persons: settings.csvPersons, rows: settings.csvRows }), t.export, run, undefined, "download", false, { mainVisible: hasRows }).open();
}
