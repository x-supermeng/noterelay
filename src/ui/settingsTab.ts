import { App, Notice, PluginSettingTab, requireApiVersion, Setting, TextComponent } from "obsidian";
import type { SettingDefinitionEmpty, SettingDefinitionItem, SettingDefinitionRender } from "obsidian";
import type NoteRelayPlugin from "../main";
import { AVATAR_ALLOWED_TYPES, AVATAR_MAX_FILE_BYTES, AVATAR_OUTPUT_SIZE, normalizeAvatar } from "../core/avatar";
import { PLATFORM_IDS, PLATFORM_LABELS } from "../core/platforms";
import type { PlatformId, SocialAccount } from "../types";
import { CustomWechatThemesModal } from "./customWechatThemesModal";
import { ConfirmModal, styleDestructiveButton } from "./uiHelpers";

const ACCOUNT_FIELD_USAGE: Record<PlatformId, { handle: boolean; avatar: boolean; signature: boolean }> = {
  wechat: { handle: false, avatar: false, signature: true },
  toutiao: { handle: false, avatar: false, signature: true },
  rednote: { handle: true, avatar: true, signature: true },
  x: { handle: true, avatar: false, signature: true }
};

type SettingRow = SettingDefinitionEmpty | (Omit<SettingDefinitionRender, "render"> & {
  render: (setting: Setting) => void;
});

type SettingsGroup = { type: "group"; heading: string; items: SettingRow[] };

const PLATFORM_HEADING = "前台平台标签";
const ACCOUNT_HEADING = "自媒体账号";
const PLATFORM_DESCRIPTION = "控制 NoteRelay 预览页顶部显示哪些平台标签，至少保留一个平台。";
const ACCOUNT_DESCRIPTION = "账号仅用于预览署名和复制内容，不保存密码、Cookie 或发布凭据。";

export class NoteRelaySettingTab extends PluginSettingTab {
  private saveTimer?: number;

  constructor(app: App, private readonly plugin: NoteRelayPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const groups: SettingDefinitionItem[] = [
      {
        type: "group",
        heading: PLATFORM_HEADING,
        items: [{ name: "", desc: PLATFORM_DESCRIPTION, searchable: false }, ...this.getPlatformSettings()]
      },
      this.getWechatThemeSettings(),
      {
        type: "group",
        heading: ACCOUNT_HEADING,
        items: [{ name: "", desc: ACCOUNT_DESCRIPTION, searchable: false }]
      }
    ];

    for (const platform of PLATFORM_IDS) {
      const accounts = this.getPlatformAccounts(platform);
      groups.push({
        type: "group",
        heading: `${PLATFORM_LABELS[platform]}账号`,
        items: [this.getAddAccountSetting(platform)]
      });
      for (const account of accounts) {
        groups.push({ type: "group", cls: "noterelay-account-card", items: this.getAccountSettings(account) });
      }
    }

    return [...groups, this.getRednoteSettings(), this.getXSettings()];
  }

  display(): void {
    this.renderLegacySettings();
  }

  hide(): void {
    if (this.cancelDebouncedSave()) void this.plugin.saveSettings();
  }

  private renderLegacySettings(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl).setName(PLATFORM_HEADING).setHeading();
    containerEl.createEl("p", { text: PLATFORM_DESCRIPTION });
    this.renderRows(containerEl, this.getPlatformSettings());

    const wechat = this.getWechatThemeSettings();
    new Setting(containerEl).setName(wechat.heading).setHeading();
    this.renderRows(containerEl, wechat.items);
    containerEl.createEl("p", { text: ACCOUNT_DESCRIPTION });

    new Setting(containerEl).setName(ACCOUNT_HEADING).setHeading();
    for (const platform of PLATFORM_IDS) {
      const section = containerEl.createDiv({ cls: `noterelay-account-section is-${platform}` });
      new Setting(section).setName(`${PLATFORM_LABELS[platform]}账号`).setHeading();
      const accounts = this.getPlatformAccounts(platform);
      if (!accounts.length) section.createEl("p", { cls: "noterelay-account-empty", text: `尚未配置${PLATFORM_LABELS[platform]}账号` });
      for (const account of accounts) {
        const card = section.createDiv({ cls: "noterelay-account-card" });
        this.renderRows(card, this.getAccountSettings(account));
      }
      this.renderRows(section, [this.getAddAccountSetting(platform)]);
    }

    for (const group of [this.getRednoteSettings(), this.getXSettings()]) {
      new Setting(containerEl).setName(group.heading).setHeading();
      this.renderRows(containerEl, group.items);
    }
  }

  private refreshSettings(): void {
    if (requireApiVersion("1.13.0")) this.update();
    else this.renderLegacySettings();
  }

  private renderRows(parent: HTMLElement, rows: SettingRow[]): void {
    for (const row of rows) {
      const setting = new Setting(parent).setName(row.name);
      if (row.desc) setting.setDesc(row.desc);
      row.render?.(setting);
    }
  }

  private getPlatformSettings(): SettingRow[] {
    return PLATFORM_IDS.map((platform) => ({
      name: PLATFORM_LABELS[platform],
      desc: `在预览页显示${PLATFORM_LABELS[platform]}标签`,
      aliases: [`${PLATFORM_LABELS[platform]}平台标签`],
      render: (setting) => {
        setting.addToggle((toggle) => toggle
          .setValue(this.plugin.settings.enabledPlatforms[platform] !== false)
          .onChange(async (value) => {
            const enabledCount = PLATFORM_IDS.filter((id) => this.plugin.settings.enabledPlatforms[id] !== false).length;
            if (!value && enabledCount <= 1) {
              new Notice("至少保留一个平台标签");
              toggle.setValue(true);
              return;
            }
            this.cancelDebouncedSave();
            this.plugin.settings.enabledPlatforms[platform] = value;
            await this.plugin.saveSettings();
          }));
      }
    }));
  }

  private getWechatThemeSettings(): SettingsGroup {
    return {
      type: "group",
      heading: "公众号自定义主题",
      items: [{
        name: "AI 生成主题配置",
        desc: "复制带注释规范的提示词，让 AI 生成纯 JSON；导入后可在公众号主题列表选择，并随账号记忆。",
        aliases: ["公众号自定义主题", "管理自定义主题", "导入主题"],
        render: (setting) => {
          setting.addButton((button) => button.setButtonText("管理自定义主题").setCta().onClick(() => new CustomWechatThemesModal(this.app, this.plugin, () => this.refreshSettings()).open()));
        }
      }]
    };
  }

  private getPlatformAccounts(platform: PlatformId): SocialAccount[] {
    return this.plugin.settings.accounts.filter((account) => account.platform === platform);
  }

  private getAddAccountSetting(platform: PlatformId): SettingRow {
    return {
      name: `添加${PLATFORM_LABELS[platform]}账号`,
      desc: "可以配置多个账号并在预览页切换",
      aliases: [`${PLATFORM_LABELS[platform]}账号`, ACCOUNT_HEADING],
      render: (setting) => {
        setting.addButton((button) => button.setButtonText("添加").setCta().onClick(async () => {
          this.cancelDebouncedSave();
          this.plugin.settings.accounts.push({ id: crypto.randomUUID(), platform, name: "新账号", handle: "", avatarUrl: "", signature: "", variables: {}, enabled: true });
          await this.plugin.saveSettings();
          this.refreshSettings();
        }));
      }
    };
  }

  private getRednoteSettings(): SettingsGroup {
    return {
      type: "group",
      heading: "小红书卡片",
      items: [
        {
          name: "分页标题级别",
          aliases: ["小红书卡片分页"],
          render: (setting) => {
            setting.addDropdown((dropdown) => dropdown
              .addOption("2", "二级标题 ##")
              .addOption("1", "一级标题 #")
              .setValue(String(this.plugin.settings.rednoteSplitHeading))
              .onChange(async (value) => {
                this.cancelDebouncedSave();
                this.plugin.settings.rednoteSplitHeading = value === "1" ? 1 : 2;
                await this.plugin.saveSettings();
              }));
          }
        },
        {
          name: "复制清晰度",
          desc: "1 倍为 0.5× 轻量化导出；推荐 2 倍（1242×1660 高清）；3 倍为 1.5× 超清，会占用更多内存",
          aliases: ["小红书卡片", "导出清晰度"],
          render: (setting) => {
            setting.addSlider((slider) => slider
              .setLimits(1, 3, 1).setValue(this.plugin.settings.rednoteCopyScale)
              .onChange(async (value) => {
                this.cancelDebouncedSave();
                this.plugin.settings.rednoteCopyScale = value;
                await this.plugin.saveSettings();
              }));
          }
        }
      ]
    };
  }

  private getXSettings(): SettingsGroup {
    return {
      type: "group",
      heading: "X 长文",
      items: [{
        name: "复制时包含一级标题",
        desc: "开启后会保留或自动补全笔记一级标题；关闭时会移除正文开头的一级标题，适合标题已在 X 独立标题栏填写的场景。",
        aliases: ["X 长文标题"],
        render: (setting) => {
          setting.addToggle((toggle) => toggle
            .setValue(this.plugin.settings.xIncludeTitle)
            .onChange(async (value) => {
              this.cancelDebouncedSave();
              this.plugin.settings.xIncludeTitle = value;
              await this.plugin.saveSettings();
            }));
        }
      }]
    };
  }

  private getAccountSettings(account: SocialAccount): SettingRow[] {
    const isRednote = account.platform === "rednote";
    const isX = account.platform === "x";
    const fields = ACCOUNT_FIELD_USAGE[account.platform];
    let heading: Setting | undefined;
    const rows: SettingRow[] = [
      {
        name: account.name || "未命名账号",
        desc: account.enabled ? "已启用" : "已停用",
        aliases: [`${PLATFORM_LABELS[account.platform]}账号`],
        render: (setting) => {
          heading = setting;
          this.renderAccountActions(setting, account);
        }
      },
      {
        name: isRednote ? "博主名称" : isX ? "X 昵称" : "账号名称",
        desc: "用于署名和模板变量",
        render: (setting) => {
          setting.addText((text) => text
            .setPlaceholder(isRednote ? "例如：超级猛" : isX ? "例如：NoteRelay" : "账号名称")
            .setValue(account.name)
            .onChange((value) => {
              account.name = value;
              heading?.setName(value || "未命名账号");
              this.scheduleSave();
            }));
        }
      }
    ];
    if (fields.handle) {
      rows.push({
        name: isRednote ? "博主 ID" : "X 用户名 / ID",
        desc: isRednote ? "小红书 ID 为空时不会在卡片中显示" : "显示在 X 预览顶部，建议填写 @ 开头的用户名，例如 @noterelay",
        render: (setting) => {
          setting.addText((text) => text
            .setPlaceholder(isRednote ? "例如：xiaohongshu_888" : "例如：@noterelay")
            .setValue(account.handle)
            .onChange((value) => {
              account.handle = value;
              this.scheduleSave();
            }));
        }
      });
    }
    if (fields.avatar) {
      rows.push({
        name: "头像",
        desc: "用于小红书卡片头像。建议使用 1:1 方图，至少 64×64；本地图片最大 8 MB，上传后自动居中裁剪并压缩为 256×256。",
        aliases: ["选择图片", "上传头像"],
        render: (setting) => this.renderAvatarSetting(setting, account)
      });
    }
    if (fields.signature) {
      rows.push({
        name: isRednote ? "博主简介 / 宣传语" : isX ? "X 个人简介 / 文末签名" : "账号介绍 / 签名",
        render: (setting) => {
          setting.addTextArea((area) => area.setValue(account.signature).setPlaceholder(isRednote ? "显示在卡片底部，例如：专注 AI 效率与创作" : isX ? "例如：关注 AI、效率工具与独立开发；复制 X 长文时显示在末尾" : "复制内容末尾显示的签名").onChange((value) => {
            account.signature = value;
            this.scheduleSave();
          }));
        }
      });
    }
    rows.push({
      name: isX ? "X 自定义变量（环境变量）" : "自定义变量",
      desc: "每行一个“变量名=值”；文章和海报模板中使用 {{变量名}}，未填写时保留原占位符",
      render: (setting) => {
        setting.settingEl.addClass("noterelay-account-variables");
        setting.addTextArea((area) => area
          .setPlaceholder(isX
            ? "栏目=AI 观察\n作者称呼=NoteRelay\n文末引导=关注我，持续分享 AI 实战\n话题=#AI #Obsidian"
            : "栏目=AI 观察\n顶部标签=CLAUDE · AGENTS\n重点=做 Agent 最难的那层，终于有人替你搭了\n话题=#Claude #Agents")
          .setValue(formatVariables(account.variables))
          .onChange((value) => {
            account.variables = parseVariables(value);
            this.scheduleSave();
          }));
      }
    });
    return rows;
  }

  private renderAccountActions(heading: Setting, account: SocialAccount): void {
    heading.addToggle((toggle) => toggle.setValue(account.enabled).setTooltip("是否在预览页显示").onChange(async (value) => {
      this.cancelDebouncedSave();
      account.enabled = value;
      heading.setDesc(value ? "已启用" : "已停用");
      await this.plugin.saveSettings();
    }));
    heading.addButton((button) => styleDestructiveButton(button).setButtonText("删除").onClick(() => {
      new ConfirmModal(
        this.app,
        "删除账号",
        `确定要删除「${account.name || "未命名账号"}」吗？该账号的专属排版记忆也会一并移除。`,
        "删除",
        async () => {
          this.cancelDebouncedSave();
          this.plugin.settings.accounts = this.plugin.settings.accounts.filter((item) => item.id !== account.id);
          delete this.plugin.settings.accountPreferences[account.id];
          if (this.plugin.settings.activeAccountIds[account.platform] === account.id) {
            delete this.plugin.settings.activeAccountIds[account.platform];
          }
          await this.plugin.saveSettings();
          this.refreshSettings();
        }
      ).open();
    }));
  }

  private renderAvatarSetting(setting: Setting, account: SocialAccount): void {
    const preview = setting.controlEl.createEl("img", {
      cls: "noterelay-avatar-preview",
      attr: { alt: "当前头像预览" }
    });
    preview.addEventListener("load", () => preview.removeClass("is-invalid"));
    preview.addEventListener("error", () => preview.addClass("is-invalid"));
    this.updateAvatarPreview(preview, account.avatarUrl);
    const fileInput = setting.controlEl.createEl("input", {
      type: "file",
      attr: { accept: ".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif", hidden: "" }
    });
    const urlInput = new TextComponent(setting.controlEl)
      .setPlaceholder("https://…")
      .setValue(account.avatarUrl)
      .onChange((value) => {
        account.avatarUrl = value;
        this.updateAvatarPreview(preview, value);
        this.scheduleSave();
      });
    setting.addButton((button) => {
      button.setButtonText("选择图片").onClick(() => fileInput.click());
      fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        fileInput.value = "";
        if (!file) return;
        button.setDisabled(true);
        urlInput.setDisabled(true);
        void this.saveAvatar(account, file).then((url) => {
          if (!url) return;
          urlInput.setValue(url);
          this.updateAvatarPreview(preview, url);
        }).finally(() => {
          button.setDisabled(false);
          urlInput.setDisabled(false);
        });
      });
    });
  }

  private updateAvatarPreview(preview: HTMLImageElement, source: string): void {
    const value = source.trim();
    preview.toggleClass("is-visible", Boolean(value));
    preview.toggleClass("is-invalid", false);
    if (value) preview.src = value;
    else preview.removeAttribute("src");
  }

  private async saveAvatar(account: SocialAccount, file: File): Promise<string | undefined> {
    if (!AVATAR_ALLOWED_TYPES.has(file.type)) {
      new Notice("头像格式不支持，请选择 JPG、PNG、WebP 或 GIF 图片");
      return;
    }
    if (file.size > AVATAR_MAX_FILE_BYTES) {
      new Notice("头像文件不能超过 8 MB，请先压缩后再上传");
      return;
    }
    new Notice("正在处理头像…");
    try {
      const url = await normalizeAvatar(file);
      this.cancelDebouncedSave();
      account.avatarUrl = url;
      await this.plugin.saveSettings();
      new Notice(`头像已压缩为 ${AVATAR_OUTPUT_SIZE}×${AVATAR_OUTPUT_SIZE}`);
      return url;
    } catch (error) {
      console.error("NoteRelay avatar processing failed", error);
      new Notice(error instanceof Error ? error.message : "头像处理失败，请更换图片后重试");
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = undefined;
      void this.plugin.saveSettings();
    }, 300);
  }

  private cancelDebouncedSave(): boolean {
    if (this.saveTimer === undefined) return false;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    return true;
  }
}

function formatVariables(variables: Record<string, string> | undefined): string {
  return Object.entries(variables ?? {}).map(([key, value]) => `${key}=${value}`).join("\n");
}

function parseVariables(input: string): Record<string, string> {
  const variables: Record<string, string> = {};
  input.split(/\r?\n/).forEach((line) => {
    const match = line.match(/^\s*([^=：:]+?)\s*(?:=|：|:)\s*(.*?)\s*$/);
    if (!match) return;
    const key = match[1]?.trim();
    const value = match[2]?.trim();
    if (key && value) variables[key] = value;
  });
  return variables;
}
