import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { SNIPPETS_FILE } from "../../plugin/src/text-list-store.js";
import { renderAdminSection } from "../../plugin/src/view-start.js";
import { FakeEl } from "../support/fake-ui.js";
import { fill, openGradesView, pressButton, settle } from "../support/grades-view.js";

const t = messages.plugin.snippets;
const words = messages.plugin.textList;
const start = [...t.start] as string[];
let o: Awaited<ReturnType<typeof openGradesView>>;

const page = () => {
  const root = new FakeEl("div");
  o.view.mode = { kind: "admin" };
  o.view.adminState.page = "grades";
  renderAdminSection(o.view, root as never);
  return root;
};
const labelled = (label: string) => page().all().find((e) => e.attrs["aria-label"] === label)!;
const saved = () => (JSON.parse(o.disk.files.get(`Store/${SNIPPETS_FILE}`)!) as { texts: string[] }).texts;

beforeEach(async () => {
  o = await openGradesView();
});

describe("the snippets in the administration", () => {
  it("are created, renamed and deleted, each with undo", async () => {
    page().all().find((e) => e.tag === "button" && e.all().some((c) => c.textContent === t.words.add))!.fire("click");
    fill(t.words.label, "Guter Vortrag");
    pressButton(words.create);
    await settle();
    expect(saved()).toEqual([...start, "Guter Vortrag"]);
    labelled(t.words.rename(start[0]!)).fire("click");
    fill(t.words.label, "Hilft sehr");
    pressButton(words.save);
    await settle();
    labelled(t.words.remove(start[1]!)).fire("click");
    await settle();
    expect(saved()).toEqual(["Hilft sehr", ...start.slice(2), "Guter Vortrag"]);
    await o.view.undo();
    expect(saved()).toEqual(["Hilft sehr", ...start.slice(1), "Guter Vortrag"]);
  });

  it("are moved with the arrow keys, and the handle keeps the keyboard", async () => {
    const press = (key: string) => labelled(words.move(start[0]!)).fire("keydown", { key, preventDefault: () => undefined });
    press("ArrowUp");
    await settle();
    expect(o.disk.files.has(`Store/${SNIPPETS_FILE}`)).toBe(false);
    press("ArrowDown");
    await settle();
    expect(saved()).toEqual([start[1], start[0], ...start.slice(2)]);
    expect(o.view.adminState.focusKey).toBe(`${SNIPPETS_FILE}:1`);
    page();
    expect(o.view.adminState.focusKey).toBeUndefined();
  });

  it("cannot be changed while their file cannot be read", async () => {
    o.disk.files.set(`Store/${SNIPPETS_FILE}`, "{ no");
    await o.view.reload(false);
    expect(page().all().map((e) => e.textContent)).toContain(words.unreadable(SNIPPETS_FILE));
    expect(o.view.snippets.texts).toEqual([]);
  });
});
