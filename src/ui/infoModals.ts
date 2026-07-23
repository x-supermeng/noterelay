import { App, Modal, setIcon } from "obsidian";

export class TutorialModal extends Modal {
  constructor(app: App) { super(app); }

  onOpen(): void {
    this.modalEl.addClass("noterelay-modal");
    const header = this.contentEl.createDiv({ cls: "noterelay-modal-header" });
    const icon = header.createDiv({ cls: "noterelay-modal-icon" });
    setIcon(icon, "book-open");
    const title = header.createDiv();
    title.createEl("h2", { text: "NoteRelay 使用教程" });
    title.createEl("p", { text: "一篇笔记，适配三个内容平台。" });

    const steps = this.contentEl.createDiv({ cls: "noterelay-tutorial-steps" });
    this.createStep(steps, "1", "打开笔记", "在 Obsidian 中打开需要排版的 Markdown 笔记。", "file-text");
    this.createStep(steps, "2", "选择平台", "在首页顶部切换公众号、小红书或 X。", "panels-top-left");
    this.createStep(steps, "3", "选择账号和主题", "账号资料用于署名；主题决定预览和复制样式。", "palette");
    this.createStep(steps, "4", "检查并复制", "确认预览后点击主按钮，再粘贴到目标平台编辑器。", "copy");

    const note = this.contentEl.createDiv({ cls: "noterelay-modal-note" });
    const noteIcon = note.createSpan();
    setIcon(noteIcon, "info");
    note.createSpan({ text: "NoteRelay 不登录平台，也不会自动发布。粘贴后请完成最终检查。" });
  }

  private createStep(container: HTMLElement, number: string, title: string, description: string, iconName: string): void {
    const step = container.createDiv({ cls: "noterelay-tutorial-step" });
    step.createSpan({ cls: "noterelay-step-number", text: number });
    const icon = step.createSpan({ cls: "noterelay-step-icon" });
    setIcon(icon, iconName);
    const copy = step.createDiv();
    copy.createEl("strong", { text: title });
    copy.createEl("p", { text: description });
  }
}

export class AboutModal extends Modal {
  constructor(app: App) { super(app); }

  onOpen(): void {
    this.modalEl.addClass("noterelay-modal", "noterelay-about-modal");
    const brand = this.contentEl.createDiv({ cls: "noterelay-about-brand" });
    const mark = brand.createDiv({ cls: "noterelay-brand-mark" });
    setIcon(mark, "send");
    brand.createEl("h2", { text: "NoteRelay · 文递" });
    brand.createEl("p", { text: "为 Obsidian 内容创作者设计的多平台排版与复制工具。" });

    const description = this.contentEl.createDiv({ cls: "noterelay-about-description" });
    description.createEl("p", { text: "把同一篇 Markdown 笔记转换为适合公众号、小红书和 X 的内容形式，同时保留发布前的人工检查。" });
    description.createEl("p", { text: "当前为开源开发版本。作者头像、介绍、二维码和项目链接可在确定发布资料后补充。" });

    const badges = this.contentEl.createDiv({ cls: "noterelay-about-badges" });
    badges.createSpan({ text: "Open Source" });
    badges.createSpan({ text: "MIT License" });
    badges.createSpan({ text: "Obsidian Desktop" });
  }
}
