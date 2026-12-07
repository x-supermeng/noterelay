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

test("shared account variables serve every social platform and preserve missing values", async () => {
  const { replaceAccountVariables } = await importBundled("src/core/accountVariables.ts", "account-variables");
  const account = { name: "NoteRelay", handle: "@noterelay", signature: "专注内容创作", avatarUrl: "avatar.webp", variables: { 栏目: "AI 观察", 空值: "   " } };
  assert.equal(
    replaceAccountVariables("{{账号名称}}｜{{博主ID}}｜{{简介}}｜{{avatar}}｜{{栏目}}｜{{空值}}｜{{未配置}}｜{{toString}}", account),
    "NoteRelay｜@noterelay｜专注内容创作｜avatar.webp｜AI 观察｜{{空值}}｜{{未配置}}｜{{toString}}"
  );
});

test("Obsidian image embeds with local paths remain valid Markdown images and protect code blocks", async () => {
  const { normalizeObsidianMarkdown, parseNote } = await importBundled("src/core/markdown.ts", "markdown");
  assert.equal(
    normalizeObsidianMarkdown("![[images/本地 图片 (1).png|示意图]]"),
    "![示意图](<images/本地 图片 (1).png>)"
  );
  assert.equal(
    normalizeObsidianMarkdown("![[封面.png]]"),
    "![封面.png](封面.png)"
  );
  assert.equal(
    normalizeObsidianMarkdown("[[目录/笔记 名|打开笔记]] 和 [[另一篇 笔记]]"),
    "[打开笔记](<目录/笔记 名>) 和 [另一篇 笔记](<另一篇 笔记>)"
  );

  const crlfWithCode = "---\r\ntitle: 测试\r\n---\r\n\r\n```bash\nif [[ \"$a\" == \"b\" ]]; then\n  # 代码注释不是标题\n  echo ok\nfi\n```\n\n行内代码 `[[raw]]` 不变。\n\n# 真正标题\n\n正文。";
  const normalized = normalizeObsidianMarkdown(crlfWithCode);
  assert.doesNotMatch(normalized, /title: 测试/);
  assert.match(normalized, /if \[\[ "\$a" == "b" \]\]; then/);
  assert.match(normalized, /`\[\[raw\]\]`/);

  const emptyFrontmatter = "---\r\n---\r\n正文保留";
  assert.equal(normalizeObsidianMarkdown(emptyFrontmatter), "正文保留");

  const originalDomParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(html) {
      return { body: { textContent: html.replace(/<[^>]+>/g, "") } };
    }
  };
  try {
    const parsed = parseNote(crlfWithCode, "兜底标题");
    assert.equal(parsed.title, "真正标题");
  } finally {
    globalThis.DOMParser = originalDomParser;
  }
});

test("removed settings features leave no runtime implementation behind", async () => {
  const [types, defaults, themeService, clipboard, presets] = await Promise.all([
    readFile("src/types.ts", "utf8"), readFile("src/defaults.ts", "utf8"), readFile("src/themes/themeService.ts", "utf8"),
    readFile("src/core/clipboard.ts", "utf8"), readFile("src/platforms/rednote/presets.ts", "utf8")
  ]);
  const source = [types, defaults, themeService, clipboard, presets].join("\n");
  assert.doesNotMatch(source, /customThemes|validateTheme|rednoteImageSize|RednoteImageSizeId|copyText/);
  assert.match(presets, /REDNOTE_IMAGE_SIZE/);
});

test("about modal includes WeChat sponsorship and the supporters list", async () => {
  const [modal, styles] = await Promise.all([
    readFile("src/ui/infoModals.ts", "utf8"),
    readFile("styles.css", "utf8")
  ]);
  assert.match(modal, /微信打赏/);
  assert.match(modal, /assets\/wechat-sponsor-qr\.png/);
  assert.match(modal, /wechatSponsorQrDataUrl/);
  assert.doesNotMatch(modal, /raw\.githubusercontent\.com/);
  assert.match(modal, /docs\/Support\.zh-CN\.md/);
  assert.match(modal, /noopener noreferrer/);
  assert.doesNotMatch(modal, /ko-fi/i);
  assert.match(styles, /is-sponsor/);
});
