import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("plugin/styles.css", "utf8");
const rule = (selector: string): string => {
  const start = css.indexOf(`\n${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
};

describe("the look on a phone", () => {
  it("keeps every tick box a square in pages and dialogs, although fields are 44 px high there", () => {
    const box = rule('body.is-mobile :is(.classbinder-view, .classbinder-modal) input[type="checkbox"]');
    expect(box).toContain("width: 24px");
    expect(box).toContain("height: 24px");
    expect(box).toContain("min-height: 24px");
    // Obsidian draws the tick in a square of this size: a smaller one would leave it in the corner.
    expect(box).toContain("--checkbox-size: 24px");
    expect(rule("body.is-mobile .classbinder-check")).toContain("min-height: 44px");
  });

  it("puts the buttons of a page below its description where both do not fit next to each other", () => {
    expect(rule(".classbinder-admin-head")).toContain("flex-wrap: wrap");
    expect(rule(".classbinder-admin-head > div:first-child")).toContain("flex: 1 1 14em");
  });

  it("leaves room for the floating bar of Obsidian at the end of a page", () => {
    const view = rule("body:is(.is-floating-nav, .auto-full-screen).is-phone .classbinder-view");
    expect(view).toContain("--view-bottom-spacing");
    expect(view).toContain("padding-bottom");
  });

  it("never lets the list of suggestions reach over the left edge", () => {
    expect(rule("body .suggestion-container.classbinder-suggest")).toContain("box-sizing: border-box");
    expect(rule("body .suggestion-container.classbinder-suggest")).toContain("calc(100vw - var(--classbinder-suggest-right)");
  });

  it("gives the date fields of a dialog the height of the other fields: Obsidian leaves them at 27 px", () => {
    expect(rule('body.is-mobile .classbinder-modal input[type="date"]')).toContain("min-height: 44px");
  });
});
