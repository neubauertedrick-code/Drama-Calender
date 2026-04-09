const STORAGE_KEY = "beijing-theatre-planner-mobile-v2";

type PersistedState = {
  watchlist_show_ids: string[];
};

export function loadWatchlist(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<PersistedState>;
    return Array.isArray(parsed.watchlist_show_ids) ? parsed.watchlist_show_ids : [];
  } catch {
    return [];
  }
}

export function saveWatchlist(showIds: string[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ watchlist_show_ids: showIds }));
}
