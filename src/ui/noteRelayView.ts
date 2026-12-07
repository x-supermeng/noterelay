import { ItemView, Notice, WorkspaceLeaf, requestUrl, setIcon } from "obsidian";
import type NoteRelayPlugin from "../main";
import { rememberAccountPreferences, resolveSelectedAccount, settingsForAccount } from "../core/accountPreferences";
import { setSanitizedHtml } from "../core/dom";
import { parseNote } from "../core/markdown";
import { arrayBufferToBase64, imageMimeType } from "../core/imageData";
import { ACCOUNT_LABELS, PLATFORM_IDS, PLATFORM_LABELS } from "../core/platforms";
import { DEFAULT_SETTINGS } from "../defaults";
import { RednoteAdapter } from "../platforms/rednote/adapter";
import { REDNOTE_FONTS, REDNOTE_TEMPLATES } from "../platforms/rednote/presets";
import type { PlatformAdapter } from "../platforms/platform";
import { ToutiaoAdapter } from "../platforms/toutiao/adapter";
import { WechatAdapter } from "../platforms/wechat/adapter";
import { XAdapter } from "../platforms/x/adapter";
import { listThemes, resolveTheme } from "../themes/themeService";
import type { AccountPreferences, PlatformId, RednoteDateSettings, RenderContext, SocialAccount } from "../types";
import { CustomRednoteThemesModal } from "./customRednoteThemesModal";
import { AboutModal, TutorialModal } from "./infoModals";
import { openPluginSettings } from "./openSettings";
import { RednoteBackgroundModal } from "./rednoteBackgroundModal";

export const NOTERELAY_VIEW = "noterelay-view";

const REDNOTE_ADAPTER = new RednoteAdapter();
const ADAPTERS: Record<PlatformId, PlatformAdapter> = {
  wechat: new WechatAdapter(),
  toutiao: new ToutiaoAdapter(),
  rednote: REDNOTE_ADAPTER,
  x: new XAdapter()
};

const COPY_LABELS: Record<PlatformId, string> = {
  wechat: "一键复制公众号文章",
  toutiao: "一键复制头条号文章",
  rednote: "复制当前页",
  x: "复制 X 长文格式"
};

export class NoteRelayView extends ItemView {
  private platform: PlatformId = "wechat";
  private context?: RenderContext;
  private previewRoot?: HTMLElement;
  private renderVersion = 0;
  private rednoteFocusImageKey?: string;
  private lastRenderedFilePath?: string;
  private lastRenderedPlatform?: PlatformId;
  private modifyDebounceTimer?: number;

  constructor(leaf: WorkspaceLeaf, private readonly plugin: NoteRelayPlugin) { super(leaf); }
  getViewType(): string { return NOTERELAY_VIEW; }
  getDisplayText(): string { return "NoteRelay"; }
  getIcon(): string { return "send"; }

  async onOpen(): Promise<void> {
    this.render();
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
      const activePath = this.app.workspace.getActiveFile()?.path;
      if (activePath !== this.lastRenderedFilePath) this.render();
    }));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file !== this.app.workspace.getActiveFile()) return;
      if (this.modifyDebounceTimer !== undefined) window.clearTimeout(this.modifyDebounceTimer);
      this.modifyDebounceTimer = window.setTimeout(() => {
        this.modifyDebounceTimer = undefined;
        if (this.app.workspace.getActiveFile() === file) this.render();
      }, 300);
    }));
  }

  async onClose(): Promise<void> {
    if (this.modifyDebounceTimer !== undefined) {
      window.clearTimeout(this.modifyDebounceTimer);
      this.modifyDebounceTimer = undefined;
    }
  }

  render(): void {
    const version = ++this.renderVersion;
    const configuredPlatforms = PLATFORM_IDS.filter((platform) => this.plugin.settings.enabledPlatforms[platform] !== false);
    const enabledPlatforms = configuredPlatforms.length ? configuredPlatforms : ["wechat" as PlatformId];
    if (!enabledPlatforms.includes(this.platform)) this.platform = enabledPlatforms[0] ?? "wechat";
    const platform = this.platform;

    const activeFile = this.app.workspace.getActiveFile();
    const nextPath = activeFile?.path;
    const sameNoteAndPlatform = nextPath !== undefined && nextPath === this.lastRenderedFilePath && platform === this.lastRenderedPlatform;
    const previousStage = this.contentEl.querySelector<HTMLElement>(".noterelay-stage");
    const savedScrollTop = sameNoteAndPlatform && previousStage ? previousStage.scrollTop : 0;
    const savedRednotePage = sameNoteAndPlatform && platform === "rednote" && this.previewRoot && !this.rednoteFocusImageKey
      ? Number(this.previewRoot.dataset.activeIndex || 0)
      : undefined;
    if (!sameNoteAndPlatform) this.rednoteFocusImageKey = undefined;
    this.lastRenderedFilePath = nextPath;
    this.lastRenderedPlatform = platform;

    this.context = undefined;
    this.previewRoot = undefined;

    const container = this.contentEl;
    container.empty();
    container.addClass("noterelay-view");

    const shell = container.createDiv({ cls: `noterelay-shell${platform === "rednote" ? " is-rednote" : ""}` });
    this.renderPlatformTabs(shell, platform, enabledPlatforms);

    const accounts = this.plugin.settings.accounts.filter((account) => account.platform === platform && account.enabled);
    const account = resolveSelectedAccount(this.plugin.settings, platform, accounts);
    const effectiveSettings = settingsForAccount(this.plugin.settings, account);
    const configuration = shell.createDiv({ cls: "noterelay-configuration" });
    if (platform === "rednote") this.renderRednoteControls(configuration, accounts, account, effectiveSettings);
    else {
      this.renderAccountControl(configuration, platform, accounts);
      if (platform === "toutiao") configuration.addClass("is-single");
      else this.renderThemeControl(configuration, platform, account, effectiveSettings);
    }

    const previewPanel = shell.createDiv({ cls: "noterelay-preview-panel" });
    const previewHeader = previewPanel.createDiv({ cls: "noterelay-preview-header" });
    previewHeader.createSpan({ text: "文章预览：" });
    previewHeader.createSpan({ cls: "noterelay-file-name", text: activeFile?.basename ?? "未打开笔记" });
    const stage = previewPanel.createDiv({ cls: "noterelay-stage" });

    const copyArea = shell.createDiv({ cls: platform === "rednote" ? "noterelay-rednote-actions" : "noterelay-copy-area" });
    const rednoteCopyButton = platform === "rednote"
      ? copyArea.createEl("button", { text: COPY_LABELS.rednote, cls: "noterelay-rednote-action", attr: { type: "button" } })
      : undefined;
    const copyButton = copyArea.createEl("button", {
      text: platform === "rednote" ? "下载当前页" : COPY_LABELS[platform],
      cls: platform === "rednote" ? "noterelay-rednote-action mod-cta" : "noterelay-copy-button mod-cta",
      attr: { type: "button" }
    });
    const exportAllButton = platform === "rednote" ? copyArea.createEl("button", { text: "导出全部页", cls: "noterelay-rednote-action", attr: { type: "button" } }) : undefined;
    copyButton.disabled = true;
    if (rednoteCopyButton) rednoteCopyButton.disabled = true;
    if (exportAllButton) exportAllButton.disabled = true;
    if (platform === "rednote") {
      copyButton.addEventListener("click", () => void this.runRednoteExport(copyButton, "current"));
      rednoteCopyButton?.addEventListener("click", () => void this.copyCurrent(rednoteCopyButton));
      exportAllButton?.addEventListener("click", () => void this.runRednoteExport(exportAllButton, "all"));
    } else copyButton.addEventListener("click", () => void this.copyCurrent(copyButton));

    this.renderFooter(shell);

    if (!activeFile || activeFile.extension !== "md") {
      this.renderEmptyState(stage);
      return;
    }

    stage.createDiv({ cls: "noterelay-loading", text: "正在生成预览…" });
    void this.app.vault.read(activeFile).then((source) => {
      if (version !== this.renderVersion || this.app.workspace.getActiveFile() !== activeFile) return;
      const focusImageKey = this.rednoteFocusImageKey;
      this.rednoteFocusImageKey = undefined;
      const note = parseNote(source, activeFile.basename);
      const context: RenderContext = {
        note,
        account,
        theme: resolveTheme(effectiveSettings, platform),
        settings: effectiveSettings,
        notePath: activeFile.path,
        rednoteFocusImageKey: focusImageKey,
        onRednoteImageWidthChange: async (imageKey, width) => {
          const noteOverrides = this.plugin.settings.rednoteImageWidths[activeFile.path] ?? {};
          if (width === undefined) delete noteOverrides[imageKey];
          else noteOverrides[imageKey] = width;
          if (Object.keys(noteOverrides).length) this.plugin.settings.rednoteImageWidths[activeFile.path] = noteOverrides;
          else delete this.plugin.settings.rednoteImageWidths[activeFile.path];
          this.rednoteFocusImageKey = imageKey;
          await this.plugin.saveSettings();
        },
        onRednoteImageRadiusChange: async (imageKey, radius) => {
          const noteOverrides = this.plugin.settings.rednoteImageRadii[activeFile.path] ?? {};
          if (radius === undefined) delete noteOverrides[imageKey];
          else noteOverrides[imageKey] = radius;
          if (Object.keys(noteOverrides).length) this.plugin.settings.rednoteImageRadii[activeFile.path] = noteOverrides;
          else delete this.plugin.settings.rednoteImageRadii[activeFile.path];
          this.rednoteFocusImageKey = imageKey;
          await this.plugin.saveSettings();
        },
        resolveImageSrc: (src) => {
          if (/^(?:https?:|data:|blob:|app:)/i.test(src)) return src;
          let decoded = src.replace(/^<|>$/g, "");
          try { decoded = decodeURIComponent(decoded); } catch { /* Use the source as written. */ }
          const imageFile = this.app.metadataCache.getFirstLinkpathDest(decoded, activeFile.path);
          return imageFile ? this.app.vault.getResourcePath(imageFile) : src;
        },
        resolveImageDataUrl: async (src) => {
          if (src.startsWith("data:")) return src;
          let decoded = src.replace(/^<|>$/g, "");
          try { decoded = decodeURIComponent(decoded); } catch { /* Use the source as written. */ }
          if (/^https?:\/\//i.test(decoded)) {
            const response = await requestUrl({ url: decoded, method: "GET" });
            const contentType = response.headers["content-type"]?.split(";", 1)[0] || imageMimeTypeFromUrl(decoded);
            return `data:${contentType};base64,${arrayBufferToBase64(response.arrayBuffer)}`;
          }
          const imageFile = this.app.metadataCache.getFirstLinkpathDest(decoded, activeFile.path);
          if (!imageFile) return undefined;
          const binary = await this.app.vault.readBinary(imageFile);
          return `data:${imageMimeType(imageFile.extension)};base64,${arrayBufferToBase64(binary)}`;
        }
      };
      const root = ADAPTERS[platform].render(context);
      stage.empty();
      stage.appendChild(root);
      if (savedScrollTop > 0) stage.scrollTop = savedScrollTop;
      if (platform === "rednote" && savedRednotePage !== undefined && savedRednotePage > 0) {
        restoreRednotePage(root, savedRednotePage);
        root.addEventListener("noterelay-rednote-layout", () => {
          restoreRednotePage(root, savedRednotePage);
          if (savedScrollTop > 0) stage.scrollTop = savedScrollTop;
        }, { once: true });
      }
      this.context = context;
      this.previewRoot = root;
      copyButton.disabled = false;
      if (rednoteCopyButton) rednoteCopyButton.disabled = false;
      if (exportAllButton) exportAllButton.disabled = false;
    }).catch((error) => {
      stage.empty();
      stage.createDiv({ cls: "noterelay-empty", text: "读取笔记失败，请打开开发者工具查看详情。" });
      new Notice(`读取笔记失败：${error instanceof Error ? error.message : String(error)}`);
    });
  }

  private renderPlatformTabs(shell: HTMLElement, activePlatform: PlatformId, platforms: readonly PlatformId[]): void {
    const tabs = shell.createDiv({ cls: "noterelay-platform-tabs", attr: { role: "tablist", "aria-label": "发布平台" } });
    tabs.setCssProps({ "--noterelay-platform-count": String(platforms.length) });
    platforms.forEach((platform) => {
      const button = tabs.createEl("button", {
        cls: `noterelay-platform-tab is-${platform}${platform === activePlatform ? " is-active" : ""}`,
        attr: {
          type: "button",
          role: "tab",
          "aria-selected": String(platform === activePlatform)
        }
      });
      this.renderPlatformLogo(button, platform);
      button.createSpan({ cls: "noterelay-platform-label", text: PLATFORM_LABELS[platform] });
      button.addEventListener("click", () => {
        if (this.platform === platform) return;
        this.rednoteFocusImageKey = undefined;
        this.platform = platform;
        this.render();
      });
    });
  }

  private renderPlatformLogo(button: HTMLButtonElement, platform: PlatformId): void {
    const logo = button.createSpan({ cls: `noterelay-platform-logo is-${platform}`, attr: { "aria-hidden": "true" } });
    if (platform === "wechat") {
      setSanitizedHtml(logo, `<svg viewBox="0 0 28 24" role="img"><path fill="currentColor" d="M11.2 2C5.6 2 1 5.6 1 10c0 2.5 1.5 4.7 3.8 6.2l-.9 3.1 3.7-1.8c1.1.3 2.3.5 3.6.5h.5a7.4 7.4 0 0 1-.5-2.7c0-4.7 4.2-8.5 9.5-8.5h.4C19.5 3.9 15.6 2 11.2 2Zm-3.6 6.6a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Zm7.2 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6Z"/><path fill="currentColor" d="M27 15.2c0-3.8-3.8-6.9-8.4-6.9s-8.4 3.1-8.4 6.9 3.8 6.9 8.4 6.9c1 0 2-.2 2.9-.4l3.1 1.5-.7-2.6c1.9-1.3 3.1-3.2 3.1-5.4Zm-11.2-1.1a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Zm5.9 0a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z"/></svg>`);
      return;
    }
    if (platform === "rednote") {
      logo.createSpan({ text: "RED" });
      return;
    }
    if (platform === "toutiao") {
      logo.createSpan({ text: "头条" });
      return;
    }
    logo.createSpan({ text: "𝕏" });
  }

  private renderAccountControl(container: HTMLElement, platform: PlatformId, accounts: SocialAccount[]): void {
    const group = container.createDiv({ cls: "noterelay-control-group" });
    group.createEl("label", { text: ACCOUNT_LABELS[platform] });
    const select = group.createEl("select", { attr: { "aria-label": ACCOUNT_LABELS[platform] } });
    select.createEl("option", { value: "", text: accounts.length ? "不使用账号署名" : "尚未配置账号" });
    for (const account of accounts) select.createEl("option", { value: account.id, text: account.name });
    select.value = resolveSelectedAccount(this.plugin.settings, platform, accounts)?.id ?? "";
    select.addEventListener("change", () => void (async () => {
      this.plugin.settings.activeAccountIds[platform] = select.value;
      await this.plugin.saveSettings();
    })());
  }

  private renderThemeControl(container: HTMLElement, platform: PlatformId, account: SocialAccount | undefined, settings: RenderContext["settings"]): void {
    const group = container.createDiv({ cls: "noterelay-control-group" });
    group.createEl("label", { text: "主题" });
    const select = group.createEl("select", { attr: { "aria-label": `${PLATFORM_LABELS[platform]}主题` } });
    for (const theme of listThemes(settings, platform)) select.createEl("option", { value: theme.id, text: theme.name });
    select.value = resolveTheme(settings, platform).id;
    select.addEventListener("change", () => void (async () => {
      if (account && platform === "wechat") {
        rememberAccountPreferences(this.plugin.settings, account, { themeId: select.value });
      } else {
        this.plugin.settings.activeThemeIds[platform] = select.value;
      }
      await this.plugin.saveSettings();
    })());
  }

  private renderRednoteControls(container: HTMLElement, accounts: SocialAccount[], account: SocialAccount | undefined, settings: RenderContext["settings"]): void {
    container.addClass("is-rednote");
    const theme = resolveTheme(settings, "rednote");
    const selectControl = (row: HTMLElement, label: string, ariaLabel: string, options: Array<{ value: string; text: string }>, value: string, onChange: (value: string) => Promise<void>) => {
      const group = row.createEl("label", { cls: "noterelay-rednote-control" });
      group.createSpan({ text: label });
      const select = group.createEl("select", { attr: { "aria-label": ariaLabel } });
      options.forEach((option) => select.createEl("option", option));
      select.value = value;
      select.addEventListener("change", () => void onChange(select.value));
    };
    const saveAppearance = async (patch: Omit<AccountPreferences, "themeId">) => {
      if (account) rememberAccountPreferences(this.plugin.settings, account, patch);
      else Object.assign(this.plugin.settings, patch);
      await this.plugin.saveSettings();
    };

    const layout = container.createDiv({ cls: "noterelay-rednote-controls-row", attr: { role: "group", "aria-label": "账号与版式" } });
    const accountOptions = accounts.length
      ? accounts.map(({ id, name }) => ({ value: id, text: name }))
      : [{ value: "", text: "尚未配置账号" }];
    selectControl(layout, "账号", "小红书账号", accountOptions, account?.id ?? "", async (value) => {
      this.plugin.settings.activeAccountIds.rednote = value;
      await this.plugin.saveSettings();
    });
    selectControl(layout, "模板", "小红书图文模板", REDNOTE_TEMPLATES.map(({ id, name }) => ({ value: id, text: name })), settings.rednoteTemplateId,
      (value) => saveAppearance({ rednoteTemplateId: value as typeof settings.rednoteTemplateId }));
    if (settings.rednoteTemplateId === "default") {
      const date = settings.rednoteDate;
      selectControl(layout, "日期", "小红书卡片日期", [
        { value: "today", text: "显示今天" },
        { value: "hidden", text: "隐藏日期" },
        { value: "custom", text: "自定义日期" }
      ], date.mode, (mode) => saveAppearance({ rednoteDate: { ...date, mode: mode as RednoteDateSettings["mode"] } }));
      if (date.mode === "custom") {
        const dateGroup = layout.createEl("label", { cls: "noterelay-rednote-control is-custom-date" });
        dateGroup.createSpan({ text: "自定义日期" });
        const dateInput = dateGroup.createEl("input", { attr: { type: "date" } });
        dateInput.value = date.customDate;
        dateInput.addEventListener("change", () => void saveAppearance({ rednoteDate: { ...date, customDate: dateInput.value } }));
      }
    }

    const appearance = container.createDiv({ cls: "noterelay-rednote-controls-row is-theme", attr: { role: "group", "aria-label": "主题外观" } });
    selectControl(appearance, "主题", "小红书主题", listThemes(settings, "rednote").map(({ id, name }) => ({ value: id, text: name })), theme.id, async (value) => {
      if (account) rememberAccountPreferences(this.plugin.settings, account, { themeId: value });
      else this.plugin.settings.activeThemeIds.rednote = value;
      await this.plugin.saveSettings();
    });
    const manageThemes = appearance.createEl("button", { text: "管理主题", attr: { type: "button" } });
    manageThemes.addEventListener("click", () => new CustomRednoteThemesModal(this.app, this.plugin, theme, account).open());

    const overrides = container.createEl("details", { cls: "noterelay-rednote-overrides" });
    overrides.open = this.plugin.settings.rednoteAppearanceExpanded;
    overrides.addEventListener("toggle", () => {
      if (!overrides.isConnected || this.plugin.settings.rednoteAppearanceExpanded === overrides.open) return;
      this.plugin.settings.rednoteAppearanceExpanded = overrides.open;
      void this.plugin.saveSettings(false);
    });
    const summary = overrides.createEl("summary", { text: "单项调整" });
    const overrideCount = [settings.rednoteFontFamily, settings.rednoteFontSize, settings.rednoteFontColor, settings.rednoteBackgroundImage].filter(Boolean).length;
    if (overrideCount) summary.createSpan({ cls: "noterelay-rednote-override-count", text: `${overrideCount} 项已覆盖` });
    const fields = overrides.createDiv({ cls: "noterelay-rednote-controls-row" });
    const fonts = REDNOTE_FONTS.map(({ value, name }) => ({ value, text: name }));
    const themeFontName = fonts.find(({ value }) => value === theme.tokens.fontFamily)?.text;
    selectControl(fields, "字体", "小红书字体", [
      { value: "", text: themeFontName ? `跟随主题（${themeFontName}）` : "跟随主题" },
      ...fonts
    ], settings.rednoteFontFamily, (value) => saveAppearance({ rednoteFontFamily: value }));
    const sizes = Array.from({ length: 29 }, (_, index) => `${index + 14}`);
    selectControl(fields, "字号", "小红书字号", [
      { value: "0", text: `跟随主题（${theme.tokens.baseFontSize} px）` },
      ...sizes.map((value) => ({ value, text: `${value} px` }))
    ], String(settings.rednoteFontSize), (value) => saveAppearance({ rednoteFontSize: Number(value) }));

    const colorGroup = fields.createDiv({ cls: "noterelay-rednote-control is-font-color" });
    colorGroup.createSpan({ text: "字体颜色" });
    const color = colorGroup.createEl("input", { attr: { type: "color", "aria-label": "小红书字体颜色" } });
    color.value = settings.rednoteFontColor || theme.tokens.text;
    const resetColor = colorGroup.createEl("button", {
      text: "跟随主题", attr: { type: "button", title: "恢复主题字体颜色" }
    });
    resetColor.disabled = !settings.rednoteFontColor;
    color.addEventListener("change", () => void saveAppearance({ rednoteFontColor: color.value }));
    resetColor.addEventListener("click", () => void saveAppearance({ rednoteFontColor: "" }));

    const backgroundButton = fields.createEl("button", {
      text: settings.rednoteBackgroundImage ? "更换背景图" : "设置背景图",
      attr: { type: "button", "aria-label": "设置小红书背景图片" }
    });
    backgroundButton.addEventListener("click", () => new RednoteBackgroundModal(this.app, this.plugin, account).open());
    if (overrideCount) fields.createEl("button", { text: "全部跟随主题", attr: { type: "button" } }).addEventListener("click", () => void saveAppearance({
      rednoteFontFamily: "", rednoteFontSize: 0, rednoteFontColor: "", rednoteBackgroundImage: "",
      rednoteBackgroundOpacity: DEFAULT_SETTINGS.rednoteBackgroundOpacity,
      rednoteBackgroundScale: DEFAULT_SETTINGS.rednoteBackgroundScale,
      rednoteBackgroundPosition: { ...DEFAULT_SETTINGS.rednoteBackgroundPosition }
    }));
  }

  private renderEmptyState(stage: HTMLElement): void {
    const empty = stage.createDiv({ cls: "noterelay-empty" });
    const icon = empty.createDiv({ cls: "noterelay-empty-icon" });
    setIcon(icon, "file-text");
    empty.createEl("strong", { text: "请先打开一篇 Markdown 笔记" });
    empty.createSpan({ text: "NoteRelay 会在这里显示当前笔记的排版效果。" });
  }

  private renderFooter(shell: HTMLElement): void {
    const footer = shell.createDiv({ cls: "noterelay-footer" });
    const tutorialButton = footer.createEl("button", { cls: "noterelay-footer-button is-icon", attr: { type: "button", "aria-label": "使用教程" } });
    setIcon(tutorialButton, "circle-help");
    tutorialButton.addEventListener("click", () => new TutorialModal(this.app).open());

    const aboutButton = footer.createEl("button", { text: "关于作者", cls: "noterelay-footer-button", attr: { type: "button" } });
    aboutButton.addEventListener("click", () => new AboutModal(this.app).open());

    const settingsButton = footer.createEl("button", { cls: "noterelay-footer-button is-icon", attr: { type: "button", "aria-label": "全局设置" } });
    setIcon(settingsButton, "settings");
    settingsButton.addEventListener("click", () => openPluginSettings(this.app, this.plugin.manifest.id));
  }

  private async copyCurrent(button: HTMLButtonElement): Promise<void> {
    if (!this.context || !this.previewRoot) return;
    const originalLabel = button.textContent;
    button.disabled = true;
    button.setAttr("aria-busy", "true");
    button.textContent = "正在复制…";
    try {
      new Notice(await ADAPTERS[this.platform].copy(this.context, this.previewRoot));
      button.textContent = "复制成功";
      window.setTimeout(() => { if (button.isConnected) button.textContent = originalLabel; }, 1200);
    } catch (error) {
      button.textContent = originalLabel;
      new Notice(`复制失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      button.removeAttribute("aria-busy");
      button.disabled = false;
    }
  }

  private async runRednoteExport(button: HTMLButtonElement, mode: "current" | "all"): Promise<void> {
    if (!this.context || !this.previewRoot) return;
    button.disabled = true;
    const originalLabel = button.textContent;
    button.textContent = mode === "all" ? "正在导出…" : "正在下载…";
    try {
      const message = mode === "all" ? await REDNOTE_ADAPTER.downloadAll(this.context, this.previewRoot) : await REDNOTE_ADAPTER.downloadCurrent(this.context, this.previewRoot);
      new Notice(message);
    } catch (error) {
      new Notice(`导出失败：${error instanceof Error ? error.message : String(error)}`);
    } finally {
      button.textContent = originalLabel;
      button.disabled = false;
    }
  }
}

function restoreRednotePage(root: HTMLElement, targetIndex: number): void {
  const cards = Array.from(root.querySelectorAll<HTMLElement>(".noterelay-rednote-card"));
  if (!cards.length) return;
  const active = Math.max(0, Math.min(cards.length - 1, targetIndex));
  root.dataset.activeIndex = String(active);
  cards.forEach((card, index) => card.toggleClass("is-active", index === active));
  const nav = root.querySelector<HTMLElement>(".noterelay-card-nav");
  const label = nav?.querySelector("span");
  if (label) label.textContent = `${active + 1} / ${cards.length}`;
  const prev = nav?.querySelector<HTMLButtonElement>("button[data-direction=prev]");
  const next = nav?.querySelector<HTMLButtonElement>("button[data-direction=next]");
  if (prev) prev.disabled = active <= 0;
  if (next) next.disabled = active >= cards.length - 1;
}

function imageMimeTypeFromUrl(url: string): string {
  try {
    const ext = new URL(url).pathname.split(".").pop() || "";
    const detected = imageMimeType(ext);
    return detected === "application/octet-stream" ? "image/png" : detected;
  } catch {
    return "image/png";
  }
}
