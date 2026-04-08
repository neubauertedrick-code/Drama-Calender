import type { CalendarResponse, ChangesResponse, MetaResponse, ShowDetailResponse, ShowsResponse } from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  getMeta: () => request<MetaResponse>("/api/meta"),
  getCalendar: (month?: string, sourceKey = "all") => {
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (sourceKey) params.set("source_key", sourceKey);
    return request<CalendarResponse>(`/api/calendar?${params.toString()}`);
  },
  getShows: (month?: string, sourceKey = "all") => {
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (sourceKey) params.set("source_key", sourceKey);
    return request<ShowsResponse>(`/api/shows?${params.toString()}`);
  },
  getShowDetail: (showId: string) => request<ShowDetailResponse>(`/api/shows/${encodeURIComponent(showId)}`),
  getChanges: (sourceKey = "all", limit = 100) => {
    const params = new URLSearchParams({ source_key: sourceKey, limit: String(limit) });
    return request<ChangesResponse>(`/api/changes?${params.toString()}`);
  },
};
