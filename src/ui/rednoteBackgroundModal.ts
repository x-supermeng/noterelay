import { App, Modal, Notice, Setting } from "obsidian";
import type NoteRelayPlugin from "../main";
import { rememberAccountPreferences, settingsForAccount } from "../core/accountPreferences";
import { blobToDataUrl } from "../core/imageData";
import { REDNOTE_BACKGROUNDS } from "../platforms/rednote/presets";
import { resolveTheme } from "../themes/themeService";
import type { SocialAccount } from "../types";

export class RednoteBackgroundModal extends Modal {
  private image: string;
  private scale: number;
  private opacity: number;
  private position: { x: number; y: number };
  private preview?: HTMLElement;
  private pendingImport?: Promise<string>;
  private readonly background: string;
  private dragging = false;
  private dragStart = { x: 0, y: 0 };

  constructor(app: App, private readonly plugin: NoteRelayPlugin, private readonly account?: SocialAccount) {
    super(app);
    const settings = settingsForAccount(plugin.settings, account);
    this.image = settings.rednoteBackgroundImage;
    this.scale = Math.max(1, settings.rednoteBackgroundScale);
    this.opacity = settings.rednoteBackgroundOpacity;
    this.position = { ...settings.rednoteBackgroundPosition };
    this.background = resolveTheme(settings, "rednote").tokens.background;
  }

  onOpen(): void {
    this.contentEl.empty();
    this.contentEl.addClass("noterelay-background-modal");
    this.contentEl.createEl("h2", { text: "背景图片" });
    const gallery = this.contentEl.createDiv({ cls: "noterelay-background-gallery" });
    REDNOTE_BACKGROUNDS.filter((item) => item.image).forEach((item) => {
      const button = gallery.createEl("button", { cls: "noterelay-background-thumb", attr: { type: "button", "aria-label": item.name } });
      button.createEl("img", { attr: { src: item.image, alt: item.name } });
      button.addEventListener("click", () => {
        this.pendingImport = undefined;
        this.image = item.image;
        this.scale = 1;
        this.position = { x: 0, y: 0 };
        this.updatePreview();
      });
    });
    const surface = this.contentEl.createDiv({ cls: "noterelay-background-preview" });
    surface.style.backgroundColor = this.background;
    this.preview = surface.createDiv({ cls: "noterelay-background-preview-image" });
    surface.addEventListener("mousedown", (event) => {
      this.dragging = true;
      this.dragStart = { x: event.clientX - this.position.x, y: event.clientY - this.position.y };
      surface.addClass("is-dragging");
    });
    surface.addEventListener("mousemove", (event) => {
      if (!this.dragging) return;
      this.position = { x: event.clientX - this.dragStart.x, y: event.clientY - this.dragStart.y };
      this.updatePreview();
    });
    const finishDrag = () => { this.dragging = false; surface.removeClass("is-dragging"); };
    surface.addEventListener("mouseup", finishDrag);
    surface.addEventListener("mouseleave", finishDrag);

    const actions = new Setting(this.contentEl);
    const filePicker = actions.controlEl.createEl("input", { attr: { type: "file", accept: "image/*", hidden: "" } });
    filePicker.addEventListener("change", () => {
      const file = filePicker.files?.[0];
      filePicker.value = "";
      if (!file) return;
      const request = blobToDataUrl(file, "背景图片读取失败");
      this.pendingImport = request;
      void request.then((image) => {
        if (this.pendingImport !== request) return;
        this.image = image;
        this.updatePreview();
      }, (error) => {
        if (this.pendingImport === request) new Notice(error instanceof Error ? error.message : "背景图片读取失败");
      });
    });
    actions.addButton((button) => button.setButtonText("选择图片").onClick(() => filePicker.click()))
      .addButton((button) => button.setButtonText("清除图片").onClick(() => {
        this.pendingImport = undefined;
        this.image = "";
        this.updatePreview();
      }));
    new Setting(this.contentEl).setName("图片显色").setDesc("调低显色，让文字与主题背景保持对比。")
      .addSlider((slider) => slider.setLimits(0, 100, 1).setValue(Math.round(this.opacity * 100))
        .onChange((value) => { this.opacity = value / 100; this.updatePreview(); }));
    new Setting(this.contentEl).setName("缩放").addSlider((slider) => slider.setLimits(1, 2, .01).setValue(this.scale).onChange((value) => { this.scale = value; this.updatePreview(); }));
    new Setting(this.contentEl).setName("位置 X").addSlider((slider) => slider.setLimits(-200, 200, 1).setValue(this.position.x).onChange((value) => { this.position.x = value; this.updatePreview(); }));
    new Setting(this.contentEl).setName("位置 Y").addSlider((slider) => slider.setLimits(-200, 200, 1).setValue(this.position.y).onChange((value) => { this.position.y = value; this.updatePreview(); }));
    new Setting(this.contentEl).addButton((button) => button.setButtonText("取消").onClick(() => this.close())).addButton((button) => button.setButtonText("确认").setCta().onClick(async () => {
      if (this.pendingImport) {
        try { await this.pendingImport; } catch { return; }
      }
      const patch = {
        rednoteBackgroundImage: this.image,
        rednoteBackgroundScale: this.scale,
        rednoteBackgroundOpacity: this.opacity,
        rednoteBackgroundPosition: { ...this.position }
      };
      if (this.account) rememberAccountPreferences(this.plugin.settings, this.account, patch);
      else Object.assign(this.plugin.settings, patch);
      await this.plugin.saveSettings();
      this.close();
    }));
    this.updatePreview();
  }

  private updatePreview(): void {
    if (!this.preview) return;
    this.preview.style.backgroundImage = this.image ? `url("${this.image.replace(/"/g, "%22")}")` : "none";
    this.preview.style.opacity = String(this.opacity);
    this.preview.style.transform = `translate(${this.position.x}px,${this.position.y}px) scale(${this.scale})`;
  }
}
