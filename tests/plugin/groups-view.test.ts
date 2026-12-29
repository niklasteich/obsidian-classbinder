import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { messages } from "../../src/core/index.js";
import { ABSENCES_KEY, saveAbsent } from "../../plugin/src/absences.js";
import type { GroupSet } from "../../plugin/src/groups.js";
import { renderGroupsSection, startGroups } from "../../plugin/src/groups-view.js";
import { loadShownSides } from "../../plugin/src/groups-shown.js";
import { today } from "../../plugin/src/view-helpers.js";
import { wheelLabel } from "../../plugin/src/wheel-drawing.js";
import { renderAdminSection } from "../../plugin/src/view-start.js";
import { changeRules } from "../../plugin/src/groups-save.js";
import { nameOfDay } from "../../plugin/src/groups-form.js";
import { currentIds } from "../../plugin/src/lists-people.js";
import { jigsawPlan } from "../../plugin/src/jigsaw-plan.js";
import { FakeEl, focused, optionsOf, rowsIn, settingsOf } from "../support/fake-ui.js";
import { fill, lastModal, openGradesView, pressButton, settle } from "../support/grades-view.js";

const t = messages.plugin.groups;
/** The words under the name of the row a control is in. */
const described = (el: FakeEl): string => {
  for (let e: FakeEl | null = el; e; e = e.parent) if (settingsOf.has(e)) return settingsOf.get(e)!.description;
  return "";
};
type Opened = Awaited<ReturnType<typeof openGradesView>>;
let o: Opened;
let ids: string[];

/** Draws the section as the page would. */
function page(): FakeEl {
  const root = new FakeEl("div");
  renderGroupsSection(o.view, root as never);
  return root;
}
const labelled = (root: FakeEl, label: string) => root.all().find((e) => e.attrs["aria-label"] === label);
const byText = (root: FakeEl, text: string) => root.all().find((e) => e.tag === "button" && (e.textContent === text || e.all().some((c) => c.textContent === text)));
const texts = (root: FakeEl) => root.all().map((e) => e.textContent);
const press = async (el: FakeEl | undefined) => {
  if (!el) throw new Error("no such button");
  if (!el.disabled) el.fire("click", { stopPropagation: () => undefined });
  await settle();
};
const files = () => [...o.disk.files.keys()].filter((p) => p.startsWith("Store/groups/") && !p.endsWith("rules.json"));
const saved = (): GroupSet => JSON.parse(o.disk.files.get(files()[0]!)!) as GroupSet;
const key = (root: FakeEl, k: string) => root.all().find((e) => e.attrs["data-key"] === k);
const labelOf = (id: string) => o.view.names.get(id) ?? id;

async function create(name = "Projekt"): Promise<void> {
  await press(byText(page(), t.add));
  fill(t.form.name, name);
  pressButton(t.form.create);
  await settle();
}

/** Types the jobs into the empty field of the open form, each finished with Enter. */
function typeOwnJobs(...jobs: string[]): void {
  const input = lastModal().contentEl.all().find((e) => e.attrs["aria-label"] === t.form.addOwnJob && e.tag === "input")!;
  for (const job of jobs) {
    input.value = job;
    input.fire("input");
    input.fire("keydown", { key: "Enter", preventDefault: () => undefined });
  }
}
const jobsIn = (set: GroupSet) => set.groups.map((g) => g.members.flatMap((id) => set.roles[id] ?? []).sort());

const turnAll = async () => {
  const wheel = lastModal();
  for (let i = 0; i < 40; i++) {
    const button = wheel.contentEl.all().find((e) => e.tag === "button" && (e.textContent === t.wheel.turn || e.all().some((c) => c.textContent === t.wheel.turn)));
    if (!button) break;
    button.fire("click");
    await settle();
  }
  return wheel;
};

beforeEach(async () => {
  o = await openGradesView();
  await startGroups(o.view);
  ids = currentIds(o.view, "AX23");
});

describe("the tab Gruppen", () => {
  it("creates empty groups for the class and opens them", async () => {
    expect(texts(page())).toContain(t.none);
    await create();
    expect(files()).toHaveLength(1);
    expect(saved()).toMatchObject({ name: "Projekt", className: "AX23", size: 4, jobs: [] });
    expect(saved().groups.flatMap((g) => g.members)).toEqual([]);
    expect(o.view.mode).toMatchObject({ kind: "groups", setId: saved().id });
    expect(texts(page())).toContain(t.page.allOpen);
  });

  it("asks for a name and writes nothing before", async () => {
    await press(byText(page(), t.add));
    fill(t.form.name, " ");
    pressButton(t.form.create);
    await settle();
    expect(files()).toEqual([]);
  });

  it("mixes everybody who is here, and undo brings the empty groups back", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    expect(saved().groups.flatMap((g) => g.members).sort()).toEqual([...ids].sort());
    expect(texts(page())).toContain(t.page.noneOpen);
    await o.view.undo();
    expect(saved().groups.flatMap((g) => g.members)).toEqual([]);
  });

  it("mixes only who is in a group, and offers that only then", async () => {
    await create();
    expect(byText(page(), t.page.mix)).toBeUndefined();
    await press(byText(page(), t.page.distribute));
    const out = saved().groups[0]!.members[0]!;
    await press(key(page(), `out:${out}`));
    const sizes = saved().groups.map((g) => g.members.length);
    await press(byText(page(), t.page.mix));
    expect(saved().groups.map((g) => g.members.length)).toEqual(sizes);
    expect(texts(page())).toContain(t.page.openPeople(1));
  });

  it("puts absent people into the groups with a button of their own, also before the others", async () => {
    await create();
    const who = ids[0]!;
    saveAbsent(o.view.app, today(), saved().id, new Set([who]));
    await press(key(page(), "action:fill-absent"));
    expect(saved().groups.flatMap((g) => g.members)).toEqual([who]);
    await press(key(page(), "action:fill"));
    expect(saved().groups.flatMap((g) => g.members).sort()).toEqual([...ids].sort());
  });

  it("keeps the absences of a set to itself: a new one and a copy start with nobody absent", async () => {
    await create();
    const first = saved().id;
    saveAbsent(o.view.app, today(), first, new Set([ids[0]!]));
    const ticked = () => lastModal().contentEl.all().filter((e) => e.type === "checkbox" && e.checked && e.parent?.all().some((x) => ids.map(labelOf).includes(x.textContent))).length;
    o.view.mode = { kind: "groups" };
    await press(labelled(page(), t.rowCopy("Projekt")));
    expect(ticked()).toBe(0);
    pressButton(t.form.create);
    await settle();
    expect(texts(page())).toContain(t.page.openPeople(ids.length));
    o.view.mode = { kind: "groups", setId: first };
    expect(texts(page())).toContain(t.page.absentPeople(1));
  });

  it("does not write when nothing has changed", async () => {
    await create();
    const before = o.disk.files.get(files()[0]!);
    const steps = o.view.undoSteps.length;
    await press(byText(page(), t.page.edit));
    pressButton(t.form.save);
    await settle();
    expect(o.disk.files.get(files()[0]!)).toBe(before);
    expect(o.view.undoSteps).toHaveLength(steps);
  });

  it("changes nobody's group and role when only the absences are changed in the settings, and takes back who returns", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    await press(byText(page(), t.page.handOutJobs));
    typeOwnJobs("Technik");
    pressButton(t.form.handOut);
    await settle();
    const before = saved();
    const who = before.groups[0]!.members.find((id) => !before.roles[id])!;
    const tick = async (isAbsent: boolean) => {
      await press(byText(page(), t.page.edit));
      const row = lastModal().contentEl.all().filter((e) => e.tag === "label").find((e) => e.all().some((c) => c.textContent === labelOf(who)))!;
      const box = row.all().find((e) => e.tag === "input")!;
      box.checked = isAbsent;
      box.fire("change");
      pressButton(t.form.save);
      await settle();
    };
    await tick(true);
    expect(o.device.get(ABSENCES_KEY)).toMatchObject({ sets: { [saved().id]: [who] } });
    expect(saved()).toEqual(before);
    await press(key(page(), `out:${who}`));
    expect(texts(page())).toContain(t.page.absentPeople(1));
    await tick(false);
    expect(texts(page())).toContain(t.page.openPeople(1));
    await press(byText(page(), t.page.distribute));
    expect(saved().groups.flatMap((g) => g.members)).toContain(who);
  });

  it("resets only after a question", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    await press(byText(page(), t.page.reset));
    expect(saved().groups.flatMap((g) => g.members)).toHaveLength(ids.length);
    pressButton(t.page.reset);
    await settle();
    expect(saved().groups.flatMap((g) => g.members)).toEqual([]);
  });

  it("takes a person out, and the keyboard goes to the lock of the group", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    const [a] = saved().groups[0]!.members as [string];
    await press(labelled(page(), t.page.takeOutLabel(labelOf(a))));
    expect(saved().groups.flatMap((g) => g.members)).not.toContain(a);
    page();
    expect(focused.el?.attrs["data-key"]).toBe("lock:0");
  });

  it("moves people by dragging only: a name is no button", async () => {
    await create();
    const names = () => page().all().filter((e) => e.attrs["data-person"] !== undefined);
    expect(names()).toHaveLength(ids.length);
    expect(names().every((e) => e.tag === "div" && !e.listeners.has("click"))).toBe(true);
    await press(byText(page(), t.page.distribute));
    expect(names().flatMap((e) => e.all()).filter((e) => e.tag === "button" && e.textContent !== "")).toEqual([]);
    expect(names().every((e) => e.all().some((c) => c.attrs["data-ignore-swipe"] === "true"))).toBe(true);
  });

  it("keeps what was changed quickly one after the other", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    const root = page();
    const [a, b] = saved().groups[0]!.members as [string, string];
    labelled(root, t.page.takeOutLabel(labelOf(a)))!.fire("click");
    labelled(root, t.page.takeOutLabel(labelOf(b)))!.fire("click");
    await settle();
    const left = saved().groups.flatMap((g) => g.members);
    expect(left).not.toContain(a);
    expect(left).not.toContain(b);
  });

  it("shows a locked group without any control but the lock", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    await press(labelled(page(), t.page.lockLabel(t.groupName(1))));
    expect(saved().groups[0]!.isLocked).toBe(true);
    const card = page().all().find((e) => e.classes.has("is-locked"))!;
    expect(card.all().filter((e) => ["button", "input", "select"].includes(e.tag)).map((e) => e.attrs["aria-label"])).toEqual([t.page.unlockLabel(t.groupName(1))]);
    expect(card.all().map((e) => e.textContent)).toContain(t.page.locked);
    expect(card.attrs["data-group"]).toBeUndefined();
  });

  it("leaves absent people out of the mixing and out of the store", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    const [who] = saved().groups[0]!.members as [string];
    await press(labelled(page(), t.page.absentLabel(labelOf(who))));
    expect(saved().groups[0]!.members).toContain(who);
    expect(o.device.get(ABSENCES_KEY)).toMatchObject({ sets: { [saved().id]: [who] } });
    for (const content of o.disk.files.values()) expect(content).not.toMatch(/absent/i);
    for (let n = 0; n < 3; n++) {
      await press(byText(page(), t.page.mix));
      expect(saved().groups[0]!.members).toContain(who);
    }
  });

  it("says so and keeps the file when another device has changed it", async () => {
    await create();
    const path = files()[0]!;
    o.elsewhere(path, (c) => c.replace("Projekt", "Woanders"));
    await press(byText(page(), t.page.distribute));
    expect(saved().name).toBe("Woanders");
    expect(saved().groups.flatMap((g) => g.members)).toEqual([]);
  });

  it("copies without people, archives and deletes with undo", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    o.view.mode = { kind: "groups" };
    await press(labelled(page(), t.rowCopy("Projekt")));
    pressButton(t.form.create);
    await settle();
    expect(files()).toHaveLength(2);
    const copy = o.view.groups.sets.find((s) => s.name === t.copyName("Projekt"))!;
    expect(copy.groups.flatMap((g) => g.members)).toEqual([]);
    o.view.mode = { kind: "groups" };
    await press(labelled(page(), messages.plugin.archive.rowArchive(copy.name)));
    expect(texts(page())).toContain(t.archiveCard);
    expect(o.view.status?.canUndo).toBe(true);
    await press(labelled(page(), messages.plugin.archive.rowUnarchive(copy.name)));
    expect(texts(page())).not.toContain(t.archiveCard);
    await press(labelled(page(), t.rowDelete(copy.name)));
    pressButton(t.page.deleteConfirm);
    await settle();
    expect(files()).toHaveLength(1);
    await o.view.undo();
    expect(files()).toHaveLength(2);
  });

  it("works for a class whose term is closed", async () => {
    o.view.plugin.settings.closedTerms = ["2026/27-1"];
    await create();
    expect(files()).toHaveLength(1);
  });
});

describe("the jobs of the groups", () => {
  it("are asked for when there are none, then handed out in every group", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    await press(byText(page(), t.page.handOutJobs));
    pressButton(t.form.handOut);
    await settle();
    expect(lastModal().isOpen).toBe(true);
    expect(texts(lastModal().contentEl)).toContain(t.form.jobsEmpty);
    typeOwnJobs("Foto", "Technik");
    pressButton(t.form.handOut);
    await settle();
    expect(saved().jobs).toEqual(["Foto", "Technik"]);
    for (const jobs of jobsIn(saved())) expect(jobs).toEqual(["Foto", "Technik"]);
  });

  it("change with every press of the button, also one chosen by hand", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    await press(byText(page(), t.page.handOutJobs));
    typeOwnJobs("Technik");
    pressButton(t.form.handOut);
    await settle();
    const who = saved().groups[0]!.members.find((id) => saved().roles[id] === undefined)!;
    const select = key(page(), `job:${who}`)!;
    select.value = "Technik";
    select.fire("change");
    await settle();
    expect(jobsIn(saved())[0]).toEqual(["Technik", "Technik"]);
    for (let n = 0; n < 3; n++) {
      const before = saved().roles;
      await press(byText(page(), t.page.handOutJobs));
      expect(saved().roles).not.toEqual(before);
      for (const jobs of jobsIn(saved())) expect(jobs).toEqual(["Technik"]);
    }
  });

  it("keep their people when an own job gets another name in the form", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    await press(byText(page(), t.page.handOutJobs));
    typeOwnJobs("Foto", "Technik");
    pressButton(t.form.handOut);
    await settle();
    const before = saved().roles;
    await press(byText(page(), t.page.edit));
    const row = lastModal().contentEl.all().find((e) => e.tag === "input" && e.value === "Foto")!;
    row.value = "Bilder";
    row.fire("input");
    pressButton(t.form.save);
    await settle();
    expect(saved().jobs).toEqual(["Bilder", "Technik"]);
    expect(saved().roles).toEqual(Object.fromEntries(Object.entries(before).map(([id, jobs]) => [id, jobs.map((j) => (j === "Foto" ? "Bilder" : j))])));
  });

  it("are renamed in the administration for the groups there are, too, and undone in one step", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    await press(byText(page(), t.page.handOutJobs));
    const box = lastModal().contentEl.all().filter((e) => e.type === "checkbox")[1]!;
    box.checked = true;
    box.fire("change");
    pressButton(t.form.handOut);
    await settle();
    const [first, second] = t.defaultJobs as [string, string];
    expect(saved().jobs).toEqual([second]);
    const admin = () => {
      const root = new FakeEl("div");
      o.view.adminState.page = "groups";
      renderAdminSection(o.view, root as never);
      return root;
    };
    await press(labelled(admin(), t.admin.jobs.rename(second)));
    fill(t.admin.jobs.label, first.toUpperCase());
    pressButton(t.form.save);
    await settle();
    expect(texts(lastModal().contentEl)).toContain(t.admin.jobs.invalid);
    fill(t.admin.jobs.label, "Uhr");
    pressButton(t.form.save);
    await settle();
    expect(o.view.groups.rules.jobs.slice(0, 2)).toEqual([first, "Uhr"]);
    expect(saved().jobs).toEqual(["Uhr"]);
    for (const jobs of jobsIn(saved())) expect(jobs).toEqual(["Uhr"]);
    await o.view.undo();
    expect(saved().jobs).toEqual([second]);
  });
});

describe("the constellation rules of a class", () => {
  it("are entered on their own page and named after the kinds", async () => {
    o.view.mode = { kind: "groups", rulesOf: "AX23" };
    expect(rowsIn(page()).map((r) => r.label)).toEqual([t.rules.names.apart, t.rules.names.together, t.rules.names.spread]);
    const row = page().all().flatMap((e) => settingsOf.get(e) ?? [])[0]!;
    await press(row.controlEl.all().find((e) => e.tag === "button"));
    pressButton(t.rules.enter);
    await settle();
    expect(o.disk.files.has("Store/groups/rules.json")).toBe(false);
    for (const box of lastModal().contentEl.all().filter((e) => e.type === "checkbox").slice(0, 2)) {
      box.checked = true;
      box.fire("change");
    }
    pressButton(t.rules.enter);
    await settle();
    expect(o.view.groups.rules.classes.AX23!.apart).toHaveLength(1);
    expect(o.disk.files.has("Store/groups/rules.json")).toBe(true);
  });

  it("refuses an entry that is there already or contradicts another one, and marks those that are saved", async () => {
    const [a, b, c] = ids as [string, string, string];
    o.view.groups.rules = { ...o.view.groups.rules, classes: { AX23: { apart: [[a, b]], together: [[b, c]], spread: [] } } };
    o.view.mode = { kind: "groups", rulesOf: "AX23" };
    const enter = async (row: number, people: string[]) => {
      const setting = page().all().flatMap((e) => settingsOf.get(e) ?? [])[row]!;
      await press(setting.controlEl.all().filter((e) => e.tag === "button").pop());
      for (const el of lastModal().contentEl.all().filter((e) => e.tag === "label" && people.some((id) => e.all().some((x) => x.textContent === labelOf(id))))) {
        const box = el.all().find((e) => e.type === "checkbox")!;
        box.checked = true;
        box.fire("change");
      }
      pressButton(t.rules.enter);
      await settle();
      const said = texts(lastModal().contentEl);
      const { isOpen } = lastModal();
      lastModal().close();
      return isOpen ? said : [];
    };
    expect(await enter(0, [b, a])).toContain(t.rules.double(t.rules.names.apart));
    expect(await enter(0, [b, c])).toContain(t.rules.against([b, c].map(labelOf).join(", "), t.rules.names.together));
    expect(o.disk.files.has("Store/groups/rules.json")).toBe(false);
    const wrong = () => page().all().filter((e) => e.classes.has("is-wrong"));
    expect(wrong()).toEqual([]);
    o.view.groups.rules = { ...o.view.groups.rules, classes: { AX23: { apart: [[a, b], [b, a]], together: [], spread: [] } } };
    expect(wrong()).toHaveLength(2);
    await press(wrong()[0]!.all().find((e) => e.tag === "button"));
    expect(o.view.groups.rules.classes.AX23!.apart).toHaveLength(1);
    expect(wrong()).toEqual([]);
  });

  it("cannot be changed while their file is damaged, and the file stays", async () => {
    o.disk.files.set("Store/groups/rules.json", "{ no");
    await startGroups(o.view);
    o.view.mode = { kind: "groups", rulesOf: "AX23" };
    expect(texts(page())).toContain(t.rulesLocked);
    expect(await changeRules(o.view, (rules) => ({ ...rules, jobs: [] }))).toBe("failed");
    expect(o.disk.files.get("Store/groups/rules.json")).toBe("{ no");
  });
});

describe("the page while the class may see it", () => {
  it("has the switch of the rules, and never shows them to the class", async () => {
    await create();
    expect(texts(page())).toEqual(expect.arrayContaining([t.page.useRules, t.page.rulesLink]));
    await press(byText(page(), t.page.distribute));
    o.view.contentEl.scrollTop = 500;
    await press(labelled(page(), t.page.show));
    expect(texts(lastModal().contentEl)).not.toEqual(expect.arrayContaining([t.page.useRules]));
    lastModal().close();
    expect(o.view.contentEl.scrollTop).toBe(0);
  });

  it("shows the finished groups without the wheel, and only finished ones", async () => {
    await create();
    expect(labelled(page(), t.page.show)).toBeUndefined();
    await press(byText(page(), t.page.distribute));
    await press(labelled(page(), t.page.show));
    expect(texts(lastModal().contentEl)).toContain(t.wheel.done);
    lastModal().close();
    await press(key(page(), `out:${ids[0]}`));
    expect(labelled(page(), t.page.show)).toBeUndefined();
  });

  it("says above the groups whether the rules are kept, without a name", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    o.view.groups.rules = { ...o.view.groups.rules, classes: { AX23: { apart: [[ids[0]!, ids[1]!]], together: [[ids[0]!, ids[1]!]], spread: [] } } };
    const all = page().all();
    const line = all.find((e) => e.classes.has("classbinder-groups-rules"))!;
    expect(all.indexOf(line)).toBeLessThan(all.findIndex((e) => e.classes.has("classbinder-groups-line")));
    const said = texts(line).join(" ");
    expect(said).toMatch(new RegExp(`${t.rules.names.apart}|${t.rules.names.together}`));
    for (const id of ids) expect(said).not.toContain(labelOf(id));
  });

  it("says it behind the switch and the link, and keeps the place free while the rules are off", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    const line = () => page().all().find((e) => e.classes.has("classbinder-groups-rules"))!;
    const verdict = () => line().children.at(-1)!;
    expect(line().children).toHaveLength(3);
    expect(line().children[0]!.classes.has("classbinder-check")).toBe(true);
    expect(line().children[1]!.textContent).toBe(t.page.rulesLink);
    expect(texts(verdict())).toContain(t.page.rulesKept);
    expect(verdict().classes.has("is-off")).toBe(false);
    const box = key(line(), "use-rules")!;
    box.checked = false;
    box.fire("change");
    await settle();
    expect(line().children).toHaveLength(3);
    expect(texts(verdict())).toContain(t.page.rulesKept);
    expect(verdict().classes.has("is-off")).toBe(true);
  });

  it("keeps the keyboard on the button that was used, or on its neighbour when it is gone", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    page();
    expect(o.view.groupsFocus).toBeNull();
    // Nobody is open any more, so the button is gone.
    expect(focused.el?.attrs["data-key"]).toBe("action:mix");
    await press(byText(page(), t.page.handOutJobs));
    typeOwnJobs("Technik");
    pressButton(t.form.handOut);
    await settle();
    page();
    expect(focused.el?.attrs["data-key"]).toBe("action:jobs");
    await press(byText(page(), t.page.reset));
    pressButton(t.page.reset);
    await settle();
    page();
    expect(focused.el?.attrs["data-key"]).toBe("action:fill");
  });

  it("has the settings and the wheel at the name, and what changes the groups right above them", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    const keys = page().all().map((e) => e.attrs["data-key"]).filter((k) => k?.startsWith("action:"));
    expect(keys).toEqual(["edit", "wheel", "show", "print", "delete", "mix", "jobs", "reset"].map((k) => `action:${k}`));
  });

  it("names new groups after the day, the second ones with a number", () => {
    expect(nameOfDay("28.12.", [])).toBe("Gruppen 28.12.");
    expect(nameOfDay("28.12.", ["Gruppen 28.12."])).toBe("Gruppen 28.12. (2)");
    expect(nameOfDay("28.12.", ["Gruppen 28.12.", "Gruppen 28.12. (2)"])).toBe("Gruppen 28.12. (3)");
  });
});

describe("the wheel", () => {
  it("follows the light or dark theme of Obsidian", async () => {
    await create();
    await press(byText(page(), t.page.wheel));
    expect(lastModal().modalEl.classes.has("theme-dark")).toBe(false);
    lastModal().close();
  });

  it("draws the open people into groups, saves them and is undone in one step", async () => {
    await create();
    const steps = o.view.undoSteps.length;
    await press(byText(page(), t.page.wheel));
    const wheel = await turnAll();
    expect(texts(wheel.contentEl)).toContain(t.wheel.done);
    expect(saved().groups.flatMap((g) => g.members).sort()).toEqual([...ids].sort());
    wheel.close();
    expect(o.view.undoSteps).toHaveLength(steps + 1);
    await o.view.undo();
    expect(saved().groups.flatMap((g) => g.members)).toEqual([]);
  });

  it("shows groups that are complete without changing them", async () => {
    await create();
    await press(byText(page(), t.page.distribute));
    const before = o.disk.files.get(files()[0]!);
    await press(byText(page(), t.page.wheel));
    await turnAll();
    lastModal().close();
    expect(o.disk.files.get(files()[0]!)).toBe(before);
  });

  it("closes when a name cannot be saved, and keeps who was drawn before", async () => {
    await create();
    await press(byText(page(), t.page.wheel));
    const wheel = lastModal();
    o.disk.failWrite.set(files()[0]!, "disk full");
    await turnAll();
    expect(wheel.isOpen).toBe(false);
    expect(saved().groups.flatMap((g) => g.members)).toEqual([]);
  });

  it("never says that anything is random or follows rules", async () => {
    await create();
    await press(byText(page(), t.page.wheel));
    const wheel = await turnAll();
    expect(texts(wheel.contentEl).join(" ")).not.toMatch(/zuf|regel|random|rule/i);
  });
});

describe("a jigsaw", () => {
  const createJigsaw = async () => {
    await press(byText(page(), t.add));
    fill(t.form.kind, "jigsaw");
    fill(t.form.topicCount, "2");
    fill(t.form.topics, "Klassen\nVererbung");
    pressButton(t.form.create);
    await settle();
  };
  const headings = (root: FakeEl) => root.all().filter((e) => e.tag === "h4").map((e) => e.textContent);

  it("shows both kinds of groups in the order that is set, and only the order changes with it", async () => {
    await createJigsaw();
    expect(saved()).toMatchObject({ kind: "jigsaw", startsWith: "experts", returns: true });
    await press(byText(page(), t.page.distribute));
    await press(byText(page(), t.page.bothSides));
    expect(headings(page()).slice(-2)).toEqual([t.first(t.sides.experts), t.then(t.sides.homes)]);
    expect(texts(page())).toContain(t.page.goesBack.experts);
    const { groups, topicOf } = saved();
    await press(byText(page(), t.page.edit));
    fill(t.form.startsWith, "homes");
    pressButton(t.form.save);
    await settle();
    expect(headings(page()).slice(-2)).toEqual([t.first(t.sides.homes), t.then(t.sides.experts)]);
    expect(saved()).toMatchObject({ groups, topicOf });
  });

  it("shows either kind to the class, without a note about what is missing", async () => {
    await createJigsaw();
    expect(labelled(page(), t.page.show)).toBeUndefined();
    await press(byText(page(), t.page.distribute));
    await press(labelled(page(), t.page.show));
    const modal = lastModal();
    expect(texts(modal.contentEl)).toContain(t.wheel.sidesDone.experts);
    expect(texts(modal.contentEl)).toContain(t.expertTitle("Klassen"));
    await press(byText(modal.contentEl, t.sides.homes));
    expect(texts(modal.contentEl)).toContain(t.wheel.sidesDone.homes);
    expect(texts(modal.contentEl)).toContain(t.homeName(1));
  });

  it("fills the expert groups with the wheel, then shows the home groups as well", async () => {
    await createJigsaw();
    const steps = o.view.undoSteps.length;
    await press(byText(page(), t.page.wheel));
    const wheel = await turnAll();
    expect(texts(wheel.contentEl)).toContain(t.wheel.sidesDone.experts);
    expect(Object.keys(saved().topicOf).sort()).toEqual([...ids].sort());
    await press(byText(wheel.contentEl, t.sides.homes));
    const shown = texts(wheel.contentEl);
    for (const g of saved().groups) for (const id of g.members) expect(shown.some((x) => x !== "" && labelOf(id).includes(x))).toBe(true);
    wheel.close();
    expect(o.view.undoSteps).toHaveLength(steps + 1);
  });

  it("names a topic that is missing because its expert is absent", async () => {
    await createJigsaw();
    // One more absent person leaves the number of home groups as it is.
    saveAbsent(o.view.app, today(), saved().id, new Set(ids.length % 2 === 0 ? [ids[0]!] : [ids[0]!, ids[1]!]));
    await press(byText(page(), t.page.distribute));
    const { groups, topicOf } = saved();
    const alone = groups[0]!.members.find((id) => id !== ids[0] && groups[0]!.members.filter((m) => topicOf[m] === topicOf[id]).length === 1)!;
    expect(texts(page()).some((x) => x.startsWith(t.page.missingTopics("").slice(0, 20)))).toBe(false);
    await press(byText(page(), t.sides.homes));
    await press(key(page(), `absent:${alone}`));
    expect(texts(page())).toContain(t.page.missingTopics(t.page.missingIn(t.homeName(1), topicOf[alone] === 0 ? "Klassen" : "Vererbung")));
  });

  it("says when the home groups do not go with the people of today, and adjusts them only on request", async () => {
    await createJigsaw();
    await press(byText(page(), t.page.distribute));
    const line = (here: number, wanted: number, existing: number) => t.page.homesToday({ here, topics: 2, wanted, existing });
    const count = saved().groups.length;
    expect(byText(page(), t.page.adjust)).toBeUndefined();
    const away = ids.slice(0, 2);
    saveAbsent(o.view.app, today(), saved().id, new Set(away));
    const here = ids.length - 2;
    expect(texts(page())).toContain(line(here, count - 1, count));
    expect(saved().groups).toHaveLength(count);
    await press(labelled(page(), t.page.show));
    expect(texts(lastModal().contentEl)).not.toContain(line(here, count - 1, count));
    lastModal().close();
    await press(byText(page(), t.page.adjust));
    expect(saved().groups).toHaveLength(count - 1);
    expect(byText(page(), t.page.adjust)).toBeUndefined();
    await o.view.undo();
    expect(saved().groups).toHaveLength(count);
  });

  it("keeps the groups when topics get other names, and says before saving that another number empties them", async () => {
    await createJigsaw();
    await press(byText(page(), t.page.distribute));
    const groups = saved().groups;
    const type = async (topics: string) => {
      await press(byText(page(), t.page.edit));
      fill(t.form.topics, topics);
      return described(lastModal().contentEl.all().filter((e) => e.tag === "select")[2]!);
    };
    const save = async () => {
      pressButton(messages.plugin.groups.form.save);
      await settle();
    };
    expect(await type("Tests\nVererbung")).not.toContain(t.form.topicCountChanged);
    await save();
    expect(saved()).toMatchObject({ topics: ["Tests", "Vererbung"], groups });
    expect(await type("Tests\nVererbung\nKlassen")).toContain(t.form.topicCountChanged);
    expect(saved().groups).toEqual(groups);
    await save();
    expect(saved().size).toBe(3);
    expect(saved().groups.flatMap((g) => g.members)).toEqual([]);
  });

  it("offers the numbers of topics that go with the people who are here", async () => {
    await press(byText(page(), t.add));
    fill(t.form.kind, "jigsaw");
    const select = () => lastModal().contentEl.all().find((e) => e.tag === "select" && optionsOf(e).some(([, label]) => label === t.form.handy(4) || label === t.form.noTopicCount))!;
    const row = select();
    const numbers = () => optionsOf(row).map(([value]) => value);
    expect(numbers().pop()).toBe(String(Math.floor(ids.length / 2)));
    const boxes = () => lastModal().contentEl.all().filter((e) => e.type === "checkbox");
    const tick = (box: FakeEl) => {
      box.checked = true;
      box.fire("change");
    };
    const field = lastModal().contentEl.all().find((e) => e.tag === "textarea")!;
    const type = (topics: string) => {
      field.value = topics;
      field.fire("input");
    };
    const suggested = row.value;
    // The topics typed set the number, line by line; without any it can be chosen again.
    type("X\nY\nX");
    expect([row.value, row.disabled]).toEqual(["3", true]);
    expect(described(row)).toContain(t.form.topicCountFollows);
    expect(described(row)).toContain(t.form.planned.experts(jigsawPlan(ids.length, 3).experts));
    type("X");
    expect(described(row)).toContain(t.form.topicsTooFew(2));
    type("");
    expect([row.value, row.disabled]).toEqual([suggested, false]);
    expect(described(row)).not.toContain(t.form.topicCountFollows);
    // What was chosen stays until it is no longer possible; then the most topics there are take its place.
    row.value = "6";
    row.fire("change");
    tick(boxes()[0]!);
    expect(row.value).toBe("6");
    type("X\nY");
    expect(row.value).toBe("2");
    type("");
    expect(row.value).toBe("6");
    boxes().slice(0, ids.length - 9).forEach(tick);
    expect(row.value).toBe("4");
    boxes().slice(0, ids.length - 3).forEach(tick);
    expect(numbers()).toEqual([""]);
    pressButton(t.form.create);
    await settle();
    expect(texts(lastModal().contentEl)).toContain(t.form.jigsawTooFew(4, 3));
    expect(files()).toEqual([]);
  });

  it("shows the groups the lesson starts with, and remembers another choice", async () => {
    await createJigsaw();
    await press(byText(page(), t.page.distribute));
    expect(headings(page())).toContain(t.first(t.sides.experts));
    expect(headings(page())).not.toContain(t.then(t.sides.homes));
    await press(byText(page(), t.sides.homes));
    expect(headings(page())).not.toContain(t.first(t.sides.experts));
    expect(loadShownSides(o.view.app, saved().id)).toBe("homes");
  });

  it("advises fewer topics when there are more than people here", async () => {
    await createJigsaw();
    await press(byText(page(), t.page.distribute));
    saveAbsent(o.view.app, today(), saved().id, new Set(ids.slice(1)));
    expect(texts(page())).toContain(t.page.tooManyTopics(2, 1));
  });
});

describe("a name on the wheel", () => {
  it("gets smaller letters before it is cut", () => {
    expect(wheelLabel("Ben")).toEqual({ text: "Ben", size: 15 });
    const long = wheelLabel("Maximilian-Alexander");
    expect(long.text).toBe("Maximilian-Alexander");
    expect(long.size).toBeLessThan(15);
    expect(wheelLabel("A".repeat(60)).text.endsWith("…")).toBe(true);
  });
});
