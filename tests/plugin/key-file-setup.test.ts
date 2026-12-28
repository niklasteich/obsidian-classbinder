import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async () => {
  const { fakeObsidianModule } = await import("../support/fake-ui.js");
  return fakeObsidianModule(await import("../support/fake-obsidian.js"));
});

import { Notice } from "obsidian";
import { messages } from "../../src/core/index.js";
import { dailySnapshot } from "../../plugin/src/backup.js";
import { enteredKeyFile, standardKeyFile } from "../../plugin/src/key-file-setup.js";
import { parseKeyFilePeople } from "../../plugin/src/key-file.js";
import { routedFiles } from "../../plugin/src/file-access.js";
import { trackedFiles } from "../../plugin/src/tracked-files.js";
import { createStore, renderAdminSection } from "../../plugin/src/view-start.js";
import { MemoryFiles } from "./memory-files.js";
import { FakeEl, FakeModal } from "../support/fake-ui.js";
import { fill, lastModal, openGradesView, pressButton, settle } from "../support/grades-view.js";

const text = messages.plugin;
const admin = text.admin;
const shown = (Notice as unknown as { shown: string[] }).shown;
const STANDARD = "Classbinder/Schluessel/Namen.csv";
const HEADER = "studentId;lastName;firstName;email\n";
const OUTSIDE = "~/Schule/Namen.csv";
type Opened = Awaited<ReturnType<typeof openGradesView>>;

beforeEach(() => void (shown.length = 0));

/** An empty vault, as on the first start. On a phone there is no disk outside the vault. */
async function emptyVault(keyFile = "", before: Record<string, string> = {}): Promise<Opened> {
  const t = await openGradesView({ keyFile });
  t.disk.files.clear();
  for (const [path, content] of Object.entries(before)) t.disk.files.set(path, content);
  t.view.plugin.settings.storeFolder = "Classbinder/Daten";
  (t.view.plugin as { files: unknown }).files = trackedFiles(routedFiles(t.disk, null));
  await t.view.reload(false);
  return t;
}

/** The page of a class, and a press on one of its buttons. */
async function press(t: Opened, label: string): Promise<void> {
  t.view.mode = { kind: "admin" };
  await t.view.reload(false);
  t.view.adminState.page = "class";
  t.view.adminState.className = "AX23";
  const root = new FakeEl("div");
  renderAdminSection(t.view, root as never);
  root.all().find((e) => e.tag === "button" && e.all().some((c) => c.textContent === label))!.fire("click");
  await settle();
}

const addPerson = async (name: string): Promise<void> => {
  fill(admin.namesLabel, name);
  pressButton(admin.addStudents);
  await settle();
};

describe("plugin: the place entered for the key file", () => {
  const entered = (value: string, files: Record<string, string> = {}) => {
    const memory = new MemoryFiles();
    for (const [path, content] of Object.entries(files)) memory.files.set(path, content);
    return enteredKeyFile(memory, value, "Classbinder/Daten");
  };

  it("is kept as entered, inside and outside the vault", async () => {
    expect(await entered(" Privat//Namen.csv ")).toBe("Privat/Namen.csv");
    expect(await entered("/Volumes/Tresor/Namen.csv", { [STANDARD]: HEADER })).toBe("/Volumes/Tresor/Namen.csv");
  });

  it("goes back to the usual place when the field is emptied and a key file lies there", async () => {
    expect(await entered("", { [STANDARD]: HEADER })).toBe(STANDARD);
    expect(await entered("")).toBe("");
    expect(await entered("", { [STANDARD]: "Datum;Betrag\n" })).toBe("");
  });
});

describe("plugin: the key file comes with the data store", () => {
  it("creates the file with its heading and no people, and enters its path", async () => {
    const t = await emptyVault();
    await createStore(t.view);
    expect(t.disk.files.get(STANDARD)).toBe(HEADER);
    expect(t.view.plugin.settings.keyFile).toBe(STANDARD);
    expect(t.view.setupState).toBe("store");
    expect(shown).toEqual([]);
  });

  it("keeps a path that is entered already, and creates the file there", async () => {
    const t = await emptyVault("Privat/Namen.csv");
    await createStore(t.view);
    expect(t.view.plugin.settings.keyFile).toBe("Privat/Namen.csv");
    expect(t.disk.files.get("Privat/Namen.csv")).toBe(HEADER);
    expect(t.disk.files.has(STANDARD)).toBe(false);
  });

  it("uses a key file that is there, and changes nothing in it", async () => {
    const content = `${HEADER}KX482;Muster;Ada;\n`;
    const t = await emptyVault("", { [STANDARD]: content });
    await createStore(t.view);
    expect(t.disk.files.get(STANDARD)).toBe(content);
    expect(t.view.plugin.settings.keyFile).toBe(STANDARD);
    expect(t.view.names.get("KX482")).toBe("Ada Muster");
  });

  it("leaves another file in that place alone and says so; the data store is there all the same", async () => {
    const t = await emptyVault("", { [STANDARD]: "Datum;Betrag\n1.1.;5\n" });
    await createStore(t.view);
    expect(t.disk.files.get(STANDARD)).toBe("Datum;Betrag\n1.1.;5\n");
    expect(t.view.plugin.settings.keyFile).toBe("");
    expect(t.view.setupState).toBe("store");
    expect(shown).toEqual([admin.keyFileForeign(STANDARD)]);
  });

  it("creates the data store on a phone also when the entered path lies outside the vault", async () => {
    const t = await emptyVault(OUTSIDE);
    await createStore(t.view);
    expect(t.view.setupState).toBe("store");
    expect(t.view.plugin.settings.keyFile).toBe(OUTSIDE);
    expect(shown).toEqual([text.writeFailed(text.outsideDesktopOnly)]);
  });

  it("stays out of a data store that would contain the standard place, so it is never in a backup", async () => {
    expect(standardKeyFile("Classbinder/Daten")).toBe(STANDARD);
    expect(standardKeyFile("Classbinder")).toBe("Schluessel/Namen.csv");
    const t = await emptyVault();
    await createStore(t.view);
    await dailySnapshot(t.view.plugin.files, "Classbinder/Daten", "2027-01-01");
    const backups = [...t.disk.files.keys()].filter((p) => p.includes("/.backups/"));
    expect(backups.length).toBeGreaterThan(0);
    expect(backups.filter((p) => p.includes("Namen"))).toEqual([]);
  });
});

describe("plugin: people are added without a key file set before", () => {
  it.each([admin.addStudents, admin.importStudents])("%s: takes the standard place and opens the dialog", async (label) => {
    const t = await openGradesView();
    const before = FakeModal.opened.length;
    await press(t, label);
    expect(FakeModal.opened.length).toBe(before + 1);
    expect(t.disk.files.get(STANDARD)).toBe(HEADER);
    expect(t.view.plugin.settings.keyFile).toBe(STANDARD);
    expect(shown).toEqual([]);
  });

  it("saves the first name in the new file", async () => {
    const t = await openGradesView();
    await press(t, admin.addStudents);
    await addPerson("Ada Muster");
    expect([...parseKeyFilePeople(t.disk.files.get(STANDARD)!).values()]).toEqual([{ firstName: "Ada", lastName: "Muster" }]);
  });

  it("keeps the names of a file that is there already, although nobody had read it", async () => {
    const t = await openGradesView();
    t.disk.files.set(STANDARD, `${HEADER}KX482;Beispiel;Ben;\n`);
    await press(t, admin.addStudents);
    await addPerson("Ada Muster");
    expect([...parseKeyFilePeople(t.disk.files.get(STANDARD)!).values()].map((p) => p.firstName)).toEqual(["Ben", "Ada"]);
  });

  it("keeps the names of a file that arrived after the page was drawn", async () => {
    const t = await openGradesView({ keyFile: "Privat/Namen.csv" });
    t.disk.files.set("Privat/Namen.csv", `${HEADER}KX482;Beispiel;Ben;\n`);
    await press(t, admin.addStudents);
    await addPerson("Ada Muster");
    expect(parseKeyFilePeople(t.disk.files.get("Privat/Namen.csv")!).size).toBe(2);
  });

  it.each(["Privat/Namen.csv", OUTSIDE])("does not replace an entered file that is missing while people exist: %s", async (path) => {
    const t = await openGradesView({ keyFile: path });
    const before = FakeModal.opened.length;
    await press(t, admin.addStudents);
    expect(FakeModal.opened.length).toBe(before);
    expect(t.disk.files.has(path)).toBe(false);
    expect(t.view.plugin.settings.keyFile).toBe(path);
    expect(shown).toEqual([admin.keyFileGone(path)]);
  });

  it("does not write into an entered file that is no key file", async () => {
    const t = await openGradesView({ keyFile: "Kasse.csv" });
    t.disk.files.set("Kasse.csv", "Datum;Betrag\n");
    await press(t, admin.addStudents);
    expect(shown).toEqual([admin.keyFileForeign("Kasse.csv")]);
    expect(t.disk.files.get("Kasse.csv")).toBe("Datum;Betrag\n");
    expect(lastModal()?.isOpen ?? false).toBe(false);
  });
});
