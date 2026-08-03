import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import test from "node:test";
import * as esbuild from "esbuild";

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
  assert.match(styles, /is-template-default \.red-preview-footer \{ bottom: 14px/);
  assert.match(styles, /\.noterelay-rednote-card\.is-measuring/);
  assert.match(adapter, /applyContentSafeHeight/);
  assert.match(adapter, /footerSafeHeight/);
  assert.match(adapter, /footer\.scrollWidth > footer\.clientWidth/);
  assert.match(styles, /\.red-preview-footer\.is-wrapping/);
});

test("rednote DOM pagination preserves semantic elements while splitting oversized content", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile("src/platforms/rednote/domPaginate.ts", "utf8"));
  for (const behavior of ["scrollHeight", "getBoundingClientRect", "document.createRange", "range.cloneContents", "findSafeTextBoundary"]) {
    assert.match(source, new RegExp(behavior.replace(".", "\\.")));
  }
  assert.match(source, /cloneNode\(false\)/);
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
  assert.doesNotMatch(source, /自定义主题|导入主题 JSON|新建主题|编辑 JSON/);
  assert.match(source, /chooseAvatar/);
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
