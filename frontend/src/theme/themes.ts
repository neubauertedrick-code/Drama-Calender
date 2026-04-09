import type { ThemeDefinition, ThemeId } from "../types";

export const DEFAULT_THEME_ID: ThemeId = "grand-stage";

const baseTypography = {
  display: '"Source Han Serif SC", "Noto Serif SC", "Songti SC", serif',
  body: '"Source Han Sans SC", "Noto Sans SC", "PingFang SC", sans-serif',
  label: '"Source Han Sans SC", "Noto Sans SC", "PingFang SC", sans-serif',
} as const;

const baseMotion = {
  entry: "560ms",
  emphasis: "2200ms",
  timeline: "780ms",
} as const;

export const themeRegistry: Record<ThemeId, ThemeDefinition> = {
  "grand-stage": {
    id: "grand-stage",
    name: "Grand Stage",
    shortName: "大剧场",
    description: "幕布酒红与鎏金舞台光，让首页像一张当晚开演前的节目册。",
    typography: baseTypography,
    motion: baseMotion,
    tokens: {
      bgBase: "#120d13",
      bgAccent: "radial-gradient(circle at top left, rgba(167, 28, 64, 0.35), transparent 30%)",
      bgGlow: "radial-gradient(circle at top right, rgba(227, 182, 119, 0.22), transparent 34%)",
      surfaceHero: "linear-gradient(145deg, rgba(114, 22, 48, 0.94), rgba(33, 16, 23, 0.96))",
      surfacePrimary: "rgba(28, 18, 24, 0.84)",
      surfaceSecondary: "rgba(42, 28, 35, 0.96)",
      surfaceElevated: "rgba(255, 248, 239, 0.08)",
      surfaceNav: "rgba(20, 13, 18, 0.92)",
      textMain: "#fff5ea",
      textSecondary: "rgba(255, 242, 230, 0.82)",
      textMuted: "rgba(255, 238, 218, 0.6)",
      textOnAccent: "#fff5ea",
      accentStrong: "#aa234e",
      accentSoft: "rgba(170, 35, 78, 0.14)",
      accentGold: "#d7b26f",
      borderSoft: "rgba(255, 237, 218, 0.08)",
      borderStrong: "rgba(215, 178, 111, 0.34)",
      shadowPanel: "0 30px 80px rgba(0, 0, 0, 0.28)",
      shadowCard: "0 20px 40px rgba(9, 6, 10, 0.18)",
      radiusPanel: "30px",
      radiusCard: "24px",
      radiusPill: "999px",
      fontDisplay: baseTypography.display,
      fontBody: baseTypography.body,
      fontLabel: baseTypography.label,
      motionEntry: baseMotion.entry,
      motionEmphasis: baseMotion.emphasis,
      motionTimeline: baseMotion.timeline,
    },
  },
  "playbill-noir": {
    id: "playbill-noir",
    name: "Playbill Noir",
    shortName: "黑金册页",
    description: "更像首演夜的黑金节目册，决策感更冷静、轮廓更利落。",
    typography: baseTypography,
    motion: {
      entry: "520ms",
      emphasis: "1800ms",
      timeline: "700ms",
    },
    tokens: {
      bgBase: "#080a0d",
      bgAccent: "radial-gradient(circle at top left, rgba(193, 157, 77, 0.18), transparent 28%)",
      bgGlow: "radial-gradient(circle at bottom right, rgba(111, 92, 50, 0.2), transparent 30%)",
      surfaceHero: "linear-gradient(145deg, rgba(23, 28, 35, 0.96), rgba(8, 10, 13, 0.98))",
      surfacePrimary: "rgba(13, 16, 22, 0.86)",
      surfaceSecondary: "rgba(19, 23, 30, 0.96)",
      surfaceElevated: "rgba(255, 246, 217, 0.06)",
      surfaceNav: "rgba(5, 7, 10, 0.94)",
      textMain: "#f6f0e0",
      textSecondary: "rgba(246, 240, 224, 0.82)",
      textMuted: "rgba(246, 240, 224, 0.56)",
      textOnAccent: "#fff8e7",
      accentStrong: "#b99a56",
      accentSoft: "rgba(185, 154, 86, 0.14)",
      accentGold: "#d5b86b",
      borderSoft: "rgba(255, 245, 217, 0.09)",
      borderStrong: "rgba(213, 184, 107, 0.34)",
      shadowPanel: "0 28px 76px rgba(0, 0, 0, 0.34)",
      shadowCard: "0 16px 34px rgba(0, 0, 0, 0.24)",
      radiusPanel: "28px",
      radiusCard: "22px",
      radiusPill: "999px",
      fontDisplay: baseTypography.display,
      fontBody: baseTypography.body,
      fontLabel: baseTypography.label,
      motionEntry: "520ms",
      motionEmphasis: "1800ms",
      motionTimeline: "700ms",
    },
  },
  "matinee-romance": {
    id: "matinee-romance",
    name: "Matinee Romance",
    shortName: "午场手札",
    description: "纸张、玫瑰灰与柔和留白，更像你的私人观演手账。",
    typography: baseTypography,
    motion: {
      entry: "620ms",
      emphasis: "2600ms",
      timeline: "900ms",
    },
    tokens: {
      bgBase: "#f3ebe4",
      bgAccent: "radial-gradient(circle at top left, rgba(208, 142, 146, 0.26), transparent 30%)",
      bgGlow: "radial-gradient(circle at top right, rgba(235, 201, 184, 0.34), transparent 34%)",
      surfaceHero: "linear-gradient(145deg, rgba(135, 84, 92, 0.96), rgba(98, 68, 75, 0.96))",
      surfacePrimary: "rgba(255, 250, 245, 0.88)",
      surfaceSecondary: "rgba(255, 252, 248, 0.96)",
      surfaceElevated: "rgba(130, 88, 90, 0.08)",
      surfaceNav: "rgba(116, 80, 86, 0.94)",
      textMain: "#27161c",
      textSecondary: "rgba(39, 22, 28, 0.76)",
      textMuted: "rgba(39, 22, 28, 0.52)",
      textOnAccent: "#fff8f5",
      accentStrong: "#b15a68",
      accentSoft: "rgba(177, 90, 104, 0.16)",
      accentGold: "#d39f74",
      borderSoft: "rgba(58, 30, 36, 0.08)",
      borderStrong: "rgba(177, 90, 104, 0.26)",
      shadowPanel: "0 24px 56px rgba(88, 58, 64, 0.14)",
      shadowCard: "0 16px 32px rgba(96, 63, 72, 0.12)",
      radiusPanel: "32px",
      radiusCard: "26px",
      radiusPill: "999px",
      fontDisplay: baseTypography.display,
      fontBody: baseTypography.body,
      fontLabel: baseTypography.label,
      motionEntry: "620ms",
      motionEmphasis: "2600ms",
      motionTimeline: "900ms",
    },
  },
  "modern-experimental": {
    id: "modern-experimental",
    name: "Modern Experimental",
    shortName: "实验舞台",
    description: "更先锋的撞色和更清醒的对比度，适合实验戏剧和新文本。",
    typography: baseTypography,
    motion: {
      entry: "500ms",
      emphasis: "1500ms",
      timeline: "640ms",
    },
    tokens: {
      bgBase: "#09131a",
      bgAccent: "radial-gradient(circle at top left, rgba(33, 176, 191, 0.24), transparent 26%)",
      bgGlow: "radial-gradient(circle at top right, rgba(244, 112, 76, 0.22), transparent 28%)",
      surfaceHero: "linear-gradient(145deg, rgba(14, 63, 71, 0.96), rgba(10, 19, 26, 0.98))",
      surfacePrimary: "rgba(10, 19, 26, 0.86)",
      surfaceSecondary: "rgba(14, 25, 33, 0.96)",
      surfaceElevated: "rgba(32, 171, 186, 0.08)",
      surfaceNav: "rgba(6, 14, 20, 0.94)",
      textMain: "#eaf7f9",
      textSecondary: "rgba(234, 247, 249, 0.8)",
      textMuted: "rgba(234, 247, 249, 0.56)",
      textOnAccent: "#effafb",
      accentStrong: "#20abba",
      accentSoft: "rgba(32, 171, 186, 0.16)",
      accentGold: "#f08457",
      borderSoft: "rgba(234, 247, 249, 0.08)",
      borderStrong: "rgba(32, 171, 186, 0.32)",
      shadowPanel: "0 28px 76px rgba(0, 0, 0, 0.28)",
      shadowCard: "0 16px 34px rgba(0, 0, 0, 0.18)",
      radiusPanel: "26px",
      radiusCard: "22px",
      radiusPill: "999px",
      fontDisplay: baseTypography.display,
      fontBody: baseTypography.body,
      fontLabel: baseTypography.label,
      motionEntry: "500ms",
      motionEmphasis: "1500ms",
      motionTimeline: "640ms",
    },
  },
};

export const themeOrder = Object.keys(themeRegistry) as ThemeId[];

export function getThemeDefinition(themeId?: ThemeId | null) {
  if (!themeId) {
    return themeRegistry[DEFAULT_THEME_ID];
  }
  return themeRegistry[themeId] ?? themeRegistry[DEFAULT_THEME_ID];
}

export function getRecommendedThemeIdForGenre(genre?: string | null): ThemeId {
  const normalized = genre?.trim().toLowerCase() ?? "";
  if (!normalized) {
    return DEFAULT_THEME_ID;
  }

  if (normalized.includes("实验") || normalized.includes("先锋") || normalized.includes("immersive")) {
    return "modern-experimental";
  }

  if (normalized.includes("爱情") || normalized.includes("浪漫") || normalized.includes("童话")) {
    return "matinee-romance";
  }

  if (normalized.includes("话剧") || normalized.includes("历史") || normalized.includes("莎士比亚")) {
    return "playbill-noir";
  }

  return DEFAULT_THEME_ID;
}
