import { Notice } from "obsidian";
import type { GradesView } from "./view.js";
import type { AssessmentSetup } from "./assessment-modal.js";
import type { Table } from "./table-model.js";
import { inputUnit } from "./marks.js";
import { sortRows } from "./table-model.js";
import { nameKeys, type PlanStudent } from "./results-import.js";
import { ResultsImportModal } from "./results-import-modal.js";
import { text } from "./view-shared.js";

/** "Fill from CSV" in the entry table: the file's results go into the table; saving stays with "Save results". */
export function startResultsImport(view: GradesView, table: Table, setup: AssessmentSetup): void {
  // In the order of the entry table, so that the choice of a person is sorted like the table.
  const students = sortRows(table.rows, { column: "name", ascending: true }).map((row): PlanStudent => {
    const person = view.people.get(row.studentId);
    return { studentId: row.studentId, names: person ? nameKeys(person) : [], allowsDecimals: row.student.profile.allowsDecimalGrades };
  });
  // Two people with the same name get their code behind it, so they can be told apart in every list of the dialog.
  const shared = new Set(table.rows.filter((r, i) => table.rows.some((o, j) => j !== i && o.label === r.label)).map((r) => r.label));
  const labels = new Map(table.rows.map((r) => [r.studentId, shared.has(r.label) ? `${r.label} (${r.studentId})` : r.label]));
  new ResultsImportModal(view.app, {
    setup: { scale: setup.scale, max: setup.max },
    unit: inputUnit(setup.scale, setup.max),
    students,
    labelOf: (id) => labels.get(id) ?? id,
    showNames: view.plugin.settings.showNames,
    existing: () => view.results,
    onFill: (values) => {
      for (const [id, value] of values) view.results.set(id, value);
      view.status = { message: text.resultsImport.filled(values.size), canUndo: false };
      view.render();
      if (values.size > 0) new Notice(text.resultsImport.filled(values.size));
    },
  }).open();
}
