import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const view = readFileSync("plugin/src/view.ts", "utf8");

describe("plugin: what the grades view leaves behind when it is closed", () => {
  it("lets go of the callback of the notes service, but only its own", () => {
    expect(view).toContain("this.plugin.notes.onCleared = this.onNotesCleared;");
    expect(view).toMatch(/async onClose\(\): Promise<void> \{[^}]*if \(this\.plugin\.notes\.onCleared === this\.onNotesCleared\) this\.plugin\.notes\.onCleared = null;/);
  });

  it("registers its timer and its listeners through Obsidian, which removes them when the view closes", () => {
    expect(view).toContain("this.registerInterval(window.setInterval(newDay, 60_000))");
    expect(view).toContain('this.registerDomEvent(window, "focus", newDay)');
    expect(view).toContain('this.registerDomEvent(this.contentEl, "keydown"');
  });
});
