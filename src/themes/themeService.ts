import { BUILTIN_THEMES } from "./builtins";
import type { PlatformId, PluginSettings, SocialTheme } from "../types";
import { customWechatThemeToSocialTheme, validCustomWechatThemes } from "../platforms/wechat/customTheme";
import { customRednoteThemeToSocialTheme, customRednoteThemes } from "../platforms/rednote/theme";

export function listThemes(settings: PluginSettings, platform: PlatformId): SocialTheme[] {
  const builtIn = BUILTIN_THEMES.filter((theme) => theme.platforms.includes(platform));
  if (platform === "wechat") return [...builtIn, ...validCustomWechatThemes(settings.customWechatThemes).map(customWechatThemeToSocialTheme)];
  if (platform === "rednote") return [...builtIn, ...customRednoteThemes(settings).map(customRednoteThemeToSocialTheme)];
  return builtIn;
}

export function resolveTheme(settings: PluginSettings, platform: PlatformId): SocialTheme {
  const themes = listThemes(settings, platform);
  const selected = settings.activeThemeIds[platform];
  const theme = themes.find((item) => item.id === selected) ?? themes[0];
  if (!theme) throw new Error(`No theme available for ${platform}`);
  return theme;
}
