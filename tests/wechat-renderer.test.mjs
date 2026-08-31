import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import test from "node:test";
import * as esbuild from "esbuild";

test("migrated wenote renderer preserves semantic WeChat output", async () => {
  const bundlePath = ".tmp/noterelay-wechat-renderer.mjs";
  await mkdir(".tmp", { recursive: true });
  await esbuild.build({
    entryPoints: ["src/platforms/wechat/wenote/wechatRenderer.ts"],
    outfile: bundlePath,
    bundle: true,
    platform: "node",
    format: "esm",
    logLevel: "silent"
  });
  const { renderWechatHtml } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  const result = renderWechatHtml(`# 标题\n\n> 导语\n\n## 第一部分\n\n正文包含 **重点**。`, {
    defaultTheme: "graphite-minimal",
    themeOverride: "graphite-minimal",
    lastPreviewTheme: "graphite-minimal",
    safeMode: true,
    autoSignature: false
  });

  assert.match(result.html, /data-wenote-block="shell"/);
  assert.match(result.html, /data-wenote-kind="graphite-minimal"/);
  // The light editorial themes intentionally use a leading quote as the visual
  // header when one is present, matching their reference gallery layouts.
  assert.match(result.html, /data-wenote-block="quote" data-wenote-kind="lead"/);
  assert.match(result.html, /data-wenote-block="section"/);
  assert.match(result.html, /<strong/);
  assert.match(result.plainText, /第一部分/);
});

test("WeChat interaction icons use valid SVG path data", async () => {
  const rendererSource = await readFile("src/platforms/wechat/wenote/wechatRenderer.ts", "utf8");
  assert.doesNotMatch(rendererSource, /8-4 8-11 8-11-8z/);
  assert.match(rendererSource, /M2\.062 12\.348a1 1 0 0 1 0-\.696/);
});

test("WeChat images keep their vault source for portable clipboard output", async () => {
  const bundlePath = ".tmp/noterelay-wechat-local-image.mjs";
  await esbuild.build({ entryPoints: ["src/platforms/wechat/wenote/wechatRenderer.ts"], outfile: bundlePath, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  const { renderWechatHtml } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  const result = renderWechatHtml("![本地示意图](<assets/本地 图片.png>)", {
    defaultTheme: "moyu-green",
    themeOverride: "moyu-green",
    lastPreviewTheme: "moyu-green",
    autoSignature: false,
    resolveImageSrc: () => "app://obsidian.md/resource.png"
  });
  assert.match(result.html, /src="app:\/\/obsidian\.md\/resource\.png"/);
  assert.match(result.html, /data-noterelay-source="assets\/%E6%9C%AC%E5%9C%B0%20%E5%9B%BE%E7%89%87\.png"/);
});

test("NoteRelay exposes every migrated wenote theme", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile("src/themes/builtins.ts", "utf8"));
  for (const theme of ["moyu-green", "red-white", "graphite-minimal", "zen-whitespace", "moyu-ticket", "olive-journal"]) {
    assert.match(source, new RegExp(`\\"${theme}\\"`));
  }
});

test("article variables replace known values and preserve missing placeholders", async () => {
  const bundlePath = ".tmp/noterelay-wechat-variables.mjs";
  await esbuild.build({ entryPoints: ["src/platforms/wechat/wenote/wechatRenderer.ts"], outfile: bundlePath, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  const { renderWechatHtml } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  const result = renderWechatHtml("# {{栏目名}}\n\n账号是 {{账号名称}}，未设置的是 {{不存在的变量}}。", {
    defaultTheme: "moyu-green",
    themeOverride: "moyu-green",
    lastPreviewTheme: "moyu-green",
    articleVariables: "栏目名=AI 观察\n账号名称=星塔学术",
    autoSignature: true,
    safeMode: true
  });
  assert.match(result.html, /AI 观察/);
  assert.match(result.html, /星塔学术/);
  assert.match(result.html, /\{\{不存在的变量\}\}/);
  assert.doesNotMatch(result.html, /\{\{栏目名\}\}/);
});

test("six themes render distinct component skeletons", async () => {
  const bundlePath = ".tmp/noterelay-wechat-themes.mjs";
  await esbuild.build({ entryPoints: ["src/platforms/wechat/wenote/wechatRenderer.ts"], outfile: bundlePath, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  const { renderWechatHtml } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  const expectedKinds = {
    "moyu-green": "magazine",
    "red-white": "red-editorial",
    "graphite-minimal": "graphite",
    "zen-whitespace": "zen",
    "moyu-ticket": "ticket",
    "olive-journal": "olive"
  };
  for (const [theme, kind] of Object.entries(expectedKinds)) {
    const result = renderWechatHtml("---\ntitle: 主题测试\nsubtitle: 结构应该不同\n---\n\n## 第一章\n\n正文。", {
      defaultTheme: theme,
      themeOverride: theme,
      lastPreviewTheme: theme,
      autoSignature: true,
      safeMode: true
    });
    assert.match(result.html, new RegExp(`data-wenote-kind=\\"${kind}\\"`));
  }
});

test("built-in themes do not inject automatic directory cards or generic English section labels", async () => {
  const bundlePath = ".tmp/noterelay-wechat-no-toc.mjs";
  await esbuild.build({ entryPoints: ["src/platforms/wechat/wenote/wechatRenderer.ts"], outfile: bundlePath, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  const { renderWechatHtml } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  for (const theme of ["moyu-green", "red-white", "graphite-minimal", "zen-whitespace", "moyu-ticket", "olive-journal"]) {
    const result = renderWechatHtml("# 标题\n\n> 开篇引言\n\n## 第一章\n\n正文。\n\n## 第二章\n\n正文。", {
      defaultTheme: theme,
      themeOverride: theme,
      lastPreviewTheme: theme,
      autoSignature: false,
      safeMode: true
    });
    assert.doesNotMatch(result.html, /data-wenote-block="toc"/);
    assert.doesNotMatch(result.html, />SECTION</);
    assert.doesNotMatch(result.html, />QUOTE</);
  }
});

test("leading Markdown quotes emphasize content without injecting an account signature", async () => {
  const bundlePath = ".tmp/noterelay-wechat-quote-no-author.mjs";
  await esbuild.build({ entryPoints: ["src/platforms/wechat/wenote/wechatRenderer.ts"], outfile: bundlePath, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  const { renderWechatHtml } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  for (const theme of ["moyu-green", "red-white", "graphite-minimal", "zen-whitespace", "moyu-ticket", "olive-journal"]) {
    const result = renderWechatHtml("> Agent = Model + Harness\n\n正文。", {
      defaultTheme: theme,
      themeOverride: theme,
      lastPreviewTheme: theme,
      authorName: "超级猛",
      autoSignature: false,
      safeMode: true
    });
    assert.match(result.html, /data-wenote-block="quote" data-wenote-kind="lead"/);
    assert.match(result.plainText, /Agent = Model \+ Harness/);
    assert.doesNotMatch(result.html, /超级猛|作者名/);
  }
});
