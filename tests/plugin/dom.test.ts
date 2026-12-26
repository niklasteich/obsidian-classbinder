import { describe, expect, it, vi } from "vitest";
import { isNodeOf, markDestructive } from "../../plugin/src/dom.js";

/** Two windows, each with its own element classes, as a main window and a popout window have. */
function windows() {
  const make = () => {
    class Node {
      nodeType = 1;
      ownerDocument: { defaultView: unknown } = { defaultView: null };
    }
    class HTMLElement extends Node {}
    class HTMLInputElement extends HTMLElement {}
    class HTMLTextAreaElement extends HTMLElement {}
    const win = { Node, HTMLElement, HTMLInputElement, HTMLTextAreaElement };
    const create = <T extends Node>(Kind: new () => T): T => {
      const el = new Kind();
      el.ownerDocument.defaultView = win;
      return el;
    };
    return { win, create, ...win };
  };
  return { main: make(), popout: make() };
}

describe("plugin: telling elements apart across windows", () => {
  it("knows an element of its own window and of another window", () => {
    const { main, popout } = windows();
    for (const w of [main, popout]) {
      expect(isNodeOf(w.create(w.HTMLInputElement), "HTMLInputElement")).toBe(true);
      expect(isNodeOf(w.create(w.HTMLInputElement), "HTMLElement")).toBe(true);
      expect(isNodeOf(w.create(w.HTMLElement), "HTMLTextAreaElement")).toBe(false);
      expect(isNodeOf(w.create(w.Node), "Node")).toBe(true);
      expect(isNodeOf(w.create(w.Node), "HTMLElement")).toBe(false);
    }
  });

  it("is false for anything that is not a node", () => {
    for (const value of [null, undefined, "x", 3, {}, { nodeType: "1" }]) expect(isNodeOf(value, "Node")).toBe(false);
  });
});

describe("plugin: a destructive button", () => {
  it("is the solid red main button where the app has setDestructive (1.13 and later)", () => {
    const newer = { setDestructive: vi.fn(), setCta: vi.fn(), buttonEl: { addClass: vi.fn() } };
    newer.setDestructive.mockReturnValue(newer);
    markDestructive(newer as never);
    expect(newer.setDestructive).toHaveBeenCalled();
    expect(newer.setCta).toHaveBeenCalled();
    expect(newer.buttonEl.addClass).not.toHaveBeenCalled();
  });

  it("falls back to the class of the warning style on older versions (1.8.7)", () => {
    const older = { buttonEl: { addClass: vi.fn() } };
    markDestructive(older as never);
    expect(older.buttonEl.addClass).toHaveBeenCalledWith("mod-warning");
  });
});
