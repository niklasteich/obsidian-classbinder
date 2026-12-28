import { describe, expect, it } from "vitest";
import { REMARK_MAX } from "../../src/core/index.js";
import { hasSnippet, toggleSnippet } from "../../plugin/src/remark-snippets.js";

describe("snippets in a remark", () => {
  it.each([
    ["", "Zu spät"],
    ["Gute Tafelskizze", "Gute Tafelskizze, Zu spät"],
    ["Gute Tafelskizze, ", "Gute Tafelskizze, Zu spät"],
    ["Kam zu spät", "Kam zu spät, Zu spät"],
    ["Zu spät gekommen", "Zu spät gekommen, Zu spät"],
  ])("are added to %j with a comma", (before, after) => expect(toggleSnippet(before, "Zu spät")).toBe(after));

  it.each([
    ["Zu spät", ""],
    ["Zu spät, Abgelenkt", "Abgelenkt"],
    ["Abgelenkt, Zu spät", "Abgelenkt"],
    ["Abgelenkt, Zu spät, Starke Frage", "Abgelenkt, Starke Frage"],
  ])("are taken out of %j while unchanged", (before, after) => expect(toggleSnippet(before, "Zu spät")).toBe(after));

  it("are left alone once they were changed", () => {
    expect(hasSnippet("Zu spät (10 min)", "Zu spät")).toBe(false);
    expect(hasSnippet("zu spät", "Zu spät")).toBe(false);
  });
  it("may hold commas and signs of their own", () => {
    const snippet = "Stark (sehr), weiter so?";
    const added = toggleSnippet("Gut", snippet)!;
    expect(added).toBe(`Gut, ${snippet}`);
    expect(toggleSnippet(added, snippet)).toBe("Gut");
  });
  it("never make a remark longer than it may be", () => {
    const full = "x".repeat(REMARK_MAX - 9);
    expect(toggleSnippet(full, "Zu spät")).toHaveLength(REMARK_MAX);
    expect(toggleSnippet(`${full}x`, "Zu spät")).toBeNull();
  });
});
