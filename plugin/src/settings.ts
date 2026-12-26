import { PluginSettingTab, Setting, type App, type SettingDefinitionItem } from "obsidian";
import { messages } from "../../src/core/index.js";
import type ClassbinderPlugin from "./main.js";

export { DEFAULT_SETTINGS, migrateSettings, settingsNeedSaving, type PluginSettings } from "./settings-data.js";

const text = messages.plugin.settings;

/** Obsidian's own settings page: everything lives in the administration, this page only leads there. */
export class ClassbinderSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ClassbinderPlugin) {
    super(app, plugin);
  }

  /** The settings window covers the workspace; close it so the administration is seen. */
  private openAdmin(): void {
    (this.app as unknown as { setting?: { close(): void } }).setting?.close();
    void this.plugin.openAdmin("data");
  }

  /** Obsidian 1.13 and later draw this row themselves and list it in the settings search; display() below is for older versions. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return [{ name: messages.plugin.tabs.admin, desc: text.moved, aliases: [text.openAdmin], action: () => this.openAdmin() }];
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName(messages.plugin.tabs.admin)
      .setDesc(text.moved)
      .addButton((button) => button.setButtonText(text.openAdmin).setCta().onClick(() => this.openAdmin()));
  }
}
