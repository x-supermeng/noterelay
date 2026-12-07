import { App, Modal, Notice, Setting, type ButtonComponent, type SliderComponent } from "obsidian";
import type NoteRelayPlugin from "../main";
import { rememberAccountPreferences, settingsForAccount } from "../core/accountPreferences";
import { normalizeBackgroundImage } from "../core/avatar";
import { REDNOTE_BACKGROUNDS, REDNOTE_PREVIEW_WIDTH } from "../platforms/rednote/presets";
import { resolveTheme } from "../themes/themeService";
import type { SocialAccount } from "../types";

const MAX_OFFSET = 200;

export class RednoteBackgroundModal extends Modal {
  private image: string;
  private scale: number;
  private opacity: number;
  private position: { x: number; y: number };
  private readonly background: string;
  private preview?: HTMLElement;
  private previewLayer?: HTMLElement;
  private pendingImport?: Promise<string>;
  private confirmButton?: ButtonComponent;
  private scaleSlider?: SliderComponent;
  private posXSlider?: SliderComponent;
  private posYSlider?: SliderComponent;
  private dragStart?: { x: number; y: number };

  constructor(app: App, private readonly plugin: NoteRelayPlugin, private readonly account?: SocialAccount) {
    super(app);
    const settings = settingsForAccount(plugin.settings, account);
    this.image = settings.rednoteBackgroundImage;
    this.scale = Math.max(1, Math.min(2, settings.rednoteBackgroundScale || 1));
    this.opacity = settings.rednoteBackgroundOpacity;
    this.position = {
      x: clampOffset(settings.rednoteBackgroundPosition.x),
      y: clampOffset(settings.rednoteBackgroundPosition.y)
    };
    this.background = resolveTheme(settings, "rednote").tokens.background;
  }

  onOpen(): void {
    this.contentEl.empty();
    this.contentEl.addClass("noterelay-background-modal");
    this.contentEl.createEl("h2", { text: "背景图片" });
    const gallery = this.contentEl.createDiv({ cls: "noterelay-background-gallery" });
    for (const item of REDNOTE_BACKGROUNDS) {
      if (!item.image) continue;
      const button = gallery.createEl("button", { cls: "noterelay-background-thumb", attr: { type: "button", "aria-label": item.name } });
      button.createEl("img", { attr: { src: item.image, alt: item.name } });
      button.addEventListener("click", () => this.selectImage(item.image));
    }

    const surface = this.contentEl.createDiv({ cls: "noterelay-background-preview" });
    surface.style.backgroundColor = this.background;
    this.preview = surface;
    this.previewLayer = surface.createDiv({ cls: "noterelay-background-preview-image" });
    surface.addEventListener("mousedown", (event) => {
      const previewScale = this.previewScale();
      this.dragStart = {
        x: event.clientX / previewScale - this.position.x,
        y: event.clientY / previewScale - this.position.y
      };
      surface.addClass("is-dragging");
    });
    surface.addEventListener("mousemove", (event) => {
      if (!this.dragStart) return;
      const previewScale = this.previewScale();
      this.position = {
        x: clampOffset(event.clientX / previewScale - this.dragStart.x),
        y: clampOffset(event.clientY / previewScale - this.dragStart.y)
      };
      this.syncSliders();
      this.updatePreview();
    });
    const finishDrag = () => {
      this.dragStart = undefined;
      surface.removeClass("is-dragging");
    };
    surface.addEventListener("mouseup", finishDrag);
    surface.addEventListener("mouseleave", finishDrag);

    const actions = new Setting(this.contentEl);
    const filePicker = actions.controlEl.createEl("input", {
      type: "file", attr: { accept: "image/jpeg,image/png,image/webp,image/gif", hidden: "" }
    });
    filePicker.addEventListener("change", () => {
      const file = filePicker.files?.[0];
      filePicker.value = "";
      if (file) this.importImage(file);
    });
    actions.addButton((button) => button.setButtonText("选择图片").onClick(() => filePicker.click()))
      .addButton((button) => button.setButtonText("清除图片").onClick(() => this.selectImage("")));
    new Setting(this.contentEl).setName("图片显色").setDesc("调低显色，让文字与主题背景保持对比。").addSlider((slider) => {
      slider.setLimits(0, 100, 1).setValue(Math.round(this.opacity * 100)).onChange((value) => {
        this.opacity = value / 100;
        this.updatePreview();
      });
    });
    new Setting(this.contentEl).setName("缩放").addSlider((slider) => {
      this.scaleSlider = slider;
      slider.setLimits(1, 2, .01).setValue(this.scale).onChange((value) => {
        this.scale = value;
        this.updatePreview();
      });
    });
    new Setting(this.contentEl).setName("位置 X").addSlider((slider) => {
      this.posXSlider = slider;
      slider.setLimits(-MAX_OFFSET, MAX_OFFSET, 1).setValue(this.position.x).onChange((value) => {
        this.position.x = value;
        this.updatePreview();
      });
    });
    new Setting(this.contentEl).setName("位置 Y").addSlider((slider) => {
      this.posYSlider = slider;
      slider.setLimits(-MAX_OFFSET, MAX_OFFSET, 1).setValue(this.position.y).onChange((value) => {
        this.position.y = value;
        this.updatePreview();
      });
    });
    new Setting(this.contentEl).addButton((button) => button.setButtonText("取消").onClick(() => this.close()))
      .addButton((button) => {
        this.confirmButton = button.setButtonText("确认").setCta().onClick(() => this.save());
      });
    this.updatePreview();
  }

  onClose(): void {
    this.pendingImport = undefined;
  }

  private importImage(file: File): void {
    const request = normalizeBackgroundImage(file);
    this.pendingImport = request;
    this.confirmButton?.setDisabled(true);
    void request.then((image) => {
      if (this.pendingImport === request) this.selectImage(image);
    }, (error) => {
      if (this.pendingImport !== request) return;
      this.pendingImport = undefined;
      this.confirmButton?.setDisabled(false);
      new Notice(error instanceof Error ? error.message : "背景图片处理失败，请更换图片后重试");
    });
  }

  private selectImage(image: string): void {
    this.pendingImport = undefined;
    this.confirmButton?.setDisabled(false);
    this.image = image;
    this.scale = 1;
    this.position = { x: 0, y: 0 };
    this.syncSliders();
    this.updatePreview();
  }

  private async save(): Promise<void> {
    if (this.pendingImport) return;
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
  }

  private syncSliders(): void {
    this.scaleSlider?.setValue(this.scale);
    this.posXSlider?.setValue(this.position.x);
    this.posYSlider?.setValue(this.position.y);
  }

  private previewScale(): number {
    return (this.preview?.clientWidth || REDNOTE_PREVIEW_WIDTH / 2) / REDNOTE_PREVIEW_WIDTH;
  }

  private updatePreview(): void {
    if (!this.previewLayer) return;
    const previewScale = this.previewScale();
    this.previewLayer.style.backgroundImage = this.image ? `url("${this.image.replace(/"/g, "%22")}")` : "none";
    this.previewLayer.style.opacity = String(this.opacity);
    this.previewLayer.style.transform = `translate(${this.position.x * previewScale}px, ${this.position.y * previewScale}px) scale(${this.scale})`;
  }
}

function clampOffset(value: number): number {
  return Number.isFinite(value) ? Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, Math.round(value))) : 0;
}
