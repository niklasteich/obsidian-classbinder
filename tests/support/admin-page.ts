/** The page of the class AX23 in the administration, over the store of the fixtures with a key file and a vault of notes. */
import { NotesService } from "../../plugin/src/notes-service.js";
import { renderAdminSection } from "../../plugin/src/view-start.js";
import { FakeApp } from "./fake-obsidian.js";
import { FakeEl } from "./fake-ui.js";
import { openGradesView, settle } from "./grades-view.js";

export const KEY_FILE = "Keys/Namen.csv";
export const NOTES = "Notizen";
const KEY_CONTENT = "studentId;lastName;firstName;email\nGV390;Beispiel;Ada;\nTZ547;Muster;Ben;\nFI942;Probe;Cem;\n";

export async function openAdminPage() {
  const t = await openGradesView({ keyFile: KEY_FILE, notesFolder: NOTES });
  t.disk.files.set(KEY_FILE, KEY_CONTENT);
  const app = new FakeApp();
  (t.view.plugin as { notes: unknown }).notes = new NotesService(app as never, () => NOTES);
  t.view.mode = { kind: "admin" };
  await t.view.reload(false);
  /** Presses the button with this label on the page as it is now. */
  const press = async (label: string): Promise<void> => {
    t.view.adminState.page = "class";
    t.view.adminState.className = "AX23";
    const root = new FakeEl("div");
    renderAdminSection(t.view, root as never);
    await settle();
    const button = root.all().find((e) => e.tag === "button" && e.attrs["aria-label"] === label);
    if (!button) throw new Error(`no button "${label}"`);
    button.click();
    await settle();
  };
  return { ...t, vault: app.vault, press };
}
