import type { CalendarResponse, ChangesResponse, MetaResponse, ShowDetailResponse, ShowsResponse } from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export type BrowseFilters = {
  month?: string;
  sourceKey?: string;
  category?: string;
  venueName?: string;
  district?: string;
};

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  getMeta: () => request<MetaResponse>("/api/meta"),
  getCalendar: (filters: BrowseFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.month) params.set("month", filters.month);
    if (filters.sourceKey) params.set("source_key", filters.sourceKey);
    if (filters.category) params.set("category", filters.category);
    if (filters.venueName) params.set("venue_name", filters.venueName);
    if (filters.district) params.set("district", filters.district);
    return request<CalendarResponse>(`/api/calendar?${params.toString()}`);
  },
  getShows: (filters: BrowseFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.month) params.set("month", filters.month);
    if (filters.sourceKey) params.set("source_key", filters.sourceKey);
    if (filters.category) params.set("category", filters.category);
    if (filters.venueName) params.set("venue_name", filters.venueName);
    if (filters.district) params.set("district", filters.district);
    return request<ShowsResponse>(`/api/shows?${params.toString()}`);
  },
  getShowDetail: (showId: string) => request<ShowDetailResponse>(`/api/shows/${encodeURIComponent(showId)}`),
  getChanges: (sourceKey = "all", limit = 100) => {
    const params = new URLSearchParams({ source_key: sourceKey, limit: String(limit) });
    return request<ChangesResponse>(`/api/changes?${params.toString()}`);
  },
};
