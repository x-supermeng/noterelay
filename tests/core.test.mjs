import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import test from "node:test";
import * as esbuild from "esbuild";

test("shared account variables serve every social platform and preserve missing values", async () => {
  const bundlePath = ".tmp/noterelay-account-variables.mjs";
  await esbuild.build({ entryPoints: ["src/core/accountVariables.ts"], outfile: bundlePath, bundle: true, platform: "node", format: "esm", logLevel: "silent" });
  const { replaceAccountVariables } = await import(`${pathToFileURL(`${process.cwd()}/${bundlePath}`).href}?test=${Date.now()}`);
  const account = { name: "NoteRelay", handle: "@noterelay", signature: "专注内容创作", avatarUrl: "avatar.webp", variables: { 栏目: "AI 观察" } };
  assert.equal(replaceAccountVariables("{{账号名称}}｜{{博主ID}}｜{{栏目}}｜{{未配置}}", account), "NoteRelay｜@noterelay｜AI 观察｜{{未配置}}");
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
