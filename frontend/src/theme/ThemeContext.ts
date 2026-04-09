import { createContext } from "react";
import type { ThemeDefinition, ThemeId, ThemeTokens } from "../types";

export type ThemeContextValue = {
  availableThemes: ThemeDefinition[];
  currentTheme: ThemeDefinition;
  currentThemeId: ThemeId;
  setTheme: (themeId: ThemeId) => void;
  resolvedTokens: ThemeTokens;
};

export const ThemeContext = createContext<ThemeContextValue | null>(null);
