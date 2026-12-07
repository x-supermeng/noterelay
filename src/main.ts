import { Plugin, type WorkspaceLeaf } from "obsidian";
import { DEFAULT_SETTINGS } from "./defaults";
import type { PluginSettings } from "./types";
import { migrateRednoteTypography } from "./platforms/rednote/theme";
import { NoteRelaySettingTab } from "./ui/settingsTab";
import { NOTERELAY_VIEW, NoteRelayView } from "./ui/noteRelayView";
import { openPluginSettings } from "./ui/openSettings";

export default class NoteRelayPlugin extends Plugin {
  settings: PluginSettings = structuredClone(DEFAULT_SETTINGS);
  settingTab!: NoteRelaySettingTab;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.registerView(NOTERELAY_VIEW, (leaf) => new NoteRelayView(leaf, this));
    this.settingTab = new NoteRelaySettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    this.addRibbonIcon("send", "打开 NoteRelay", () => void this.activateView());
    this.addCommand({ id: "open-preview", name: "打开多平台排版预览", callback: () => void this.activateView() });
    this.addCommand({ id: "open-settings", name: "打开账号与排版设置", callback: () => {
      openPluginSettings(this.app, this.manifest.id);
    } });
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => void this.handleFileRename(file.path, oldPath)));
    this.registerEvent(this.app.vault.on("delete", (file) => void this.handleFileDelete(file.path)));
  }

  async activateView(): Promise<void> {
    let leaf: WorkspaceLeaf | undefined = this.app.workspace.getLeavesOfType(NOTERELAY_VIEW)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false) ?? undefined;
      await leaf?.setViewState({ type: NOTERELAY_VIEW, active: true });
    }
    if (leaf) await this.app.workspace.revealLeaf(leaf);
  }

  async loadSettings(): Promise<void> {
    const raw = (await this.loadData()) as unknown;
    const stored = isRecord(raw) ? (raw as Partial<PluginSettings>) : null;
    const defaults = structuredClone(DEFAULT_SETTINGS);
    let dirty = raw !== null && stored === null;

    this.settings = { ...defaults, ...(stored ?? {}) };
    this.settings.enabledPlatforms = {
      ...defaults.enabledPlatforms,
      ...(isRecord(stored?.enabledPlatforms) ? stored.enabledPlatforms : {})
    };
    this.settings.activeAccountIds = isRecord(stored?.activeAccountIds)
      ? { ...stored.activeAccountIds }
      : {};
    this.settings.activeThemeIds = {
      ...defaults.activeThemeIds,
      ...(isRecord(stored?.activeThemeIds) ? stored.activeThemeIds : {})
    };

    if (!Array.isArray(this.settings.accounts)) {
      this.settings.accounts = [];
      dirty = true;
    }
    if (!Object.values(this.settings.enabledPlatforms).some(Boolean)) {
      this.settings.enabledPlatforms.wechat = true;
      dirty = true;
    }
    if (!isRecord(this.settings.accountPreferences)) {
      this.settings.accountPreferences = {};
      dirty = true;
    }
    if (!Array.isArray(this.settings.customWechatThemes)) {
      this.settings.customWechatThemes = [];
      dirty = true;
    }
    if (!Array.isArray(stored?.customRednoteThemes)) {
      this.settings.customRednoteThemes = [];
      if (stored) {
        migrateRednoteTypography(this.settings);
        dirty = true;
      }
    }
    if (this.settings.activeThemeIds.wechat === "clean-editorial") {
      this.settings.activeThemeIds.wechat = "moyu-green";
      dirty = true;
    }
    if (this.settings.activeThemeIds.toutiao !== "toutiao-native") {
      this.settings.activeThemeIds.toutiao = "toutiao-native";
      dirty = true;
    }
    if (["warm-card", "rednote-clean", "mint-note", "graphite-card", "lemon-pop", "lavender-soft"].includes(this.settings.activeThemeIds.rednote ?? "")) {
      this.settings.activeThemeIds.rednote = "default";
      dirty = true;
    }
    if (!["default", "notes"].includes(this.settings.rednoteTemplateId)) {
      this.settings.rednoteTemplateId = "default";
      dirty = true;
    }
    if (this.settings.rednoteSplitHeading !== 1 && this.settings.rednoteSplitHeading !== 2) {
      this.settings.rednoteSplitHeading = 2;
      dirty = true;
    }
    if (typeof this.settings.rednoteCopyScale !== "number" || !Number.isFinite(this.settings.rednoteCopyScale)) {
      this.settings.rednoteCopyScale = defaults.rednoteCopyScale;
      dirty = true;
    }
    if (!isRecord(this.settings.rednoteDate)
      || !["today", "hidden", "custom"].includes(this.settings.rednoteDate.mode)
      || typeof this.settings.rednoteDate.customDate !== "string") {
      this.settings.rednoteDate = defaults.rednoteDate;
      dirty = true;
    }
    if (typeof this.settings.rednoteAppearanceExpanded !== "boolean") {
      this.settings.rednoteAppearanceExpanded = defaults.rednoteAppearanceExpanded;
      dirty = true;
    }
    const opacity = this.settings.rednoteBackgroundOpacity;
    if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
      this.settings.rednoteBackgroundOpacity = defaults.rednoteBackgroundOpacity;
      dirty = true;
    }
    if (typeof this.settings.rednoteFontSize !== "number" || !Number.isFinite(this.settings.rednoteFontSize)) {
      this.settings.rednoteFontSize = defaults.rednoteFontSize;
      dirty = true;
    }
    if (!isRecord(stored?.rednoteBackgroundPosition)) {
      this.settings.rednoteBackgroundPosition = { ...defaults.rednoteBackgroundPosition };
      if (stored && "rednoteBackgroundPosition" in stored) dirty = true;
    } else {
      const x = stored.rednoteBackgroundPosition.x;
      const y = stored.rednoteBackgroundPosition.y;
      this.settings.rednoteBackgroundPosition = {
        x: typeof x === "number" && Number.isFinite(x) ? x : 0,
        y: typeof y === "number" && Number.isFinite(y) ? y : 0
      };
    }
    if (!isRecord(this.settings.rednoteImageWidths)) {
      this.settings.rednoteImageWidths = {};
      dirty = true;
    }
    if (!isRecord(this.settings.rednoteImageRadii)) {
      this.settings.rednoteImageRadii = {};
      dirty = true;
    }
    if (typeof this.settings.xIncludeTitle !== "boolean") {
      this.settings.xIncludeTitle = defaults.xIncludeTitle;
      dirty = true;
    }

    if (dirty) await this.saveData(this.settings);
  }

  async saveSettings(refreshPreview = true): Promise<void> {
    await this.saveData(this.settings);
    if (!refreshPreview) return;
    this.app.workspace.getLeavesOfType(NOTERELAY_VIEW).forEach((leaf) => {
      if (leaf.view instanceof NoteRelayView) leaf.view.render();
    });
  }

  private async handleFileRename(newPath: string, oldPath: string): Promise<void> {
    let changed = false;
    if (oldPath in this.settings.rednoteImageWidths) {
      this.settings.rednoteImageWidths[newPath] = this.settings.rednoteImageWidths[oldPath];
      delete this.settings.rednoteImageWidths[oldPath];
      changed = true;
    }
    if (oldPath in this.settings.rednoteImageRadii) {
      this.settings.rednoteImageRadii[newPath] = this.settings.rednoteImageRadii[oldPath];
      delete this.settings.rednoteImageRadii[oldPath];
      changed = true;
    }
    if (changed) await this.saveData(this.settings);
  }

  private async handleFileDelete(path: string): Promise<void> {
    let changed = false;
    if (path in this.settings.rednoteImageWidths) {
      delete this.settings.rednoteImageWidths[path];
      changed = true;
    }
    if (path in this.settings.rednoteImageRadii) {
      delete this.settings.rednoteImageRadii[path];
      changed = true;
    }
    if (changed) await this.saveData(this.settings);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
