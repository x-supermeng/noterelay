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

class MiniNode {
  constructor(tag, children = []) {
    this.tag = tag.toUpperCase();
    this.children = children;
    this.parent = null;
    for (const child of this.children) {
      if (child instanceof MiniNode) child.parent = this;
    }
  }
  get textContent() {
    return this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  cloneNode(deep) {
    return new MiniNode(this.tag, deep ? this.children.map((c) => (typeof c === "string" ? c : c.cloneNode(true))) : []);
  }
  append(text) {
    this.children.push(String(text));
  }
  replaceWith(text) {
    if (!this.parent) return;
    const index = this.parent.children.indexOf(this);
    if (index >= 0) this.parent.children.splice(index, 1, String(text));
  }
  querySelectorAll(selector) {
    const tags = new Set(selector.split(",").map((s) => s.trim().toUpperCase()));
    const matches = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (child instanceof MiniNode) {
          if (tags.has(child.tag)) matches.push(child);
          visit(child);
        }
      }
    };
    visit(this);
    return matches;
  }
}

test("toutiao is placed between WeChat and Rednote with account-only controls", async () => {
  const [platforms, defaults, themes, settings, view, styles] = await Promise.all([
    readFile("src/core/platforms.ts", "utf8"),
    readFile("src/defaults.ts", "utf8"),
    readFile("src/themes/builtins.ts", "utf8"),
    readFile("src/ui/settingsTab.ts", "utf8"),
    readFile("src/ui/noteRelayView.ts", "utf8"),
    readFile("styles.css", "utf8")
  ]);
  assert.match(platforms, /\["wechat", "toutiao", "rednote", "x"\]/);
  assert.match(platforms, /toutiao: "头条号"/);
  assert.match(defaults, /toutiao: "toutiao-native"/);
  assert.match(themes, /id: "toutiao-native"/);
  assert.match(themes, /platforms: \["toutiao"\]/);
  assert.match(themes, /platforms: \["wechat"\]/);
  assert.doesNotMatch(themes, /platforms: \["wechat", "toutiao"\]/);
  assert.match(settings, /toutiao: \{ handle: false, avatar: false, signature: true \}/);
  assert.match(view, /toutiao: new ToutiaoAdapter\(\)/);
  assert.match(view, /platform === "toutiao"\) configuration\.addClass\("is-single"\)/);
  assert.match(view, /else this\.renderThemeControl\(configuration, platform,/);
  assert.match(view, /一键复制头条号文章/);
  assert.match(styles, /is-toutiao.*#f04142/);
  assert.match(styles, /repeat\(var\(--noterelay-platform-count, 4\), 1fr\)/);
});

test("toutiao renderer follows the structural ProseMirror-friendly rendering model", async () => {
  const source = await readFile("src/platforms/toutiao/adapter.ts", "utf8");
  for (const behavior of ["normalizeTaskLists", "normalizeCodeBlocks", "pre > code", "☑", "☐", "blockquote", "borderCollapse", "inlineLocalImages", "tt-signature"]) {
    assert.match(source, new RegExp(behavior));
  }
  assert.match(source, /fontSize: "17px"/);
  assert.match(source, /lineHeight: "1\.75"/);
  assert.match(source, /copyRichHtml/);
  assert.doesNotMatch(source, /publish\s*\(|mp\.toutiao\.com|Cookie|webview/i);
});

test("toutiao plain-text fallback preserves code block line breaks and table column separators", async () => {
  const dir = await mkdtemp(join(tmpdir(), "noterelay-test-"));
  tempDirs.push(dir);
  const bundlePath = join(dir, "toutiao-adapter.mjs");
  await esbuild.build({
    entryPoints: ["src/platforms/toutiao/adapter.ts"],
    outfile: bundlePath,
    bundle: true,
    platform: "node",
    format: "esm",
    plugins: [obsidianStubPlugin],
    logLevel: "silent"
  });
  const { toutiaoHtmlToPlainText } = await import(`${pathToFileURL(bundlePath).href}?test=${Date.now()}`);

  const tree = new MiniNode("article", [
    new MiniNode("pre", [new MiniNode("code", ["const a = 1;", new MiniNode("br"), "const b = 2;"])]),
    new MiniNode("table", [
      new MiniNode("tr", [new MiniNode("th", ["平台"]), new MiniNode("th", ["格式"])]),
      new MiniNode("tr", [new MiniNode("td", ["头条"]), new MiniNode("td", ["富文本"])])
    ])
  ]);

  const plain = toutiaoHtmlToPlainText(tree);
  assert.match(plain, /const a = 1;\nconst b = 2;/);
  assert.match(plain, /平台 \| 格式/);
  assert.match(plain, /头条 \| 富文本/);
});

test("toutiao uses one official-editor preview instead of selectable themes", async () => {
  const [source, view, defaults, main] = await Promise.all([
    readFile("src/platforms/toutiao/adapter.ts", "utf8"),
    readFile("src/ui/noteRelayView.ts", "utf8"),
    readFile("src/defaults.ts", "utf8"),
    readFile("src/main.ts", "utf8")
  ]);
  assert.match(defaults, /toutiao: "toutiao-native"/);
  assert.match(main, /activeThemeIds\.toutiao !== "toutiao-native"/);
  assert.match(view, /platform === "toutiao"\) configuration\.addClass\("is-single"\)/);
  assert.doesNotMatch(source, /ToutiaoThemePreset|resolveToutiaoThemePreset|moyu-green|red-white|graphite-minimal|zen-whitespace|moyu-ticket|olive-journal/);
  assert.doesNotMatch(source, /linear-gradient|::before|::after|position:\s*"absolute"/);
});
