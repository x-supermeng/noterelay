import type { SocialTheme } from "../../types";
import { REDNOTE_FONT_FAMILIES } from "./presets";

interface UpstreamPalette {
  id: string; name: string; background: string; surface: string; text: string;
  muted: string; accent: string; border: string; title: string; code: string;
  quoteBackground?: string; glow?: string;
  font: keyof typeof REDNOTE_FONT_FAMILIES; size: number; imageBorder: number; imageRadius: number;
}

const UPSTREAM_PRESETS: UpstreamPalette[] = [
  { id: "default", name: "默认主题", background: "#1c1c1e", surface: "#2c2c2e", text: "#f2f2f7",
    muted: "#ababb0", accent: "#73b7ff", border: "#55555e", title: "#f2f2f7", code: "#2c2c2e", font: "optima", size: 16, imageBorder: 0, imageRadius: 0 },
  { id: "minimal", name: "极简主题", background: "#ffffff", surface: "#f5f5f5", text: "#444444",
    muted: "#4b5460", accent: "#2b607b", border: "#cbd5dc", title: "#333333", code: "#f5f5f5", font: "hei", size: 17, imageBorder: 1, imageRadius: 4 },
  { id: "warm", name: "暖阳文艺", background: "#fffaf5", surface: "#fff6e9", text: "#5a4a42",
    muted: "#73503a", accent: "#883d16", border: "#d4aa83", title: "#8b4513", code: "#fff6e9", quoteBackground: "#fbefdf", font: "song", size: 18, imageBorder: 1, imageRadius: 8 },
  { id: "elegant", name: "优雅暗色", background: "#1a1721", surface: "#2a2433", text: "#c4b8dd",
    muted: "#b5a5d4", accent: "#c5abff", border: "#665278", title: "#e2d9f3", code: "#2a2433", quoteBackground: "#272131", font: "song", size: 17, imageBorder: 1, imageRadius: 6 },
  { id: "forest", name: "森林清晨", background: "#17231e", surface: "#243830", text: "#f1fff6",
    muted: "#9adbb5", accent: "#68e6a0", border: "#4ba978", title: "#b9f6d0", code: "#243830", quoteBackground: "#21342b", font: "yahei", size: 17, imageBorder: 1, imageRadius: 12 },
  { id: "ocean", name: "深海之境", background: "#0a192f", surface: "#112a45", text: "#e6f7ff",
    muted: "#90ceff", accent: "#74bbff", border: "#3d78a8", title: "#9fd5ff", code: "#112a45", quoteBackground: "#132b45", font: "hei", size: 17, imageBorder: 1, imageRadius: 10 },
  { id: "sakura", name: "樱花飞舞", background: "#1f1a1d", surface: "#2d2428", text: "#fff5f7",
    muted: "#f7a6b8", accent: "#ff9bcd", border: "#a76f89", title: "#ffc7d3", code: "#2d2428", quoteBackground: "#35252e", font: "kai", size: 18, imageBorder: 1, imageRadius: 14 },
  { id: "starry", name: "星空梦境", background: "#0d0f1a", surface: "#252640", text: "#f0e6ff",
    muted: "#c8b6eb", accent: "#cb9af5", border: "#8d6dbc", title: "#d4b5ff", code: "#252640", quoteBackground: "#22233b", font: "yahei", size: 17, imageBorder: 1, imageRadius: 8 },
  { id: "metal", name: "金属科技", background: "#1e2228", surface: "#282c34", text: "#e0e0e0",
    muted: "#b3b7c1", accent: "#8dbfff", border: "#778495", title: "#f0f0f0", code: "#282c34", quoteBackground: "#27303d", font: "hei", size: 16, imageBorder: 2, imageRadius: 4 },
  { id: "cyber", name: "赛博朋克", background: "#ffffff", surface: "#f8f6fb", text: "#333333",
    muted: "#59516a", accent: "#8f247d", border: "#b064c1", title: "#8f187e", code: "#f8f6fb", quoteBackground: "#f8f3fa", glow: "0 0 15px rgba(143,24,126,.12)", font: "hei", size: 18, imageBorder: 2, imageRadius: 2 },
  { id: "yueling", name: "悦灵雅棕", background: "#1c1c1e", surface: "#2c2c2e", text: "#ffffff",
    muted: "#bdb0a0", accent: "#e6ac70", border: "#946a46", title: "#f2e1ce", code: "#2c2c2e", font: "kai", size: 18, imageBorder: 1, imageRadius: 8 }
];

export const NOTE_TO_RED_THEMES: SocialTheme[] = UPSTREAM_PRESETS.map((preset) => ({
  id: preset.id,
  name: preset.name,
  description: `移植自 Note to RED 的「${preset.name}」预设。`,
  platforms: ["rednote"],
  builtIn: true,
  tokens: {
    background: preset.background, surface: preset.surface, text: preset.text, muted: preset.muted,
    accent: preset.accent, border: preset.border,
    fontFamily: REDNOTE_FONT_FAMILIES[preset.font], headingFontFamily: REDNOTE_FONT_FAMILIES[preset.font],
    baseFontSize: preset.size, lineHeight: 1.8, radius: 8, contentWidth: 828, cardRatio: "3:4", cardPadding: 44,
    title: preset.title, code: preset.code, quoteBackground: preset.quoteBackground, glow: preset.glow,
    rednoteImage: { borderColor: preset.border, borderWidth: preset.imageBorder, radius: preset.imageRadius }
  },
  customCss: ""
}));
