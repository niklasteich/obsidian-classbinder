/** The wheel as a drawing: one slice per name, the pointer at the top. */
import { messages } from "../../src/core/index.js";

const SVG = "http://www.w3.org/2000/svg";
const RADIUS = 190;
const LABEL_AT = 178;
const HUB = 26;
const COLORS = 6;
const LONGEST_LABEL = 16;

const point = (angle: number) => `${RADIUS * Math.sin(angle)} ${-RADIUS * Math.cos(angle)}`;

function add(parent: Element, name: string, attrs: Record<string, string>, cls = ""): Element {
  const node = parent.ownerDocument.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (cls !== "") node.setAttribute("class", cls);
  parent.appendChild(node);
  return node;
}

/** The colours go round; the last slice must not have the colour of the first one next to it. */
export const colorOf = (slice: number, slices: number): number => (slices % COLORS === 1 && slice === slices - 1 ? 2 : slice % COLORS);

/** Draws the wheel and returns the part that turns. */
export function drawWheel(parent: HTMLElement, names: readonly string[]): Element {
  const count = names.length;
  const svg = add(parent, "svg", { viewBox: "-200 -214 400 414", role: "img", "aria-label": messages.plugin.groups.wheel.label(count) }, "classbinder-wheel-drawing");
  const disc = add(svg, "g", {});
  const slice = (2 * Math.PI) / count;
  names.forEach((name, k) => {
    const cls = `classbinder-wheel-slice is-color-${colorOf(k, count)}`;
    if (count === 1) add(disc, "circle", { r: String(RADIUS) }, cls);
    else add(disc, "path", { d: `M0 0L${point(k * slice)}A${RADIUS} ${RADIUS} 0 0 1 ${point((k + 1) * slice)}Z` }, cls);
    const label = add(disc, "text", { transform: `rotate(${((k + 0.5) * 360) / count - 90}) translate(${LABEL_AT} 0)`, "text-anchor": "end", "dominant-baseline": "central" }, "classbinder-wheel-label");
    label.textContent = name.length > LONGEST_LABEL ? `${name.slice(0, LONGEST_LABEL - 1)}…` : name;
  });
  add(disc, "circle", { r: String(HUB) }, "classbinder-wheel-hub");
  add(svg, "path", { d: "M-14 -212H14L0 -180Z" }, "classbinder-wheel-pointer");
  return disc;
}
