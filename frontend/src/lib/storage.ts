import type { AuthSession, ThemeId, UserPreferences, UserShowStateMap } from "../types";
import { DEFAULT_THEME_ID, themeRegistry } from "../theme/themes";

const STORAGE_KEY = "beijing-performance-calendar-mobile-v3";
const AUTH_STORAGE_KEY = "drama-calender-auth-v1";

type PersistedState = {
  watchlist_show_ids?: string[];
  show_states?: UserShowStateMap;
  preferred_theme?: ThemeId;
  preferences?: UserPreferences;
};

function loadState(): PersistedState {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as PersistedState;
  } catch {
    return {};
  }
}

function saveState(partialState: Partial<PersistedState>) {
  const currentState = loadState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...currentState, ...partialState }));
}

function normalizeShowStates(showStates: unknown): UserShowStateMap {
  if (!showStates || typeof showStates !== "object") {
    return {};
  }

  const normalized: UserShowStateMap = {};
  for (const [showId, rawState] of Object.entries(showStates as Record<string, unknown>)) {
    if (!rawState || typeof rawState !== "object") continue;
    const candidate = rawState as { status?: string; updated_at?: string };
    if (!candidate.status || !["watch", "bought", "seen"].includes(candidate.status)) continue;
    normalized[showId] = {
      status: candidate.status as "watch" | "bought" | "seen",
      updated_at: candidate.updated_at || new Date().toISOString(),
    };
  }
  return normalized;
}

function normalizePreferences(preferences: unknown): UserPreferences {
  if (!preferences || typeof preferences !== "object") {
    return {
      home_district: "",
      preferred_districts: [],
      followed_people: [],
      preferred_categories: [],
    };
  }

  const candidate = preferences as Partial<UserPreferences>;
  const coerceArray = (value: unknown) =>
    Array.isArray(value)
      ? value
          .map((item) => String(item || "").trim())
          .filter((item, index, items) => item && items.indexOf(item) === index)
      : [];

  return {
    home_district: String(candidate.home_district || "").trim(),
    preferred_districts: coerceArray(candidate.preferred_districts),
    followed_people: coerceArray(candidate.followed_people),
    preferred_categories: coerceArray(candidate.preferred_categories),
  };
}

export function loadShowStates(): UserShowStateMap {
  const parsed = loadState();
  const states = normalizeShowStates(parsed.show_states);
  if (Object.keys(states).length) {
    return states;
  }

  const watchlist = Array.isArray(parsed.watchlist_show_ids) ? parsed.watchlist_show_ids : [];
  const migrated: UserShowStateMap = {};
  const now = new Date().toISOString();
  for (const showId of watchlist) {
    migrated[showId] = { status: "watch", updated_at: now };
  }
  return migrated;
}

export function saveShowStates(showStates: UserShowStateMap) {
  saveState({ show_states: showStates });
}

export function loadPreferences(): UserPreferences {
  return normalizePreferences(loadState().preferences);
}

export function savePreferences(preferences: UserPreferences) {
  saveState({ preferences: normalizePreferences(preferences) });
}

export function loadWatchlist(): string[] {
  return Object.entries(loadShowStates())
    .filter(([, value]) => value.status === "watch")
    .map(([showId]) => showId);
}

export function saveWatchlist(showIds: string[]) {
  const currentStates = loadShowStates();
  const nextStates: UserShowStateMap = {};

  for (const [showId, showState] of Object.entries(currentStates)) {
    if (showState.status !== "watch") {
      nextStates[showId] = showState;
    }
  }

  const now = new Date().toISOString();
  for (const showId of showIds) {
    nextStates[showId] = { status: "watch", updated_at: now };
  }

  saveState({ watchlist_show_ids: showIds, show_states: nextStates });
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

export function loadAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function getStoredAccessToken() {
  return loadAuthSession()?.access_token ?? "";
}
