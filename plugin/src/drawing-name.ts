/** Names a drawing for screen readers. Not with aria-label: Obsidian wants to show that as a tooltip, which fails on an SVG element. */
let drawings = 0;

export function nameDrawing(svg: SVGElement, name: string): void {
  const desc = svg.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "desc");
  desc.id = `classbinder-drawing-${++drawings}`;
  desc.textContent = name;
  svg.prepend(desc);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-labelledby", desc.id);
}
