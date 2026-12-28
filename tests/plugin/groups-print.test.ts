import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});
const printed = vi.hoisted(() => ({ html: "" }));
vi.mock("../../plugin/src/pdf-export.js", async (original) => ({
  ...(await original<object>()),
  environment: () => ({ home: "/x", join: (...parts: string[]) => parts.join("/") }),
  printHtml: (html: string) => ((printed.html = html), Promise.resolve("printed")),
}));

import { messages } from "../../src/core/index.js";
import { movePerson, newGroupSet, type GroupSet } from "../../plugin/src/groups.js";
import { openGroupsPrint } from "../../plugin/src/groups-print.js";
import { currentIds } from "../../plugin/src/lists-people.js";
import { firstNamesOf } from "../../plugin/src/first-names.js";
import { fill, lastModal, openGradesView, settle } from "../support/grades-view.js";

const t = messages.plugin.groups;
const print = async () => {
  const label = messages.plugin.printDialog.print;
  const button = lastModal().contentEl.all().find((e) => e.tag === "button" && (e.textContent === label || e.all().some((c) => c.textContent === label)));
  button!.fire("click");
  await settle();
  return printed.html;
};

describe("the print dialog of the groups", () => {
  let o: Awaited<ReturnType<typeof openGradesView>>;
  let ids: string[];
  let set: GroupSet;

  beforeEach(async () => {
    o = await openGradesView();
    const className = o.view.notesClasses[0]!.name;
    ids = currentIds(o.view, className);
    ids.forEach((id, i) => {
      o.view.names.set(id, `Muster${i}, Vorname${i}`);
      o.view.people.set(id, { ...o.view.people.get(id)!, firstName: `Vorname${i}`, lastName: `Muster${i}` });
    });
    o.view.plugin.settings.showNames = true;
    (o.view.app as unknown as { vault: object }).vault = { adapter: {} };
    set = newGroupSet({ id: "gprint1", className, date: "2026-09-01", name: "Projekt", kind: "groups", size: 4, rest: "larger", jobs: [], topics: [], startsWith: "experts", returns: true }, ids.length);
    ids.forEach((id) => (set = movePerson(set, id, 0, new Set())));
  });

  it("starts with the signs per group and whole names", async () => {
    openGroupsPrint(o.view, set);
    const html = await print();
    expect(html).toContain('class="page tent"');
    expect(html).toContain("Muster0, Vorname0");
  });

  it("prints first names alone when the last names are switched off", async () => {
    openGroupsPrint(o.view, set);
    const box = lastModal().contentEl.all().find((e) => e.tag === "label" && e.all().some((c) => c.textContent === t.print.lastNamesOption));
    const input = (box ?? lastModal().contentEl).all().find((e) => e.tag === "input" && e.type === "checkbox")!;
    input.checked = false;
    input.fire("change");
    const html = await print();
    expect(html).toContain("Vorname0");
    expect(html).not.toContain("Muster0");
  });

  it("prints codes and no names when codes are chosen", async () => {
    openGroupsPrint(o.view, set);
    fill(messages.plugin.lists.print.display, "ids");
    const html = await print();
    expect(html).toContain(ids[0]);
    expect(html).not.toMatch(/Vorname|Muster/);
  });

  it("calls people by their codes while names are hidden", () => {
    expect(firstNamesOf(o.view, ids)(ids[0]!)).toBe("Vorname0");
    o.view.plugin.settings.showNames = false;
    expect(firstNamesOf(o.view, ids)(ids[0]!)).toBe(ids[0]);
  });

  it("offers no last names while names are hidden", () => {
    o.view.plugin.settings.showNames = false;
    openGroupsPrint(o.view, set);
    expect(lastModal().contentEl.all().some((e) => e.textContent === t.print.lastNamesOption)).toBe(false);
  });
});
