import { describe, expect, it, vi } from "vitest";
import { enableDragging } from "../../plugin/src/groups-drag.js";
import { FakeEl } from "../support/fake-ui.js";

/** One row with a handle and one group, on a page without a browser. */
function page() {
  const dropped: string[][] = [];
  const area = new FakeEl("div");
  const row = area.createDiv({ attr: { "data-person": "AB123" } });
  const grip = row.createSpan();
  const group = area.createDiv({ attr: { "data-group": "1" } });
  const frames: (() => void)[] = [];
  const body = new FakeEl("body");
  body.createDiv = (o) => Object.assign(new FakeEl("div", body), { remove: () => body.children.splice(0), options: o });
  Object.assign(group, { closest: () => group });
  Object.assign(grip, { closest: (s: string) => (s === "[data-person]" ? row : s.startsWith(".") ? grip : null) });
  Object.defineProperty(area, "win", { value: { requestAnimationFrame: (fn: () => void) => frames.push(fn) } });
  Object.assign(area, { isConnected: true, setPointerCapture: vi.fn(), doc: { body, elementsFromPoint: () => [{ closest: () => null }, group] } });
  const scroller = { scrollTop: 100, getBoundingClientRect: () => ({ top: 0, bottom: 800 }) };
  enableDragging(area as never, scroller as never, { labelOf: (id) => id, onDrop: (id, target) => dropped.push([id, target]) });
  const pointer = (name: string, x: number, y: number, target: unknown = grip) => area.fire(name, { pointerId: 1, pointerType: "touch", button: 0, clientX: x, clientY: y, target });
  return { area, grip, body, dropped, frames, scroller, pointer };
}

describe("dragging with a finger", () => {
  it("reaches a group behind the line at the bottom, and goes on when the handle hands the pointer over to the page", () => {
    const p = page();
    p.pointer("pointerdown", 20, 400);
    p.pointer("pointermove", 60, 400);
    p.pointer("lostpointercapture", 60, 400, p.grip);
    p.pointer("pointermove", 200, 400);
    p.pointer("pointerup", 200, 400);
    expect(p.dropped).toEqual([["AB123", "1"]]);
    expect(p.body.children).toEqual([]);
  });
  it("scrolls along near the edge, and stops when the page is drawn anew", () => {
    const p = page();
    p.pointer("pointerdown", 20, 400);
    p.pointer("pointermove", 20, 790);
    expect(p.scroller.scrollTop).toBeGreaterThan(100);
    Object.assign(p.area, { isConnected: false });
    p.frames.shift()!();
    expect(p.body.children).toEqual([]);
    expect(p.frames).toEqual([]);
    p.pointer("pointerup", 20, 790);
    expect(p.dropped).toEqual([]);
  });
});
