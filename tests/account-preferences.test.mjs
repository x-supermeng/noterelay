import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as esbuild from "esbuild";

test("settings expose platform visibility controls before account settings", async () => {
  const [defaults, settings, view, styles] = await Promise.all([
    readFile("src/defaults.ts", "utf8"),
    readFile("src/ui/settingsTab.ts", "utf8"),
    readFile("src/ui/noteRelayView.ts", "utf8"),
    readFile("styles.css", "utf8")
  ]);
  assert.match(defaults, /enabledPlatforms:\s*\{[\s\S]*wechat: true[\s\S]*toutiao: true[\s\S]*rednote: true[\s\S]*x: true/);
  assert.ok(settings.indexOf("前台平台标签") < settings.indexOf("自媒体账号"));
  assert.match(settings, /至少保留一个平台标签/);
  assert.match(view, /configuredPlatforms = PLATFORM_IDS\.filter/);
  assert.match(view, /renderPlatformTabs\(shell, platform, enabledPlatforms\)/);
  assert.match(styles, /--noterelay-platform-count/);
});

test("WeChat and Rednote presentation preferences are stored by account", async () => {
  const [types, preferences, view, modal] = await Promise.all([
    readFile("src/types.ts", "utf8"),
    readFile("src/core/accountPreferences.ts", "utf8"),
    readFile("src/ui/noteRelayView.ts", "utf8"),
    readFile("src/ui/rednoteBackgroundModal.ts", "utf8")
  ]);
  assert.match(types, /accountPreferences: Record<string, AccountPreferences>/);
  assert.match(preferences, /account\.platform !== "wechat" && account\.platform !== "rednote"/);
  for (const key of ["themeId", "rednoteTemplateId", "rednoteFontFamily", "rednoteFontSize", "rednoteBackgroundImage", "rednoteBackgroundScale", "rednoteBackgroundPosition"]) {
    assert.match(preferences, new RegExp(key));
  }
  assert.match(view, /settingsForAccount\(this\.plugin\.settings, account\)/);
  assert.match(view, /rememberAccountPreferences/);
  assert.match(modal, /rememberAccountPreferences/);
});

test("Rednote date and font color use legacy defaults and remember each account's choices", async () => {
  const bundle = await esbuild.build({
    stdin: {
      contents: 'export * from "./src/core/accountPreferences"; export { DEFAULT_SETTINGS } from "./src/defaults";',
      resolveDir: process.cwd()
    },
    bundle: true,
    format: "esm",
    write: false
  });
  const { DEFAULT_SETTINGS, settingsForAccount, rememberAccountPreferences } = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  );
  const settings = structuredClone(DEFAULT_SETTINGS);
  const first = { id: "first", platform: "rednote" };
  const second = { id: "second", platform: "rednote" };
  settings.accountPreferences.first = { rednoteTemplateId: "default" };
  assert.deepEqual(settingsForAccount(settings, first).rednoteDate, { mode: "today", customDate: "" });
  assert.equal(settingsForAccount(settings, first).rednoteFontColor, "");

  const hiddenDate = { mode: "hidden", customDate: "2024-02-29" };
  rememberAccountPreferences(settings, first, { rednoteDate: hiddenDate, rednoteFontColor: "#189060" });
  assert.deepEqual(settingsForAccount(settings, first).rednoteDate, hiddenDate);
  assert.equal(settingsForAccount(settings, first).rednoteFontColor, "#189060");
  assert.equal(settingsForAccount(settings, second).rednoteDate.mode, "today");
  assert.equal(settingsForAccount(settings, second).rednoteFontColor, "");

  settings.rednoteFontColor = "#233344";
  rememberAccountPreferences(settings, first, { rednoteFontColor: "" });
  assert.equal(settingsForAccount(settings, first).rednoteFontColor, "");
  assert.equal(settingsForAccount(settings, second).rednoteFontColor, "#233344");
});
