import { BUILTIN_THEMES } from "./builtins";
import type { PlatformId, PluginSettings, SocialTheme } from "../types";

export function listThemes(platform: PlatformId): SocialTheme[] {
  return BUILTIN_THEMES.filter((theme) => theme.platforms.includes(platform));
}

export function resolveTheme(settings: PluginSettings, platform: PlatformId): SocialTheme {
  const themes = listThemes(platform);
  const selected = settings.activeThemeIds[platform];
  const theme = themes.find((item) => item.id === selected) ?? themes[0];
  if (!theme) throw new Error(`No theme available for ${platform}`);
  return theme;
}
