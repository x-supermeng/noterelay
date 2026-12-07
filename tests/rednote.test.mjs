import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import test from "node:test";
import * as esbuild from "esbuild";

test("rednote themes provide readable text and an independently reusable visual preset", async () => {
  const bundle = await esbuild.build({
    stdin: {
      contents: 'export * from "./src/platforms/rednote/theme"; export * from "./src/themes/themeService"; export { DEFAULT_SETTINGS } from "./src/defaults";',
      resolveDir: process.cwd()
    },
    bundle: true, format: "esm", write: false
  });
  const { contrastRatio, DEFAULT_SETTINGS, draftRednoteTheme, listThemes, migrateRednoteTypography, parseCustomRednoteTheme, rednoteLowContrastColors, resolveTheme } =
    await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);
  const settings = structuredClone(DEFAULT_SETTINGS);
  const themes = listThemes(settings, "rednote");
  assert.equal(themes.length, 11);
  const backgroundUnderImage = (background, imageChannel) => {
    const opacity = settings.rednoteBackgroundOpacity;
    return "#" + [1, 3, 5].map((index) => {
      const channel = parseInt(background.slice(index, index + 2), 16);
      return Math.round(channel * (1 - opacity) + imageChannel * opacity).toString(16).padStart(2, "0");
    }).join("");
  };
  for (const { name, tokens } of themes) {
    const surfaces = [
      tokens.background, tokens.surface, tokens.code, tokens.quoteBackground,
      backgroundUnderImage(tokens.background, 0), backgroundUnderImage(tokens.background, 255)
    ];
    for (const background of surfaces.filter(Boolean)) {
      for (const color of [tokens.text, tokens.title, tokens.muted, tokens.accent]) {
        assert.ok(contrastRatio(color, background) >= 4.5, `${name} ${color} on ${background}`);
      }
    }
  }
  assert.ok(new Set(themes.map(({ tokens }) => tokens.fontFamily)).size > 1);
  assert.ok(new Set(themes.map(({ tokens }) => tokens.baseFontSize)).size > 1);
  assert.ok(themes.some(({ tokens }) => tokens.rednoteImage.borderWidth > 0));

  const base = themes.find(({ id }) => id === "minimal");
  const draft = draftRednoteTheme(base);
  draft.name = "自定义主题";
  draft.fontSize = 21;
  draft.image = { borderColor: "#556677", borderWidth: 3, radius: 12 };
  settings.customRednoteThemes = [draft, { ...draft, fontSize: 70 }];
  settings.activeThemeIds.rednote = draft.id;
  assert.equal(listThemes(settings, "rednote").length, 12);
  assert.equal(resolveTheme(settings, "rednote").tokens.baseFontSize, 21);
  assert.deepEqual(resolveTheme(settings, "rednote").tokens.rednoteImage, draft.image);
  assert.equal(parseCustomRednoteTheme({ ...draft, image: { ...draft.image, radius: -1 } }), undefined);
  assert.deepEqual(rednoteLowContrastColors({ ...draft.colors, text: draft.colors.background }), ["正文"]);

  settings.rednoteFontFamily = themes[0].tokens.fontFamily;
  settings.rednoteFontSize = 16;
  settings.accountPreferences = { first: { rednoteFontFamily: base.tokens.fontFamily, rednoteFontSize: 20 } };
  migrateRednoteTypography(settings);
  assert.equal(settings.rednoteFontFamily, "");
  assert.equal(settings.rednoteFontSize, 0);
  assert.equal(settings.accountPreferences.first.rednoteFontFamily, base.tokens.fontFamily);
  assert.equal(settings.accountPreferences.first.rednoteFontSize, 20);
});

test("rednote pagination follows standard ATX headings and ignores fenced code", async () => {
  const bundlePath = ".tmp/noterelay-rednote-pagination.mjs";
  await esbuild.build({ entryPoints: ["src/platforms/rednote/paginate.ts"], outfile: bundlePath, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  const { paginateByCapacity, splitByHeading } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  const markdown = "开场\n\n  ## 第一页\n正文\n\n```md\n## 不是分页标题\n```\n\n### 也不是二级标题\n\n## 第二页\n结尾";
  const pages = splitByHeading(markdown, 2);
  assert.equal(pages.length, 3);
  assert.match(pages[1], /不是分页标题/);
  assert.match(pages[2], /第二页/);
  const rulePages = splitByHeading("## 标题\n第一屏\n\n---\n\n第二屏", 2);
  assert.equal(rulePages.length, 2);
  assert.match(rulePages[1], /^## 标题/);
  const titleFollowedBySection = splitByHeading("# 文章标题\n\n## 第一部分\n正文", 2);
  assert.equal(titleFollowedBySection.length, 1);
  assert.match(titleFollowedBySection[0], /^# 文章标题\n\n## 第一部分/);
  const titleWithIntro = splitByHeading("# 文章标题\n\n这是一段导语。\n\n## 第一部分\n正文", 2);
  assert.equal(titleWithIntro.length, 2);
  assert.match(titleWithIntro[0], /这是一段导语/);
  assert.match(titleWithIntro[1], /^## 第一部分/);
  const longText = Array.from({ length: 30 }, (_, index) => `这是第 ${index + 1} 段用于验证自动续页的较长正文内容，不能被页脚遮挡。`).join("\n\n");
  const capacityPages = paginateByCapacity([`## 自动分页\n\n${longText}`], 16, .75, "default");
  assert.ok(capacityPages.length > 1);
  assert.match(capacityPages[1], /^## 自动分页（续）/);
  const squarePages = paginateByCapacity([`## 正方形分页\n\n${longText}`], 16, 1, "default");
  assert.ok(squarePages.length > capacityPages.length);
});

test("rednote page exposes the requested controls and uses fixed 3:4 HD output", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile("src/ui/noteRelayView.ts", "utf8"));
  for (const label of ["账号", "模板", "主题", "字体", "字号", "背景", "下载当前页", "导出全部页"]) assert.match(source, new RegExp(label));
  assert.doesNotMatch(source, /selectControl\("图片尺寸"/);
  const themes = await import("node:fs/promises").then(({ readFile }) => readFile("src/themes/builtins.ts", "utf8"));
  const upstreamThemes = await import("node:fs/promises").then(({ readFile }) => readFile("src/platforms/rednote/noteToRedThemes.ts", "utf8"));
  for (const id of ["default", "minimal", "warm", "elegant", "forest", "ocean", "sakura", "starry", "metal", "cyber", "yueling"]) assert.match(upstreamThemes, new RegExp(`id: \\"${id}\\"`));
  assert.doesNotMatch(upstreamThemes, /vendor-(?:apple|claude|notion|stripe|linear|vercel|nvidia|ibm)/);
  assert.match(upstreamThemes, /quoteBackground: preset\.quoteBackground/);
  const adapter = await import("node:fs/promises").then(({ readFile }) => readFile("src/platforms/rednote/adapter.ts", "utf8"));
  assert.doesNotMatch(adapter, /red-card-background-overlay/);
  assert.match(adapter, /red-notes-author/);
  const styles = await import("node:fs/promises").then(({ readFile }) => readFile("styles.css", "utf8"));
  assert.match(styles, /red-preview-header.*background-color: transparent/);
  assert.match(styles, /red-notes-bar::before.*content: none/);
  assert.match(styles, /red-notes-footer.*bottom: 12px/);
  assert.match(adapter, /imagePlaceholder: TRANSPARENT_PIXEL/);
  assert.match(adapter, /inlineImagesForExport/);
  assert.match(adapter, /data-noterelay-source/);
  assert.match(adapter, /contentOverflows/);
  assert.match(adapter, /compactTableToFit/);
  assert.match(adapter, /hasOnlySectionHeadingsBefore/);
  assert.match(adapter, /layoutBalanced/);
  assert.match(adapter, /is-overflow-fallback/);
  assert.match(adapter, /attachImageControls/);
  assert.match(adapter, /data-noterelay-image-key/);
  assert.match(adapter, /onRednoteImageWidthChange/);
  assert.match(adapter, /onRednoteImageRadiusChange/);
  assert.match(adapter, /applyImageRadius/);
  assert.match(adapter, /revealImage/);
  assert.match(adapter, /effectiveImageWidth/);
  assert.match(adapter, /自适应 ·/);
  assert.match(adapter, /实际 \$\{displayedActual\}%/);
  assert.match(adapter, /measuredWidths/);
  assert.match(adapter, /image\.addEventListener\("load", scheduleWidthStatus/);
  assert.match(adapter, /requestAnimationFrame\(\(\) => window\.requestAnimationFrame\(updateWidthStatus\)\)/);
  assert.match(adapter, /this\.revealImage\(root, initialImageKey\)/);
  assert.match(adapter, /noterelay-rednote-layout/);
  const widthPreview = adapter.match(/const previewWidth = \(width\?: number\) => \{[\s\S]*?^    \};/m)?.[0] ?? "";
  assert.match(widthPreview, /value\.textContent = width === undefined \? "自适应" : `\$\{width\}%`/);
  assert.doesNotMatch(widthPreview, /scheduleWidthStatus/);
  assert.match(adapter, /save\.then\(scheduleWidthStatus, scheduleWidthStatus\)/);
  assert.match(adapter, /document\.fonts\?\.ready/);
  assert.match(adapter, /waitForImages\(root\)/);
  assert.doesNotMatch(adapter, /paginateByCapacity\(/);
  assert.match(source, /resolveImageDataUrl/);
  assert.match(source, /requestUrl\(\{ url: decoded/);
  assert.match(adapter, /closest\("\.red-user-avatar"\)/);
  assert.match(adapter, /REDNOTE_IMAGE_SIZE/);
  assert.match(adapter, /zipSync\(files/);
  assert.doesNotMatch(adapter, /JSZip/);
  assert.match(adapter, /全部页面\.zip/);
  assert.match(adapter, /replaceAccountVariables/);
  assert.doesNotMatch(adapter, /red-poster/);
  const main = await import("node:fs/promises").then(({ readFile }) => readFile("src/main.ts", "utf8"));
  assert.match(main, /\["default", "notes"\]/);
  assert.match(main, /rednoteSplitHeading !== 1 && this\.settings\.rednoteSplitHeading !== 2/);
  assert.match(main, /this\.settings\.rednoteSplitHeading = 2/);
  const defaults = await import("node:fs/promises").then(({ readFile }) => readFile("src/defaults.ts", "utf8"));
  assert.match(defaults, /rednoteSplitHeading: 2/);
  assert.match(defaults, /rednoteImageWidths: \{\}/);
  assert.match(defaults, /rednoteImageRadii: \{\}/);
  assert.match(styles, /is-template-default \.red-preview-footer \{ bottom: 14px/);
  assert.match(styles, /th,\.noterelay-card-content td.*vertical-align: middle/);
  assert.match(styles, /\.noterelay-card-content h1 \+ h2 \{ margin-top: \.65em; \}/);
  assert.match(styles, /\.noterelay-rednote-card\.is-measuring/);
  assert.match(adapter, /applyContentSafeHeight/);
  assert.match(adapter, /footerSafeHeight/);
  assert.match(adapter, /footer\.scrollWidth > footer\.clientWidth/);
  assert.match(styles, /\.red-preview-footer\.is-wrapping/);
  assert.match(styles, /\.noterelay-image-controls/);
  assert.match(styles, /img\.has-custom-size/);
  assert.match(styles, /border-radius: var\(--nr-image-radius,0\)/);
  assert.match(styles, /is-template-default \.red-preview-content \{ padding-bottom: 22px/);
  assert.match(styles, /is-template-notes \.red-preview-content \{ padding-bottom: 16px/);
});

test("rednote DOM pagination preserves semantic elements while splitting oversized content", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile("src/platforms/rednote/domPaginate.ts", "utf8"));
  for (const behavior of ["scrollHeight", "getBoundingClientRect", "document.createRange", "range.cloneContents", "findSafeTextBoundary"]) {
    assert.match(source, new RegExp(behavior.replace(".", "\\.")));
  }
  assert.match(source, /cloneNode\(false\)/);
  assert.match(source, /splitTableToFit/);
  assert.match(source, /tableBodyRows/);
  assert.match(source, /compactTableToFit/);
  assert.match(source, /forceFirstItem/);
  assert.match(source, /is-forced-row/);
  assert.match(source, /splitListToFit/);
  assert.match(source, /canSplitByText/);
  assert.match(source, /leadingHeadingCount/);
  assert.match(source, /first\.tagName === "H1" && children\[1\]\?\.tagName === "H2" \? 2 : 1/);
  assert.doesNotMatch(source, /canSplitByText[\\s\\S]*TABLE/);
  const styles = await import("node:fs/promises").then(({ readFile }) => readFile("styles.css", "utf8"));
  assert.match(styles, /\.noterelay-card-content table.*table-layout: fixed/);
  assert.match(styles, /table\.is-compact/);
  assert.match(styles, /table\.is-dense/);
});

test("settings expose only account fields used by each platform and preview rednote avatars", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile("src/ui/settingsTab.ts", "utf8"));
  const styles = await import("node:fs/promises").then(({ readFile }) => readFile("styles.css", "utf8"));
  for (const label of ["博主名称", "博主 ID", "头像", "博主简介 / 宣传语", "自定义变量"]) assert.match(source, new RegExp(label));
  for (const label of ["X 昵称", "X 用户名 / ID", "X 个人简介 / 文末签名", "X 自定义变量（环境变量）"]) assert.match(source, new RegExp(label));
  assert.doesNotMatch(source, /X 头像|账号 ID/);
  assert.match(source, /wechat: \{ handle: false, avatar: false, signature: true \}/);
  assert.match(source, /rednote: \{ handle: true, avatar: true, signature: true \}/);
  assert.match(source, /x: \{ handle: true, avatar: false, signature: true \}/);
  assert.match(source, /公众号自定义主题/);
  assert.match(source, /setting\.controlEl\.createEl\("input",\s*\{\s*type: "file"/);
  assert.match(source, /setButtonText\("选择图片"\)\.onClick\(\(\) => fileInput\.click\(\)\)/);
  assert.match(source, /fileInput\.addEventListener\("change"/);
  const avatar = await import("node:fs/promises").then(({ readFile }) => readFile("src/core/avatar.ts", "utf8"));
  assert.match(avatar, /AVATAR_MAX_FILE_BYTES = 8 \* 1024 \* 1024/);
  assert.match(source, /normalizeAvatar/);
  assert.match(source, /256×256/);
  assert.match(source, /updateAvatarPreview/);
  assert.match(styles, /noterelay-avatar-preview.*width: 36px.*height: 36px/);
  assert.match(styles, /noterelay-account-variables textarea.*min-height: 190px/);
  const wechat = await import("node:fs/promises").then(({ readFile }) => readFile("src/platforms/wechat/adapter.ts", "utf8"));
  assert.doesNotMatch(wechat, /\["账号ID"|account\?\.avatarUrl/);
});
