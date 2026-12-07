import type { PluginSettings } from "./types";

export const DEFAULT_SETTINGS: PluginSettings = {
  accounts: [],
  enabledPlatforms: {
    wechat: true,
    toutiao: true,
    rednote: true,
    x: true
  },
  activeAccountIds: {},
  activeThemeIds: {
    wechat: "moyu-green",
    toutiao: "toutiao-native",
    rednote: "default",
    x: "x-clean"
  },
  accountPreferences: {},
  customWechatThemes: [],
  customRednoteThemes: [],
  rednoteAppearanceExpanded: false,
  rednoteSplitHeading: 2,
  rednoteCopyScale: 2,
  rednoteTemplateId: "default",
  rednoteDate: { mode: "today", customDate: "" },
  rednoteFontFamily: "",
  rednoteFontSize: 0,
  rednoteFontColor: "",
  rednoteBackgroundImage: "",
  rednoteBackgroundScale: 1,
  rednoteBackgroundOpacity: .16,
  rednoteBackgroundPosition: { x: 0, y: 0 },
  rednoteImageWidths: {},
  rednoteImageRadii: {},
  xIncludeTitle: true
};
