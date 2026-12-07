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

test("migrated wenote renderer preserves semantic WeChat output", async () => {
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-renderer");
  const result = renderWechatHtml(`# 标题\n\n> 导语\n\n## 第一部分\n\n正文包含 **重点**。`, {
    defaultTheme: "graphite-minimal",
    themeOverride: "graphite-minimal",
    lastPreviewTheme: "graphite-minimal",
    safeMode: true,
    autoSignature: false
  });

  assert.match(result.html, /data-wenote-block="shell"/);
  assert.match(result.html, /data-wenote-kind="graphite-minimal"/);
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
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-local-image");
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

test("WeChat inline images and captions with encoded local paths resolve properly", async () => {
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-inline-image");
  const result = renderWechatHtml(
    "行内插图 ![内嵌](local-inline.png) 在这里。\n\n![带空格图](<assets/我的 图片.png>)\n图注说明",
    {
      defaultTheme: "moyu-green",
      themeOverride: "moyu-green",
      autoSignature: false,
      resolveImageSrc: (src) => `app://vault/${src}`
    }
  );
  assert.match(result.html, /src="app:\/\/vault\/local-inline\.png"[^>]*data-noterelay-source="local-inline\.png"/);
  assert.match(result.html, /— 图注说明/);
  assert.equal(result.warnings.length, 2);
});

test("NoteRelay exposes every migrated wenote theme", async () => {
  const source = await readFile("src/themes/builtins.ts", "utf8");
  for (const theme of ["moyu-green", "red-white", "graphite-minimal", "zen-whitespace", "moyu-ticket", "olive-journal"]) {
    assert.match(source, new RegExp(`\\"${theme}\\"`));
  }
});

test("article variables replace known values and preserve missing or empty placeholders", async () => {
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-variables");
  const result = renderWechatHtml("# {{栏目名}}\n\n{{账号名称}}是我们的公众号，当前标题 {{标题}}，未设置的是 {{不存在的变量}}，防泄漏 {{toString}}。", {
    defaultTheme: "moyu-green",
    themeOverride: "moyu-green",
    lastPreviewTheme: "moyu-green",
    articleVariables: "栏目名=AI 观察\n账号名称=星塔学术",
    autoSignature: true,
    safeMode: true
  });
  assert.match(result.html, /AI 观察/);
  assert.match(result.html, /星塔学术/);
  assert.match(result.html, /\{\{标题\}\}/);
  assert.match(result.html, /\{\{不存在的变量\}\}/);
  assert.match(result.html, /\{\{toString\}\}/);
  assert.doesNotMatch(result.html, /\{\{栏目名\}\}/);
  assert.doesNotMatch(result.html, /\{\{账号名称\}\}/);
});

test("WeChat inline Markdown protects URLs, inline code and fenced code from syntax corruption", async () => {
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-protection");
  const md = [
    "---",
    "title: 封面标题",
    "---",
    "",
    "# 正文独立一级标题",
    "",
    "看 [文档](https://example.com/my_doc_v1) 和 `foo_bar_baz` 以及 `https://raw.example.com/a_b`。",
    "",
    "> [!tip] 小技巧",
    "> Note: 记得先保存草稿",
    "> 第二行正文",
    "",
    "```bash",
    "if [[ \"$a\" == \"b\" ]]; then",
    "  echo \"****\"",
    "fi",
    "```"
  ].join("\n");

  const result = renderWechatHtml(md, {
    defaultTheme: "moyu-green",
    themeOverride: "moyu-green",
    autoSignature: false,
    safeMode: true
  });

  assert.match(result.html, /href="https:\/\/example\.com\/my_doc_v1"/);
  assert.doesNotMatch(result.html, /<em[^>]*>.*doc.*<\/em>/);
  assert.match(result.html, /foo_bar_baz/);
  assert.match(result.html, /正文独立一级标题/);
  assert.match(result.html, /记得先保存草稿/);
  assert.match(result.html, /\[\[ &quot;\$a&quot; == &quot;b&quot; \]\]/);
  assert.match(result.plainText, /\[\[ "\$a" == "b" \]\]/);
  assert.match(result.html, /\*\*\*\*/);
  assert.match(result.html, /\u00a0\u00a0/);
  assert.doesNotMatch(result.html, /\u3000/);
});

test("six themes render distinct component skeletons", async () => {
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-themes");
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
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-no-toc");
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
  const { renderWechatHtml } = await importBundled("src/platforms/wechat/wenote/wechatRenderer.ts", "noterelay-wechat-quote-no-author");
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
