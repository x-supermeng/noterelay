import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("project keeps platform implementation separated", async () => {
  const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /html-to-image|markdown-it/);
});

test("plugin contains no automatic publishing endpoint", async () => {
  const files = [
    "../src/main.ts",
    "../src/platforms/wechat/adapter.ts",
    "../src/platforms/toutiao/adapter.ts",
    "../src/platforms/rednote/adapter.ts",
    "../src/platforms/x/adapter.ts"
  ];
  const source = (await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url), "utf8")))).join("\n");
  assert.doesNotMatch(source, /api\.weixin|x\.com\/i\/api|publish\s*\(/i);
});

test("home view uses fixed platform tabs and keeps primary actions", async () => {
  const source = await readFile(new URL("../src/ui/noteRelayView.ts", import.meta.url), "utf8");
  assert.match(source, /role:\s*"tablist"/);
  assert.match(source, /一键复制公众号文章/);
  assert.match(source, /TutorialModal/);
  assert.match(source, /AboutModal/);
  assert.match(source, /getIcon\(\): string \{ return "send"; \}/);
  assert.match(source, /文章预览：/);
  assert.doesNotMatch(source, /aria-label":\s*"平台"/);
});
