import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { loadPreferredTheme, savePreferredTheme } from "../lib/storage";
import type { ThemeId } from "../types";
import { ThemeContext } from "./ThemeContext";
import { DEFAULT_THEME_ID, getThemeDefinition, themeOrder, themeRegistry } from "./themes";

function toCssVariableName(tokenName: string) {
  return `--${tokenName.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`)}`;
}

type Props = {
  children: ReactNode;
};

export function ThemeProvider({ children }: Props) {
  const [currentThemeId, setCurrentThemeId] = useState<ThemeId>(() => loadPreferredTheme() ?? DEFAULT_THEME_ID);

  const currentTheme = useMemo(() => getThemeDefinition(currentThemeId), [currentThemeId]);
  const availableThemes = useMemo(() => themeOrder.map((themeId) => themeRegistry[themeId]), []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = currentTheme.id;
    Object.entries(currentTheme.tokens).forEach(([tokenName, tokenValue]) => {
      root.style.setProperty(toCssVariableName(tokenName), tokenValue);
    });
    savePreferredTheme(currentTheme.id);
  }, [currentTheme]);

  const value = useMemo(
    () => ({
      availableThemes,
      currentTheme,
      currentThemeId,
      setTheme: setCurrentThemeId,
      resolvedTokens: currentTheme.tokens,
    }),
    [availableThemes, currentTheme, currentThemeId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
