import { describe, expect, it } from "vitest";
import { addText, moveText, removeText, renameText, TEXT_MAX } from "../../plugin/src/text-list.js";
import { loadTextList, SNIPPETS_FILE, textListChange } from "../../plugin/src/text-list-store.js";
import { applyChanges } from "../../plugin/src/changes.js";
import { MemoryFiles } from "./memory-files.js";

const list = ["A", "B", "C", "D"];

describe("a list of short texts", () => {
  it("knows every text once, whatever its case and spaces", () => {
    expect(addText(list, "  a ")).toBeNull();
    expect(addText(list, "  ")).toBeNull();
    expect(addText(list, " Zu   spät ")).toEqual([...list, "Zu spät"]);
    expect(addText([], "x".repeat(TEXT_MAX + 5))![0]).toHaveLength(TEXT_MAX);
    expect(removeText(list, "B")).toEqual(["A", "C", "D"]);
  });
  it("renames in place, also only the case, but never to another text of the list", () => {
    expect(renameText(list, "B", "b")).toEqual({ list: ["A", "b", "C", "D"], name: "b" });
    expect(renameText(list, "B", "c")).toBeNull();
    expect(renameText(list, "B", " ")).toBeNull();
  });
  it("moves a text to the place of another one, in both directions, and never out of the list", () => {
    expect(moveText(list, 0, 2)).toEqual(["B", "C", "A", "D"]);
    expect(moveText(list, 3, 1)).toEqual(["A", "D", "B", "C"]);
    expect(moveText(list, 0, 4)).toEqual(list);
    expect(moveText(list, -1, 0)).toEqual(list);
  });
});

describe("the file of a list", () => {
  it("offers the start list until one is saved, also an empty one", async () => {
    const files = new MemoryFiles();
    expect(await loadTextList(files, "Store", SNIPPETS_FILE, ["Start"])).toEqual({ texts: ["Start"], isBroken: false });
    await applyChanges(files, [textListChange("Store", SNIPPETS_FILE, [])]);
    expect(await loadTextList(files, "Store", SNIPPETS_FILE, ["Start"])).toEqual({ texts: [], isBroken: false });
  });
  it("says when a file cannot be read and offers nothing", async () => {
    const files = new MemoryFiles();
    for (const content of ["{ no", JSON.stringify({ version: 2, texts: [] }), JSON.stringify({ version: 1, texts: [""] })]) {
      files.files.set(`Store/${SNIPPETS_FILE}`, content);
      expect(await loadTextList(files, "Store", SNIPPETS_FILE, ["Start"])).toEqual({ texts: [], isBroken: true });
    }
  });
});
