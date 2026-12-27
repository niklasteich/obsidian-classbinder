/** Printable A4 pages of the groups: table cards, signs to fold and an overview. Black and white, no scripts, nothing loaded from outside, never a rule or who is absent. */
import { messages } from "../../src/core/index.js";
import { expertGroups, topicAt, topicCount, type GroupSet } from "./groups.js";
import { groupLabel, topicLabel, topicLetter } from "./groups-cards.js";
import { escapeHtml as e } from "./sheet-html.js";

export type GroupsPrintWhat = "cards" | "tents" | "overview";

export interface GroupsPrint {
  set: GroupSet;
  what: GroupsPrintWhat;
  labelOf: (id: string) => string;
  language: string;
}

const t = messages.plugin.groups;
const CARDS_PER_PAGE = 8;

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
.tent { height: 276mm; display: grid; grid-template-rows: 1fr 1fr; }
.side { display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 6mm; overflow: hidden; }
.side.back { transform: rotate(180deg); }
.side.front { border-top: 0.4pt dashed #888; }
.side .title { font-size: 40pt; font-weight: 700; line-height: 1.1; margin-bottom: 6mm; overflow-wrap: anywhere; }
.side .member { font-size: 17pt; margin-top: 1.5mm; }
.side .job { color: #444; }
.groups { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
.group { border: 0.6pt solid #333; border-radius: 2mm; padding: 3mm 4mm; break-inside: avoid; }
.group b { display: block; margin-bottom: 1.5mm; overflow-wrap: anywhere; }
.group .member { display: flex; justify-content: space-between; gap: 3mm; padding: 0.8mm 0; border-top: 0.3pt solid #ccc; }
.group .job { color: #555; font-size: 9pt; text-align: right; }
</style>`;

interface PrintedGroup {
  title: string;
  members: { name: string; note: string }[];
}

const homes = (p: GroupsPrint): PrintedGroup[] =>
  p.set.groups.map((g, index) => ({ title: groupLabel(p.set, index), members: g.members.map((id) => ({ name: p.labelOf(id), note: p.set.kind === "jigsaw" ? "" : (p.set.roles[id] ?? "") })) })).filter((g) => g.members.length > 0);

const experts = (p: GroupsPrint): PrintedGroup[] =>
  p.set.kind === "jigsaw" ? expertGroups(p.set).map((people, topic) => ({ title: topicLabel(p.set, topic), members: people.map(({ id }) => ({ name: p.labelOf(id), note: "" })) })).filter((g) => g.members.length > 0) : [];

const memberLine = (m: PrintedGroup["members"][number]) => `<div class="member"><span>${e(m.name)}</span>${m.note === "" ? "" : `<span class="job">${e(m.note)}</span>`}</div>`;

/** The lines below the name: group and job; for a jigsaw both stations. */
function cardLines(p: GroupsPrint, id: string, index: number, place: number): string[] {
  const home = groupLabel(p.set, index);
  if (p.set.kind !== "jigsaw") return [home, p.set.roles[id] ?? ""];
  const topic = topicAt(place, index, topicCount(p.set));
  const name = p.set.topics[topic];
  const station = t.print.experts(topicLetter(topic));
  return [t.print.first(name === undefined ? station : `${station} (${name})`), t.print.then(home)];
}

function cards(p: GroupsPrint): string {
  const all = p.set.groups.flatMap((g, index) =>
    g.members.map((id, place) => `<div class="card"><div class="name">${e(p.labelOf(id))}</div>${cardLines(p, id, index, place).filter(Boolean).map((l) => `<div class="line">${e(l)}</div>`).join("")}</div>`),
  );
  const pages = Array.from({ length: Math.ceil(all.length / CARDS_PER_PAGE) }, (_, i) => all.slice(i * CARDS_PER_PAGE, (i + 1) * CARDS_PER_PAGE));
  return pages.map((page) => `<div class="page cards">${page.join("")}</div>`).join("");
}

function tents(p: GroupsPrint): string {
  const side = (g: PrintedGroup, cls: string) => `<div class="side ${cls}"><div class="title">${e(g.title)}</div>${g.members.map((m) => `<div class="member">${e(m.name)}${m.note === "" ? "" : ` <span class="job">· ${e(m.note)}</span>`}</div>`).join("")}</div>`;
  return [...experts(p), ...homes(p)].map((g) => `<div class="page tent">${side(g, "back")}${side(g, "front")}</div>`).join("");
}

function overview(p: GroupsPrint): string {
  const block = (groups: PrintedGroup[]) => `<div class="groups">${groups.map((g) => `<div class="group"><b>${e(g.title)}</b>${g.members.map(memberLine).join("")}</div>`).join("")}</div>`;
  const head = `<h1>${e(p.set.name)}</h1><p class="sub">${e(p.set.className)}</p>`;
  if (p.set.kind !== "jigsaw") return head + block(homes(p));
  return `${head}<h2>${e(t.page.experts)}</h2>${block(experts(p))}<h2>${e(t.page.homes)}</h2>${block(homes(p))}`;
}

const PAGES: Record<GroupsPrintWhat, (p: GroupsPrint) => string> = { cards, tents, overview };

export const groupsHtml = (p: GroupsPrint): string => `<!doctype html><html lang="${p.language}"><head><meta charset="utf-8"><title>${e(p.set.name)}</title>${STYLE}</head><body>${PAGES[p.what](p)}</body></html>`;
