import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test, { after } from "node:test";
import * as esbuild from "esbuild";

const tempDirs = [];

after(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function importBundled(entry, name) {
  const dir = await mkdtemp(join(tmpdir(), "noterelay-test-"));
  tempDirs.push(dir);
  const outfile = join(dir, `${name}.mjs`);
  await esbuild.build({ entryPoints: [entry], outfile, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  return import(`${pathToFileURL(outfile).href}?test=${Date.now()}`);
}

test("custom WeChat theme prompt includes an annotated template and requires pure JSON output", async () => {
  const { customWechatThemePrompt, CUSTOM_WECHAT_THEME_EXAMPLE, parseCustomWechatTheme, customWechatThemeInfo } = await importBundled("src/platforms/wechat/customTheme.ts", "noterelay-custom-theme");
  const prompt = customWechatThemePrompt();
  assert.match(prompt, /带注释 JSONC 规范模板/);
  assert.match(prompt, /"schemaVersion": 1/);
  assert.match(prompt, /"footer"/);
  assert.match(prompt, /不得改变结构、图标、文案或增删按钮/);
  assert.match(prompt, /不要输出注释、Markdown 代码围栏/);
  const parsed = parseCustomWechatTheme(JSON.stringify(CUSTOM_WECHAT_THEME_EXAMPLE));
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.theme.id, "custom-tech-blue");
  assert.equal(customWechatThemeInfo(parsed.theme).accent, "#2563EB");
  assert.match(customWechatThemeInfo(parsed.theme).underlineCss, /2px solid #BFDBFE/);
  assert.equal(customWechatThemeInfo(parsed.theme).footerCard.borderRadius, 16);
});

test("custom WeChat theme validation blocks unsupported fields, CSS and invalid colors", async () => {
  const { CUSTOM_WECHAT_THEME_EXAMPLE, parseCustomWechatTheme, validCustomWechatThemes } = await importBundled("src/platforms/wechat/customTheme.ts", "noterelay-custom-theme-invalid");
  const withCss = { ...CUSTOM_WECHAT_THEME_EXAMPLE, css: "body { color: red; }" };
  assert.match(parseCustomWechatTheme(JSON.stringify(withCss)).errors.join("\n"), /不支持字段：css/);
  const invalidColor = { ...CUSTOM_WECHAT_THEME_EXAMPLE, colors: { ...CUSTOM_WECHAT_THEME_EXAMPLE.colors, accent: "red" } };
  assert.match(parseCustomWechatTheme(JSON.stringify(invalidColor)).errors.join("\n"), /#RRGGBB/);
  const invalidFooter = { ...CUSTOM_WECHAT_THEME_EXAMPLE, footer: { ...CUSTOM_WECHAT_THEME_EXAMPLE.footer, borderRadius: 99 } };
  assert.match(parseCustomWechatTheme(JSON.stringify(invalidFooter)).errors.join("\n"), /footer/);
  const legacy = { ...CUSTOM_WECHAT_THEME_EXAMPLE };
  delete legacy.footer;
  assert.equal(parseCustomWechatTheme(JSON.stringify(legacy)).theme.footer.borderRadius, 16);
  const storedThemes = [CUSTOM_WECHAT_THEME_EXAMPLE, { ...CUSTOM_WECHAT_THEME_EXAMPLE, css: "invalid but preserved" }];
  assert.equal(validCustomWechatThemes(storedThemes).length, 1);
  assert.equal(storedThemes.length, 2);
  assert.equal(storedThemes[1].css, "invalid but preserved");
  assert.match(parseCustomWechatTheme("// 注释\n{}").errors.join("\n"), /标准 JSON/);
});

test("custom WeChat themes are registered in the theme service and passed to the compatible renderer", async () => {
  const [service, adapter, modal, settings, styles, main] = await Promise.all([
    readFile("src/themes/themeService.ts", "utf8"),
    readFile("src/platforms/wechat/adapter.ts", "utf8"),
    readFile("src/ui/customWechatThemesModal.ts", "utf8"),
    readFile("src/ui/settingsTab.ts", "utf8"),
    readFile("styles.css", "utf8"),
    readFile("src/main.ts", "utf8")
  ]);
  assert.match(service, /validCustomWechatThemes\(settings\.customWechatThemes\)\.map\(customWechatThemeToSocialTheme\)/);
  assert.match(adapter, /themeInfoOverride: customTheme/);
  assert.match(adapter, /bodyLineHeight: customTheme/);
  assert.match(modal, /复制提示词/);
  assert.match(modal, /保存主题/);
  assert.match(modal, /原始 JSON 已保留且不会参与渲染/);
  assert.match(modal, /editingStoredIndex/);
  assert.match(modal, /noterelay-custom-theme-modal-shell/);
  assert.doesNotMatch(main, /customWechatThemes = validThemes/);
  assert.match(settings, /管理自定义主题/);
  assert.match(styles, /max-width: calc\(100vw - 32px\)/);
  assert.match(styles, /overflow-x: hidden/);
  assert.match(styles, /flex-wrap: wrap/);
});

test("custom WeChat typography and palette reach paragraphs, lists and footer without altering prose hex codes", async () => {
  const [renderer, custom] = await Promise.all([
    importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-custom-theme-renderer"),
    importBundled("src/platforms/wechat/customTheme.ts", "noterelay-custom-theme-renderer-config")
  ]);
  const customConfig = {
    ...custom.CUSTOM_WECHAT_THEME_EXAMPLE,
    colors: {
      ...custom.CUSTOM_WECHAT_THEME_EXAMPLE.colors,
      accent: "#27272A",
      title: "#172554"
    },
    typography: { fontPreset: "system", baseFontSize: 18, lineHeight: 2.2 }
  };
  const themeInfo = custom.customWechatThemeInfo(customConfig);
  const rendered = renderer.renderWechatHtml("# 标题\n\n## 小节\n\n正文 ++重点++ 包含色号 #52525B 和 #27272A。\n\n- 列表项\n\n> 引言\n\n```js\nconst a = 1\n```", {
    defaultTheme: "graphite-minimal",
    themeOverride: "graphite-minimal",
    themeInfoOverride: themeInfo,
    bodyFontSize: 18,
    bodyLineHeight: 2.2
  });
  assert.match(rendered.html, /data-wenote-block="paragraph" style="[^"]*font-size:18px;line-height:2\.2/);
  assert.match(rendered.html, /data-wenote-block="list-item"[\s\S]*font-size:18px;[^"]*line-height:2\.2/);
  assert.match(rendered.html, /#172554/);
  assert.match(rendered.html, /#0F172A/);
  assert.match(rendered.html, /#52525B/);
  assert.match(rendered.html, /#27272A/);
  assert.match(rendered.html, /border-radius:16px/);
  assert.match(rendered.html, /THANKS FOR READING/);
});
