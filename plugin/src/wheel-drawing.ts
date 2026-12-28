/** The wheel as a drawing: one slice per name, the pointer at the top. */
import { messages } from "../../src/core/index.js";
import { nameDrawing } from "./drawing-name.js";

const SVG = "http://www.w3.org/2000/svg";
const RADIUS = 190;
const LABEL_AT = 178;
const HUB = 26;
const COLORS = 6;
const LABEL_SIZE = 15;
/** Longer names get smaller letters, down to this; only then they are cut. */
const SMALLEST_LABEL = 9;
/** Average width of a letter as a part of its size, on the safe side. */
const LETTER = 0.58;
const LABEL_LENGTH = LABEL_AT - HUB - 4;

const point = (angle: number) => `${RADIUS * Math.sin(angle)} ${-RADIUS * Math.cos(angle)}`;

function add(parent: Element, name: string, attrs: Record<string, string>, cls = ""): SVGElement {
  const node = parent.ownerDocument.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (cls !== "") node.setAttribute("class", cls);
  parent.appendChild(node);
  return node;
}

/** The colours go round; the last slice must not have the colour of the first one next to it. */
export const colorOf = (slice: number, slices: number): number => (slices % COLORS === 1 && slice === slices - 1 ? 2 : slice % COLORS);

/** The name as it stands on a slice, and the size of its letters. */
export function wheelLabel(name: string): { text: string; size: number } {
  const size = Math.min(LABEL_SIZE, LABEL_LENGTH / (name.length * LETTER));
  if (size >= SMALLEST_LABEL) return { text: name, size: Math.round(size * 10) / 10 };
  const longest = Math.floor(LABEL_LENGTH / (SMALLEST_LABEL * LETTER));
  return { text: `${name.slice(0, longest - 1)}…`, size: SMALLEST_LABEL };
}

/** Draws the wheel and returns the part that turns. */
export function drawWheel(parent: HTMLElement, names: readonly string[]): Element {
  const count = names.length;
  const svg = add(parent, "svg", { viewBox: "-200 -214 400 414" }, "classbinder-wheel-drawing");
  nameDrawing(svg, messages.plugin.groups.wheel.label(count));
  const disc = add(svg, "g", {});
  const slice = (2 * Math.PI) / count;
  names.forEach((name, k) => {
    const cls = `classbinder-wheel-slice is-color-${colorOf(k, count)}`;
    if (count === 1) add(disc, "circle", { r: String(RADIUS) }, cls);
    else add(disc, "path", { d: `M0 0L${point(k * slice)}A${RADIUS} ${RADIUS} 0 0 1 ${point((k + 1) * slice)}Z` }, cls);
    const { text, size } = wheelLabel(name);
    const label = add(disc, "text", { transform: `rotate(${((k + 0.5) * 360) / count - 90}) translate(${LABEL_AT} 0)`, "font-size": String(size), "text-anchor": "end", "dominant-baseline": "central" }, "classbinder-wheel-label");
    label.textContent = text;
  });
  add(disc, "circle", { r: String(HUB) }, "classbinder-wheel-hub");
  add(svg, "path", { d: "M-14 -212H14L0 -180Z" }, "classbinder-wheel-pointer");
  return disc;
}
