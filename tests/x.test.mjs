import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test, { after } from "node:test";
import * as esbuild from "esbuild";

const tempDirs = [];

after(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

const obsidianStubPlugin = {
  name: "obsidian-stub",
  setup(build) {
    build.onResolve({ filter: /^obsidian$/ }, () => ({ path: "obsidian", namespace: "stub" }));
    build.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
      contents: "export function sanitizeHTMLToDom() { return null; }",
      loader: "js"
    }));
  }
};

async function importBundled(entry, name) {
  const dir = await mkdtemp(join(tmpdir(), "noterelay-test-"));
  tempDirs.push(dir);
  const outfile = join(dir, `${name}.mjs`);
  await esbuild.build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: "node",
    format: "esm",
    plugins: [obsidianStubPlugin],
    logLevel: "silent"
  });
  return import(`${pathToFileURL(outfile).href}?test=${Date.now()}`);
}

test("X prepareXMarkdown handles leading blank lines after frontmatter and includeTitle toggle", async () => {
  const { prepareXMarkdown } = await importBundled("src/platforms/x/adapter.ts", "x-adapter-title");
  const { normalizeObsidianMarkdown } = await importBundled("src/core/markdown.ts", "x-core-md");

  const raw = "---\ntitle: NoteRelay 示例\n---\n\n# 一篇笔记，四个平台\n\n正文。";
  const normalized = normalizeObsidianMarkdown(raw);

  const withTitle = prepareXMarkdown(normalized, "NoteRelay 示例", true);
  assert.equal(withTitle, "# 一篇笔记，四个平台\n\n正文。");
  assert.equal((withTitle.match(/^# /gm) ?? []).length, 1);

  const withoutTitle = prepareXMarkdown(normalized, "NoteRelay 示例", false);
  assert.equal(withoutTitle, "正文。");

  const addedTitle = prepareXMarkdown("\n\n无标题正文。", "自动标题", true);
  assert.equal(addedTitle, "# 自动标题\n\n无标题正文。");
});

test("X collectXMedia handles spaced paths, video classification and ignores code blocks", async () => {
  const { collectXMedia } = await importBundled("src/platforms/x/adapter.ts", "x-adapter-media");
  const { normalizeObsidianMarkdown } = await importBundled("src/core/markdown.ts", "x-core-md-2");

  const markdown = normalizeObsidianMarkdown([
    "![[images/本地 图片 (1).png|示意图]]",
    "![[clip.mp4]]",
    "![动图](demo.gif)",
    "参考推文：https://x.com/user/status/1234567890",
    "视频直链：https://cdn.example.com/demo.mp4?token=1",
    "",
    "```md",
    "![忽略图片](ignored.png)",
    "https://x.com/ignored/status/999",
    "```",
    "",
    "行内代码 `https://x.com/inline/status/111` 应忽略。"
  ].join("\n"));

  const items = collectXMedia(markdown);
  assert.deepEqual(items, [
    { type: "图片", label: "示意图", source: "images/本地 图片 (1).png" },
    { type: "视频", label: "clip.mp4", source: "clip.mp4" },
    { type: "GIF", label: "动图", source: "demo.gif" },
    { type: "X 帖子", label: "嵌入帖子", source: "https://x.com/user/status/1234567890" },
    { type: "视频", label: "视频", source: "https://cdn.example.com/demo.mp4?token=1" }
  ]);
});
