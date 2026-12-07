import { App, type ButtonComponent, Modal, Setting } from "obsidian";

export function styleDestructiveButton(button: ButtonComponent): ButtonComponent {
  button.buttonEl.addClass("mod-warning");
  return button;
}

export class ConfirmModal extends Modal {
  constructor(
    app: App,
    private readonly titleText: string,
    private readonly message: string,
    private readonly confirmLabel: string,
    private readonly onConfirm: () => Promise<void> | void
  ) {
    super(app);
  }

  onOpen(): void {
    this.contentEl.empty();
    this.contentEl.createEl("h2", { text: this.titleText });
    this.contentEl.createEl("p", { text: this.message });
    const actions = new Setting(this.contentEl);
    actions.addButton((button) => button.setButtonText("取消").onClick(() => this.close()));
    actions.addButton((button) =>
      styleDestructiveButton(button).setButtonText(this.confirmLabel).onClick(() => {
        this.close();
        void this.onConfirm();
      })
    );
  }
}
