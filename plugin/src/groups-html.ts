/** Printable A4 pages of the groups: table cards, signs to fold and an overview. Black and white, no scripts, nothing loaded from outside, never a rule or who is absent. */
import { messages } from "../../src/core/index.js";
import { jobText } from "./group-jobs.js";
import type { GroupSet } from "./groups.js";
import { membersOf, otherSide, sidesOf, type GroupSide } from "./jigsaw.js";
import { expertNote, expertPlace, sideHeading, sideLabel } from "./groups-cards.js";
import { escapeHtml as e } from "./sheet-html.js";

export type GroupsPrintWhat = "cards" | "tents" | "overview";

export interface GroupsPrint {
  set: GroupSet;
  what: GroupsPrintWhat;
  /** Which groups of a jigsaw; the order is that of the lesson. */
  sides: readonly GroupSide[];
  labelOf: (id: string) => string;
  language: string;
}

const t = messages.plugin.groups;
const CARDS_PER_PAGE = 8;
/** More people than this do not fit on half a sheet in the large letters. */
const LARGE_LETTERS = 9;
/** A title with more letters is set smaller on a card, so everything fits. */
const LONG_TITLE = 40;

const STYLE = `<style>
@page { size: A4; margin: 10mm; }
@media screen { body { width: 210mm; padding: 10mm; background: #fff; } }
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif; font-size: 11pt; line-height: 1.25; color: #111; }
h1 { font-size: 16pt; font-weight: 600; margin: 0 0 1mm; }
h2 { font-size: 12pt; font-weight: 600; margin: 6mm 0 2mm; }
.sub { color: #555; margin: 0 0 3mm; }
.page { break-after: page; }
.page:last-child { break-after: auto; }
.cards { display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: 68mm; }
.card { border: 0.4pt dashed #888; padding: 6mm; display: flex; flex-direction: column; justify-content: center; text-align: center; overflow: hidden; break-inside: avoid; }
.card .name { font-size: 20pt; font-weight: 600; overflow-wrap: anywhere; }
.card .line { font-size: 13pt; margin-top: 2mm; overflow-wrap: anywhere; }
.card .station { font-size: 17pt; font-weight: 600; margin-top: 2mm; overflow-wrap: anywhere; }
.card .station.long { font-size: 13pt; }
.card .way { font-size: 10pt; color: #444; margin-top: 1.5mm; overflow-wrap: anywhere; }
.tent { height: 276mm; display: grid; grid-template-rows: 1fr 1fr; }
.side { display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 6mm; overflow: hidden; }
.side.back { transform: rotate(180deg); }
.side.front { border-top: 0.4pt dashed #888; }
.side .title { font-size: 40pt; font-weight: 700; line-height: 1.1; margin-bottom: 6mm; overflow-wrap: anywhere; }
.side .member { font-size: 17pt; margin-top: 1.5mm; max-width: 100%; overflow-wrap: anywhere; }
.side.many .title { font-size: 28pt; margin-bottom: 3mm; }
.side.many .member { font-size: 12pt; margin-top: 0.8mm; }
.side .job { color: #444; }
.groups { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.group { border: 0.6pt solid #333; border-radius: 2mm; padding: 3mm 4mm; break-inside: avoid; }
.group b { display: block; margin-bottom: 1.5mm; overflow-wrap: anywhere; }
.group .member { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1.5mm; padding: 0.8mm 0; border-top: 0.3pt solid #ccc; }
.group .member span { max-width: 100%; overflow-wrap: anywhere; }
.group .job { color: #555; font-size: 9pt; margin-left: auto; text-align: right; }
</style>`;

interface PrintedGroup {
  title: string;
  members: { id: string; name: string; note: string }[];
}

const sidesToPrint = (p: GroupsPrint): GroupSide[] => sidesOf(p.set).filter((side) => p.set.kind !== "jigsaw" || p.sides.includes(side));

/** The group of a person among those of a side; the expert group as `experts` names it. */
function groupOf(set: GroupSet, side: GroupSide, id: string, experts: typeof expertNote): string {
  return side === "experts" ? experts(set, set.topicOf[id]!) : sideLabel(set, side, set.groups.findIndex((g) => g.members.includes(id)));
}

/** Behind each name stands the job, in a jigsaw the other group. */
function groupsOf(p: GroupsPrint, side: GroupSide): PrintedGroup[] {
  const note = (id: string) => (p.set.kind === "jigsaw" ? groupOf(p.set, otherSide(side), id, expertNote) : jobText(p.set, id));
  return membersOf(p.set, side).map((members, index) => ({ title: sideLabel(p.set, side, index), members: members.map((id) => ({ id, name: p.labelOf(id), note: note(id) })) })).filter((g) => g.members.length > 0);
}

/** Where a person goes after the group of this side. */
function wayFrom(set: GroupSet, side: GroupSide, id: string): string[] {
  const [first, second] = sidesOf(set);
  if (first === undefined || second === undefined) return [];
  return [...(side === first ? [t.then(groupOf(set, second, id, expertPlace))] : []), ...(set.returns ? [t.last(groupOf(set, first, id, expertPlace))] : [])];
}

const line = (cls: string, text: string): string => (text === "" ? "" : `<div class="${cls}">${e(text)}</div>`);
const memberLine = (m: PrintedGroup["members"][number]) => `<div class="member"><span>${e(m.name)}</span>${m.note === "" ? "" : `<span class="job">${e(m.note)}</span>`}</div>`;

function cards(p: GroupsPrint): string {
  const isJigsaw = p.set.kind === "jigsaw";
  const card = (side: GroupSide, title: string, m: PrintedGroup["members"][number]) =>
    `<div class="card">${line("name", m.name)}${line(isJigsaw ? `station${title.length > LONG_TITLE ? " long" : ""}` : "line", title)}${isJigsaw ? wayFrom(p.set, side, m.id).map((way) => line("way", way)).join("") : line("line", m.note)}</div>`;
  // Each kind of groups starts on a sheet of its own, so its cards can be handed out at their time.
  return sidesToPrint(p).map((side) => {
    const all = groupsOf(p, side).flatMap((g) => g.members.map((m) => card(side, g.title, m)));
    return Array.from({ length: Math.ceil(all.length / CARDS_PER_PAGE) }, (_, i) => `<div class="page cards">${all.slice(i * CARDS_PER_PAGE, (i + 1) * CARDS_PER_PAGE).join("")}</div>`).join("");
  }).join("");
}

function tents(p: GroupsPrint): string {
  const note = (text: string) => (p.set.kind === "jigsaw" ? `(${text})` : `· ${text}`);
  const half = (g: PrintedGroup, cls: string) => `<div class="side ${cls}${g.members.length > LARGE_LETTERS ? " many" : ""}"><div class="title">${e(g.title)}</div>${g.members.map((m) => `<div class="member">${e(m.name)}${m.note === "" ? "" : ` <span class="job">${e(note(m.note))}</span>`}</div>`).join("")}</div>`;
  return sidesToPrint(p).flatMap((side) => groupsOf(p, side)).map((g) => `<div class="page tent">${half(g, "back")}${half(g, "front")}</div>`).join("");
}

function overview(p: GroupsPrint): string {
  const sides = sidesToPrint(p);
  const heading = (side: GroupSide) => (p.set.kind !== "jigsaw" ? "" : `<h2>${e(sides.length > 1 ? sideHeading(p.set, side) : t.sides[side])}</h2>`);
  const block = (side: GroupSide) => `${heading(side)}<div class="groups">${groupsOf(p, side).map((g) => `<div class="group"><b>${e(g.title)}</b>${g.members.map(memberLine).join("")}</div>`).join("")}</div>`;
  return `<h1>${e(p.set.name)}</h1><p class="sub">${e(p.set.className)}</p>${sides.map(block).join("")}`;
}

const PAGES: Record<GroupsPrintWhat, (p: GroupsPrint) => string> = { cards, tents, overview };

export const groupsHtml = (p: GroupsPrint): string => `<!doctype html><html lang="${p.language}"><head><meta charset="utf-8"><title>${e(p.set.name)}</title>${STYLE}</head><body>${PAGES[p.what](p)}</body></html>`;
