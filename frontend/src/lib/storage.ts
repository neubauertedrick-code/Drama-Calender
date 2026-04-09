import type { ThemeId } from "../types";
import { DEFAULT_THEME_ID, themeRegistry } from "../theme/themes";

const STORAGE_KEY = "beijing-theatre-planner-mobile-v2";

type PersistedState = {
  watchlist_show_ids: string[];
  preferred_theme: ThemeId;
};

function loadState(): Partial<PersistedState> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function saveState(partialState: Partial<PersistedState>) {
  const currentState = loadState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...currentState, ...partialState }));
}

export function loadWatchlist(): string[] {
  const parsed = loadState();
  return Array.isArray(parsed.watchlist_show_ids) ? parsed.watchlist_show_ids : [];
}

export function saveWatchlist(showIds: string[]) {
  saveState({ watchlist_show_ids: showIds });
}

export function loadPreferredTheme(): ThemeId {
  const parsed = loadState();
  const nextTheme = parsed.preferred_theme;
  if (nextTheme && nextTheme in themeRegistry) {
    return nextTheme;
  }
  return DEFAULT_THEME_ID;
}

export function savePreferredTheme(themeId: ThemeId) {
  saveState({ preferred_theme: themeId });
}
