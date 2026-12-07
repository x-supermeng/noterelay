import type { AccountPreferences, CustomRednoteTheme, PluginSettings, SocialTheme } from "../../types";
import { REDNOTE_FONTS, REDNOTE_FONT_FAMILIES } from "./presets";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
export const REDNOTE_THEME_COLORS = {
  background: "卡片背景",
  surface: "表格与代码底色",
  title: "标题",
  text: "正文",
  muted: "辅助文字",
  accent: "强调色"
} satisfies Record<keyof CustomRednoteTheme["colors"], string>;

export function migrateRednoteTypography(settings: PluginSettings): void {
  const migrate = (appearance: Pick<AccountPreferences, "rednoteFontFamily" | "rednoteFontSize">) => {
    if (appearance.rednoteFontFamily === REDNOTE_FONT_FAMILIES.optima) appearance.rednoteFontFamily = "";
    if (appearance.rednoteFontSize === 16) appearance.rednoteFontSize = 0;
  };
  migrate(settings);
  for (const preferences of Object.values(settings.accountPreferences ?? {})) {
    if (preferences && typeof preferences === "object") migrate(preferences);
  }
}

export function parseCustomRednoteTheme(value: unknown): CustomRednoteTheme | undefined {
  if (!value || typeof value !== "object") return;
  const theme = value as Partial<CustomRednoteTheme>;
  const { colors, image } = theme;
  if (typeof theme.id !== "string" || !/^rednote-custom-[a-z0-9-]+$/.test(theme.id)) return;
  if (typeof theme.name !== "string" || !theme.name.trim() || theme.name.length > 48) return;
  if (!REDNOTE_FONTS.some(({ value }) => value === theme.fontFamily) || !inRange(theme.fontSize, 14, 42)) return;
  if (!colors || !Object.keys(REDNOTE_THEME_COLORS).every((key) => isColor(colors[key as keyof typeof colors]))) return;
  if (!image || !isColor(image.borderColor) || !inRange(image.borderWidth, 0, 8) || !inRange(image.radius, 0, 32)) return;
  return theme as CustomRednoteTheme;
}

export function customRednoteThemes(settings: PluginSettings): CustomRednoteTheme[] {
  return (settings.customRednoteThemes ?? []).flatMap((value) => parseCustomRednoteTheme(value) ?? []);
}

export function customRednoteThemeToSocialTheme(theme: CustomRednoteTheme): SocialTheme {
  return {
    id: theme.id,
    name: theme.name,
    description: "小红书自定义主题",
    platforms: ["rednote"],
    builtIn: false,
    customCss: "",
    tokens: {
      ...theme.colors, border: theme.image.borderColor, code: theme.colors.surface, quoteBackground: theme.colors.surface,
      fontFamily: theme.fontFamily, headingFontFamily: theme.fontFamily, baseFontSize: theme.fontSize,
      lineHeight: 1.8, radius: 8, contentWidth: 828, cardRatio: "3:4", cardPadding: 44,
      rednoteImage: theme.image
    }
  };
}

export function draftRednoteTheme(theme: SocialTheme): CustomRednoteTheme {
  const { tokens } = theme;
  return {
    id: `rednote-custom-${crypto.randomUUID()}`,
    name: "",
    fontFamily: tokens.fontFamily,
    fontSize: tokens.baseFontSize,
    colors: {
      background: tokens.background, surface: tokens.surface, title: tokens.title ?? tokens.text,
      text: tokens.text, muted: tokens.muted, accent: tokens.accent
    },
    image: { ...(tokens.rednoteImage ?? { borderColor: tokens.accent, borderWidth: 0, radius: 0 }) }
  };
}

export function rednoteLowContrastColors(colors: CustomRednoteTheme["colors"]): string[] {
  const surfaces = [colors.background, colors.surface];
  const foreground = ["title", "text", "muted", "accent"] as const;
  return foreground
    .filter((key) => surfaces.some((surface) => contrastRatio(colors[key], surface) < 4.5))
    .map((key) => REDNOTE_THEME_COLORS[key]);
}

export function contrastRatio(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

function luminance(color: string): number {
  const channels = [1, 3, 5].map((index) => {
    const value = parseInt(color.slice(index, index + 2), 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR.test(value);
}

function inRange(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}
