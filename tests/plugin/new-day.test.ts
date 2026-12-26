import { describe, expect, it } from "vitest";
import { redrawForNewDay, type DayRedraw } from "../../plugin/src/new-day.js";

const fake = (): DayRedraw & { drawn: number } => ({
  shownDay: "2027-01-14",
  contentEl: { scrollTop: 340 },
  listFocus: null,
  drawn: 0,
  render() {
    this.drawn++;
    this.shownDay = "2027-01-15";
    this.contentEl.scrollTop = 0;
  },
});

describe("plugin: drawing again on a new day", () => {
  it("does nothing on the same day", () => {
    const view = fake();
    expect(redrawForNewDay(view, "2027-01-14", { typing: false, focusKey: null })).toBe(false);
    expect(view.drawn).toBe(0);
  });

  it("waits while a text field is being typed in, so a half-typed remark survives, and draws at the next try", () => {
    const view = fake();
    expect(redrawForNewDay(view, "2027-01-15", { typing: true, focusKey: null })).toBe(false);
    expect(view.drawn).toBe(0);
    expect(redrawForNewDay(view, "2027-01-15", { typing: false, focusKey: null })).toBe(true);
    expect(view.drawn).toBe(1);
  });

  it("keeps the scroll position and gives a focused tick box its focus back", () => {
    const view = fake();
    expect(redrawForNewDay(view, "2027-01-15", { typing: false, focusKey: "AB123|c1" })).toBe(true);
    expect(view.contentEl.scrollTop).toBe(340);
    expect(view.listFocus).toBe("AB123|c1");
  });
});
