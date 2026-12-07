import { App, Modal, Notice, Setting } from "obsidian";
import type NoteRelayPlugin from "../main";
import { rememberAccountPreferences } from "../core/accountPreferences";
import { REDNOTE_FONTS } from "../platforms/rednote/presets";
import { customRednoteThemes, draftRednoteTheme, parseCustomRednoteTheme, REDNOTE_THEME_COLORS, rednoteLowContrastColors } from "../platforms/rednote/theme";
import type { CustomRednoteTheme, SocialAccount, SocialTheme } from "../types";

export class CustomRednoteThemesModal extends Modal {
  private draft: CustomRednoteTheme;
  private editingId?: string;

  constructor(
    app: App, private readonly plugin: NoteRelayPlugin, private readonly base: SocialTheme,
    private readonly account?: SocialAccount
  ) {
    super(app);
    const current = customRednoteThemes(plugin.settings).find((theme) => theme.id === base.id);
    this.editingId = current?.id;
    this.draft = current ? structuredClone(current) : draftRednoteTheme(base);
  }

  onOpen(): void {
    this.modalEl.addClass("noterelay-rednote-theme-modal");
    this.setTitle("小红书主题管理");
    this.renderForm();
  }

  private renderForm(): void {
    this.contentEl.empty();
    const draft = this.draft;
    const themes = customRednoteThemes(this.plugin.settings);
    new Setting(this.contentEl).setName("主题").addDropdown((dropdown) => {
      dropdown.addOption("", `基于「${this.base.name}」新建`);
      for (const theme of themes) dropdown.addOption(theme.id, theme.name);
      dropdown.setValue(this.editingId ?? "").onChange((id) => {
        const selected = themes.find((theme) => theme.id === id);
        this.editingId = selected?.id;
        this.draft = selected ? structuredClone(selected) : draftRednoteTheme(this.base);
        this.renderForm();
      });
    });
    new Setting(this.contentEl).setName("主题名称").addText((text) => {
      text.setPlaceholder("例如：品牌深蓝").setValue(draft.name).onChange((value) => { draft.name = value; });
      text.inputEl.maxLength = 48;
    });

    const fields = this.contentEl.createDiv({ cls: "noterelay-rednote-theme-fields" });
    const field = (label: string) => {
      const item = fields.createEl("label", { cls: "noterelay-rednote-theme-field" });
      item.createSpan({ text: label });
      return item;
    };
    const font = field("字体").createEl("select");
    for (const { name, value } of REDNOTE_FONTS) font.createEl("option", { text: name, value });
    font.value = draft.fontFamily;
    font.addEventListener("change", () => { draft.fontFamily = font.value; updatePreview(); });
    const numberField = (label: string, value: number, min: number, max: number, setValue: (value: number) => void) => {
      const input = field(label).createEl("input", { attr: { type: "number", min: String(min), max: String(max), step: "1" } });
      input.value = String(value);
      input.addEventListener("input", () => {
        setValue(input.valueAsNumber);
        if (input.validity.valid && Number.isFinite(input.valueAsNumber)) updatePreview();
      });
    };
    const colorField = (label: string, value: string, setValue: (value: string) => void) => {
      const input = field(label).createEl("input", { attr: { type: "color" } });
      input.value = value;
      input.addEventListener("input", () => { setValue(input.value); updatePreview(); });
    };
    numberField("字号 (px)", draft.fontSize, 14, 42, (value) => { draft.fontSize = value; });
    for (const key of Object.keys(REDNOTE_THEME_COLORS) as Array<keyof CustomRednoteTheme["colors"]>) {
      colorField(REDNOTE_THEME_COLORS[key], draft.colors[key], (value) => { draft.colors[key] = value; });
    }
    colorField("图片边框色", draft.image.borderColor, (value) => { draft.image.borderColor = value; });
    numberField("边框宽度 (px)", draft.image.borderWidth, 0, 8, (value) => { draft.image.borderWidth = value; });
    numberField("图片圆角 (px)", draft.image.radius, 0, 32, (value) => { draft.image.radius = value; });

    const sample = this.contentEl.createDiv({ cls: "noterelay-rednote-theme-sample" });
    const title = sample.createEl("strong", { text: "标题预览" });
    const body = sample.createEl("p", { text: "这里是正文。" });
    const accent = body.createEl("strong", { text: " 强调的文字" });
    const picture = sample.createDiv({ cls: "noterelay-rednote-theme-sample-picture" });
    const footer = sample.createEl("small", { text: "辅助文字与署名" });
    const contrast = this.contentEl.createDiv({ cls: "noterelay-rednote-theme-contrast", attr: { role: "status" } });
    function updatePreview() {
      sample.style.backgroundColor = draft.colors.background;
      sample.style.color = draft.colors.text;
      sample.style.fontFamily = draft.fontFamily;
      sample.style.fontSize = `${draft.fontSize}px`;
      title.style.color = draft.colors.title;
      accent.style.color = draft.colors.accent;
      footer.style.color = draft.colors.muted;
      picture.style.backgroundColor = draft.colors.surface;
      picture.style.border = `${draft.image.borderWidth}px solid ${draft.image.borderColor}`;
      picture.style.borderRadius = `${draft.image.radius}px`;
      const low = rednoteLowContrastColors(draft.colors);
      contrast.setText(low.length ? `${low.join("、")}与背景的对比度偏低（低于 4.5:1）。` : "");
    }
    updatePreview();

    const actions = new Setting(this.contentEl);
    if (this.editingId) actions.addButton((button) => {
      button.buttonEl.addClass("mod-warning");
      button.setButtonText("删除主题").onClick(() => this.remove());
    });
    actions.addButton((button) => button.setButtonText("保存并应用").setCta().onClick(() => this.save()));
  }

  private async save(): Promise<void> {
    const theme = parseCustomRednoteTheme({ ...this.draft, name: this.draft.name.trim() });
    if (!theme) {
      new Notice("请填写主题名称，并检查字号、图片边框和圆角的取值。");
      return;
    }
    const settings = this.plugin.settings;
    const index = settings.customRednoteThemes.findIndex((stored) => parseCustomRednoteTheme(stored)?.id === theme.id);
    if (index < 0) settings.customRednoteThemes.push(theme);
    else settings.customRednoteThemes[index] = theme;
    if (this.account) rememberAccountPreferences(settings, this.account, { themeId: theme.id });
    else settings.activeThemeIds.rednote = theme.id;
    await this.plugin.saveSettings();
    this.close();
  }

  private async remove(): Promise<void> {
    const id = this.editingId;
    if (!id) return;
    const settings = this.plugin.settings;
    settings.customRednoteThemes = settings.customRednoteThemes.filter((stored) => parseCustomRednoteTheme(stored)?.id !== id);
    if (settings.activeThemeIds.rednote === id) settings.activeThemeIds.rednote = "default";
    for (const preferences of Object.values(settings.accountPreferences)) {
      if (preferences.themeId === id) preferences.themeId = "default";
    }
    await this.plugin.saveSettings();
    this.editingId = undefined;
    this.draft = draftRednoteTheme(this.base);
    this.renderForm();
  }
}
