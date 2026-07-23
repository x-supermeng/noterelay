import { copyRichHtml } from "../../core/clipboard";
import type { RenderContext } from "../../types";
import type { PlatformAdapter } from "../platform";
import { inlineCustomCss } from "./wenote/cssInliner";
import { isBuiltInTheme } from "./wenote/themeCss";
import type { BuiltInTheme, RenderResult } from "./wenote/types";
import { renderWechatHtml } from "./wenote/wechatRenderer";

export class WechatAdapter implements PlatformAdapter {
  id = "wechat" as const;
  label = "公众号";

  render(context: RenderContext): HTMLElement {
    const result = renderWenote(context);
    const root = document.createElement("article");
    root.className = "noterelay-wechat noterelay-themed";
    if (result.warnings.length) {
      const warning = document.createElement("aside");
      warning.className = "noterelay-wechat-warning";
      warning.textContent = "文章包含本地图片，复制到公众号后请检查图片是否完整显示。";
      root.appendChild(warning);
    }
    const preview = document.createElement("div");
    preview.className = "noterelay-wechat-preview";
    preview.innerHTML = result.html;
    root.appendChild(preview);
    appendPreviewCss(root, context.theme.customCss);
    return root;
  }

  async copy(context: RenderContext): Promise<string> {
    const result = renderWenote(context);
    const wrapped = `<article class="noterelay-themed">${result.html}</article>`;
    const html = inlineCustomCss(wrapped, context.theme.customCss, { safeMode: true, stripInternalAttrs: true });
    await copyRichHtml(html, result.plainText);
    return result.warnings.length ? "公众号文章已复制；请在编辑器中检查本地图片" : "公众号文章已复制";
  }
}

function renderWenote(context: RenderContext): RenderResult {
  const theme = resolveWenoteTheme(context.theme.id);
  const articleVariables = serializeAccountVariables(context);
  return renderWechatHtml(context.note.source, {
    defaultTheme: theme,
    lastPreviewTheme: theme,
    themeOverride: theme,
    accentColor: context.theme.tokens.accent,
    contentWidth: context.theme.tokens.contentWidth,
    authorName: context.account?.name ?? "",
    authorBio: context.account?.signature ?? "",
    articleVariables,
    autoSignature: true,
    autoKeywordUnderline: true,
    customCss: context.theme.customCss,
    useCustomCss: Boolean(context.theme.customCss.trim()),
    safeMode: true,
    resolveImageSrc: context.resolveImageSrc
  });
}

function serializeAccountVariables(context: RenderContext): string {
  const account = context.account;
  const entries: Array<[string, string | undefined]> = [
    ["账号名称", account?.name],
    ["accountName", account?.name],
    ["作者名", account?.name],
    ["账号介绍", account?.signature],
    ["accountBio", account?.signature],
    ["简介", account?.signature],
    ["账号ID", account?.handle],
    ["handle", account?.handle],
    ["账号头像", account?.avatarUrl],
    ["avatar", account?.avatarUrl],
    ...Object.entries(account?.variables ?? {})
  ];
  return entries
    .filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

function resolveWenoteTheme(themeId: string): BuiltInTheme {
  return isBuiltInTheme(themeId) ? themeId : "moyu-green";
}

function appendPreviewCss(root: HTMLElement, css: string): void {
  if (!css.trim()) return;
  const style = document.createElement("style");
  style.textContent = css;
  root.appendChild(style);
}
