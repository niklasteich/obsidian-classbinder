import { describe, expect, it } from "vitest";
import { nameDrawing } from "../../plugin/src/drawing-name.js";

type Node = { attrs: Record<string, string>; children: { id: string; textContent: string }[] };

function fakeSvg() {
  const svg: Node = { attrs: {}, children: [] };
  const element = {
    ownerDocument: { createElementNS: () => ({ id: "", textContent: "" }) },
    prepend: (child: Node["children"][number]) => svg.children.unshift(child),
    setAttribute: (key: string, value: string) => void (svg.attrs[key] = value),
  };
  return { svg, element: element as unknown as SVGElement };
}

describe("plugin: name of a drawing", () => {
  it("names it by a text inside, not by aria-label, which Obsidian would try to show as a tooltip", () => {
    const { svg, element } = fakeSvg();
    nameDrawing(element, "Wheel with 3 names");
    expect(svg.children.map((c) => c.textContent)).toEqual(["Wheel with 3 names"]);
    expect(svg.attrs).toEqual({ role: "img", "aria-labelledby": svg.children[0]?.id });
  });

  it("keeps two drawings on one page apart", () => {
    const [a, b] = [fakeSvg(), fakeSvg()];
    nameDrawing(a.element, "A");
    nameDrawing(b.element, "B");
    expect(a.svg.attrs["aria-labelledby"]).not.toBe(b.svg.attrs["aria-labelledby"]);
  });
});
