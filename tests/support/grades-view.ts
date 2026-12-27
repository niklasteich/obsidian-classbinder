/** The real grades view over the store of the fixtures in memory; only drawing the page is left out. */
import { DEFAULT_SETTINGS, type PluginSettings } from "../../plugin/src/settings-data.js";
import type { FileAccess } from "../../plugin/src/file-access.js";
import { trackedFiles } from "../../plugin/src/tracked-files.js";
import { GradesView } from "../../plugin/src/view.js";
import type { Entry } from "../../src/core/index.js";
import { MemoryFiles } from "../plugin/memory-files.js";
import { FakeEl, FakeModal, installGlobals, rowsOf } from "./fake-ui.js";

export const ENTRIES = "Store/courses/AX23-D/entries.json";
export const REMARKS = "Store/courses/AX23-D/remarks.json";
export const MANUAL = "Store/courses/AX23-D/manual-grades.json";

/** Reading and writing really take a moment, as in the vault: what is done meanwhile must not get lost. */
class SlowFiles extends MemoryFiles {
  /** Paths that cannot be written or read at the moment, with the reason the system gives. */
  readonly failWrite = new Map<string, string>();
  readonly failRead = new Map<string, string>();
  override async read(path: string): Promise<string | null> {
    await new Promise((done) => setImmediate(done));
    if (this.failRead.has(path)) throw new Error(this.failRead.get(path));
    return super.read(path);
  }
  override async write(path: string, content: string): Promise<void> {
    await new Promise((done) => setImmediate(done));
    if (this.failWrite.has(path)) throw new Error(this.failWrite.get(path));
    await super.write(path, content);
  }
}

export async function openGradesView(over: Partial<PluginSettings> = {}) {
  installGlobals();
  FakeModal.opened.length = 0;
  const g = globalThis as Record<string, unknown>;
  g.HTMLElement = FakeEl;
  g.activeDocument = { querySelector: () => null, activeElement: null };
  const disk = new SlowFiles();
  for (const [path, content] of MemoryFiles.fromFolder("fixtures/store", "Store").files) disk.files.set(path, content);
  const files = trackedFiles(disk as FileAccess);
  const settings = { ...DEFAULT_SETTINGS, storeFolder: "Store", lastTerm: "2026/27-1", lastClass: "AX23", lastCourse: "AX23-D", ...over };
  const device = new Map<string, unknown>();
  const app = { workspace: { getLeavesOfType: () => [] }, loadLocalStorage: (key: string) => device.get(key) ?? null, saveLocalStorage: (key: string, data: unknown) => void device.set(key, data) };
  const plugin = { manifest: { version: "0.0.0" }, files, settings, saveData: async () => undefined, notes: { onCleared: null } };
  class QuietView extends GradesView {
    drawn = 0;
    override renderPage(): void {
      this.drawn++;
    }
  }
  const view = new QuietView({ app } as never, plugin as never);
  await view.reload(false);
  if (view.error !== null || !view.data) throw new Error(`fixture store not loaded: ${view.error}`);

  const stored = (path = ENTRIES) => JSON.parse(disk.files.get(path)!) as { entries: Entry[] };
  return {
    view,
    disk,
    device,
    entries: () => stored().entries,
    entry: (id: string) => stored().entries.find((e) => e.id === id),
    of: (studentId: string, categoryId: string) => stored().entries.filter((e) => e.studentId === studentId && e.categoryId === categoryId),
    row: (studentId: string) => view.table()!.rows.find((r) => r.studentId === studentId)!,
    /** What the table shows for one area of one student. */
    shown: (studentId: string, categoryId: string) => view.table()!.rows.find((r) => r.studentId === studentId)!.cells.get(categoryId)?.text ?? "",
    column: (id: string) => view.table()!.columns.find((c) => c.id === id)!,
    /** Another device writes the file: the plugin learns of it only by reading. */
    elsewhere: (path: string, change: (content: string) => string) => void disk.files.set(path, change(disk.files.get(path)!)),
  };
}

/** Until everything that was started without waiting (a click) is done. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < 200; i++) await new Promise((done) => setImmediate(done));
};

export const lastModal = (): FakeModal => FakeModal.opened.at(-1)!;
export const click = (el: FakeEl): void => el.fire("click", { stopPropagation: () => undefined });
export const pressButton = (label: string, modal = lastModal()): void => {
  const button = modal.contentEl.all().find((e) => e.tag === "button" && e.textContent === label);
  if (!button) throw new Error(`no button "${label}"`);
  button.fire("click");
};
/** Types into the text field of a form row, or chooses in its dropdown. */
export const fill = (label: string, value: string, modal = lastModal()): void => {
  const input = rowsOf(modal).find((r) => r.label === label)!.setting.controlEl.all().find((e) => ["input", "select", "textarea"].includes(e.tag))!;
  input.value = value;
  input.fire(input.tag === "select" ? "change" : "input");
};
