import { Platform, PluginSettingTab, Setting, type App, type SettingDefinitionItem } from "obsidian";
import { messages } from "../../src/core/index.js";
import type ClassbinderPlugin from "./main.js";

export { DEFAULT_SETTINGS, migrateSettings, settingsNeedSaving, type PluginSettings } from "./settings-data.js";

const text = messages.plugin.settings;

/** Obsidian's own settings page: everything lives in the administration, this page only leads there. */
export class ClassbinderSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ClassbinderPlugin) {
    super(app, plugin);
  }

  /** The settings window covers the workspace, and on a phone so does the sidebar it was opened from: close them so the view is seen. */
  private showWorkspace(): void {
    (this.app as unknown as { setting?: { close(): void } }).setting?.close();
    if (Platform.isPhone) this.app.workspace.leftSplit.collapse();
  }

  private openView(): void {
    this.showWorkspace();
    void this.plugin.openView();
  }

  private openAdmin(): void {
    this.showWorkspace();
    void this.plugin.openAdmin("data");
  }

  /** Obsidian 1.13 and later draw these rows themselves and list them in the settings search; display() below is for older versions. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      { name: messages.plugin.ribbon, desc: text.openViewDescription, action: () => this.openView() },
      { name: messages.plugin.tabs.admin, desc: text.moved, aliases: [text.openAdmin], action: () => this.openAdmin() },
    ];
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName(messages.plugin.ribbon)
      .setDesc(text.openViewDescription)
      .addButton((button) => button.setButtonText(messages.plugin.commands.open).setCta().onClick(() => this.openView()));
    new Setting(containerEl)
      .setName(messages.plugin.tabs.admin)
      .setDesc(text.moved)
      .addButton((button) => button.setButtonText(text.openAdmin).onClick(() => this.openAdmin()));
  }
}
