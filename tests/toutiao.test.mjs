import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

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
