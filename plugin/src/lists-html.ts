/**
 * Printable A4 pages of a tick list and of the make-up list: black and white, no scripts, nothing loaded from outside.
 * Up to 30 people stand on one page with rows as high as the page allows; more flow on with the head row repeated.
 */
import { messages } from "../../src/core/index.js";
import { escapeHtml } from "./sheet-html.js";
import { columnTotals, formatAmount, hasRemarks, isDone, type Checklist } from "./lists.js";
import { shownDate } from "./view-helpers.js";
const ONE_PAGE = 30;
/** Room for the rows on the first page, in mm: 273 mm of content minus heading, fields, table head and footer. */
const ROOM_MM = 214;
const MAX_ROW_MM = 11;

export type PrintWhat = "empty" | "filled" | "open";

export interface PrintPerson {
  studentId: string;
  /** The name, or the code when names are hidden or a covered sheet is wanted. */
  label: string;
  isCurrent: boolean;
}

export interface ChecklistPrint {
  list: Checklist;
  people: readonly PrintPerson[];
  what: PrintWhat;
  withRemarks: boolean;
  language: string;
  heading: string;
}

const rowMm = (rows: number) => Math.min(MAX_ROW_MM, Math.floor((ROOM_MM / Math.min(Math.max(rows, 1), ONE_PAGE)) * 10) / 10);

const STYLE = `<style>
@page { size: A4; margin: 12mm 14mm 12mm 16mm; }
@media screen { body { width: 210mm; padding: 12mm 14mm 12mm 16mm; background: #fff; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif; font-size: 10pt; line-height: 1.2; color: #111; font-variant-numeric: tabular-nums; }
h1 { font-size: 16pt; font-weight: 600; margin: 0 0 3mm; }
.fields { display: flex; gap: 8mm; padding-bottom: 3mm; margin-bottom: 3mm; border-bottom: 0.5pt solid #999; }
.label { font-size: 7pt; color: #555; text-transform: uppercase; letter-spacing: 0.04em; }
.value { font-size: 11pt; font-weight: 500; margin-top: 1mm; overflow-wrap: anywhere; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
thead { display: table-header-group; }
th { font-weight: 600; text-align: left; font-size: 8pt; padding: 1mm 1.5mm; border-bottom: 0.75pt solid #111; vertical-align: bottom; }
td { padding: 0 1.5mm; border-bottom: 0.4pt solid #bbb; vertical-align: middle; overflow-wrap: anywhere; }
th.nr, td.nr { width: 8mm; text-align: right; color: #666; }
th.tick, td.tick { width: 27mm; text-align: center; }
td.remark { font-size: 8.5pt; }
.box { display: inline-block; width: 4.2mm; height: 4.2mm; border: 1.1pt solid #111; vertical-align: middle; font-size: 4.6mm; line-height: 3.9mm; text-align: center; font-weight: 900; color: #000; -webkit-text-stroke: 0.6pt #000; }
.box.on::after { content: "\\2713"; }
tfoot td { border-top: 0.75pt solid #111; border-bottom: none; font-weight: 600; text-align: center; padding-top: 1.5mm; padding-bottom: 1.5mm; }
tfoot td.name { text-align: left; }
tfoot .sum { font-weight: 400; font-size: 8.5pt; }
tr { break-inside: avoid; }
.foot { padding-top: 3mm; font-size: 7.5pt; color: #666; }
.note { padding-top: 6mm; color: #555; }
</style>`;

const field = (label: string, value: string) => `<div class="field"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div></div>`;
const document = (title: string, language: string, body: string) => `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>${STYLE}</head><body>${body}</body></html>`;

/** The people to print for the choice; "open" keeps those for whom something is missing and who are still in the class. */
export function printedPeople(list: Checklist, people: readonly PrintPerson[], what: PrintWhat): PrintPerson[] {
  return what === "open" ? people.filter((p) => p.isCurrent && !isDone(list, p.studentId)) : [...people];
}

export function checklistHtml(input: ChecklistPrint): string {
  const t = messages.plugin.lists;
  const { list, what } = input;
  const e = escapeHtml;
  const shown = printedPeople(list, input.people, what);
  const showTicks = what === "filled";
  const remarks = input.withRemarks && showTicks && hasRemarks(list);
  const height = rowMm(shown.length);
  const head = `<th class="nr"></th><th>${e(t.page.nameHeader)}</th>${list.columns.map((c) => `<th class="tick">${e(c.name)}</th>`).join("")}${remarks ? `<th>${e(t.page.remarkHeader)}</th>` : ""}`;
  const rows = shown
    .map((p, i) => {
      const cells = list.columns.map((c) => `<td class="tick"><span class="box${showTicks && list.done[p.studentId]?.includes(c.id) ? " on" : ""}"></span></td>`).join("");
      const label = p.isCurrent ? p.label : `${p.label} (${t.page.left})`;
      return `<tr class="row" style="height:${height}mm"><td class="nr">${i + 1}</td><td class="name">${e(label)}</td>${cells}${remarks ? `<td class="remark">${e(list.remarks[p.studentId] ?? "")}</td>` : ""}</tr>`;
    })
    .join("");
  const money = (cents: number) => formatAmount(cents, messages.format.locale);
  const sums = columnTotals(list, input.people.map((p) => ({ studentId: p.studentId, isCurrent: p.isCurrent })));
  const foot = showTicks && shown.length > 0
    ? `<tfoot><tr><td class="nr"></td><td class="name">${e(t.print.total)}</td>${sums.map((c) => `<td class="tick">${e(t.page.count(c.done, c.total))}${c.cents ? `<div class="sum">${e(t.page.count(money(c.cents.done), money(c.cents.total)))}</div>` : ""}</td>`).join("")}${remarks ? "<td></td>" : ""}</tr></tfoot>`
    : "";
  const body = shown.length === 0 ? `<p class="note">${e(t.print.empty)}</p>` : `<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody>${foot}</table>`;
  const fields = `<div class="fields">${field(t.print.classLabel, list.className)}${list.due ? field(t.print.dueLabel, shownDate(list.due)) : ""}</div>`;
  return document(input.heading, input.language, `<h1>${e(input.heading)}</h1>${fields}${body}`);
}

export interface MakeupPrintRow {
  who: string;
  where: string;
  what: string;
  date: string;
}

export interface MakeupPrint {
  rows: readonly MakeupPrintRow[];
  heading: string;
  scope: string;
  heads: { who: string; where: string; what: string; date: string };
  language: string;
}

export function makeupHtml(input: MakeupPrint): string {
  const t = messages.plugin.lists;
  const e = escapeHtml;
  const height = rowMm(input.rows.length);
  const rows = input.rows
    .map((r, i) => `<tr class="row" style="height:${height}mm"><td class="nr">${i + 1}</td><td>${e(r.who)}</td><td>${e(r.where)}</td><td>${e(r.what)}</td><td>${e(r.date)}</td></tr>`)
    .join("");
  const h = input.heads;
  const body = input.rows.length === 0 ? `<p class="note">${e(t.print.empty)}</p>` : `<table><thead><tr><th class="nr"></th><th>${e(h.who)}</th><th>${e(h.where)}</th><th>${e(h.what)}</th><th>${e(h.date)}</th></tr></thead><tbody>${rows}</tbody></table>`;
  return document(input.heading, input.language, `<h1>${e(input.heading)}</h1><div class="fields">${field(t.print.classLabel, input.scope)}</div>${body}`);
}
