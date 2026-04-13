import { getStoredAccessToken } from "./storage";
import type {
  AssistantResponse,
  AuthSession,
  AuthUser,
  BufferDraft,
  BufferImportResponse,
  CalendarResponse,
  ChangesResponse,
  EventSelectionStatus,
  EventSelectionsResponse,
  MeSettingsResponse,
  MetaResponse,
  ShowDetailResponse,
  ShowsResponse,
  UserEventSelection,
  UserPreferences,
} from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export type BrowseFilters = {
  month?: string;
  sourceKey?: string;
  city?: string;
  category?: string;
  venueName?: string;
  district?: string;
  showQuery?: string;
  actorQuery?: string;
};

function buildHeaders(init?: RequestInit, needsAuth = false) {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body) {
    headers.set("Content-Type", "application/json");
  }
  if (needsAuth) {
    const token = getStoredAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }
  return headers;
}

async function request<T>(path: string, init?: RequestInit, needsAuth = false): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: buildHeaders(init, needsAuth),
  });
  if (!response.ok) {
    const message = await response
      .json()
      .then((payload) => String(payload?.detail || payload?.message || response.status))
      .catch(() => String(response.status));
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

function buildBrowseParams(filters: BrowseFilters = {}) {
  const params = new URLSearchParams();
  if (filters.month) params.set("month", filters.month);
  if (filters.sourceKey) params.set("source_key", filters.sourceKey);
  if (filters.city) params.set("city", filters.city);
  if (filters.category) params.set("category", filters.category);
  if (filters.venueName) params.set("venue_name", filters.venueName);
  if (filters.district) params.set("district", filters.district);
  if (filters.showQuery) params.set("show_query", filters.showQuery);
  if (filters.actorQuery) params.set("actor_query", filters.actorQuery);
  return params;
}

export const api = {
  getMeta: () => request<MetaResponse>("/api/meta"),
  getCalendar: (filters: BrowseFilters = {}) => request<CalendarResponse>(`/api/calendar?${buildBrowseParams(filters).toString()}`),
  getShows: (filters: BrowseFilters = {}) => request<ShowsResponse>(`/api/shows?${buildBrowseParams(filters).toString()}`),
  getShowDetail: (showId: string) => request<ShowDetailResponse>(`/api/shows/${encodeURIComponent(showId)}`),
  getChanges: (sourceKey = "all", limit = 100) => {
    const params = new URLSearchParams({ source_key: sourceKey, limit: String(limit) });
    return request<ChangesResponse>(`/api/changes?${params.toString()}`);
  },
  register: (email: string, password: string) =>
    request<AuthSession>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    request<AuthSession>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  getAuthMe: () => request<AuthUser>("/api/auth/me", undefined, true),
  updateMeSettings: (payload: { preferences?: UserPreferences; theme_id?: string }) =>
    request<MeSettingsResponse>(
      "/api/me/settings",
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      true,
    ),
  getEventSelections: (filters: { month?: string; status?: EventSelectionStatus } = {}) => {
    const params = new URLSearchParams();
    if (filters.month) params.set("month", filters.month);
    if (filters.status) params.set("status", filters.status);
    return request<EventSelectionsResponse>(`/api/me/event-selections?${params.toString()}`, undefined, true);
  },
  updateEventSelectionStatus: (selectionId: number, status: EventSelectionStatus) =>
    request<UserEventSelection>(
      `/api/me/event-selections/${selectionId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      },
      true,
    ),
  createBufferDraft: (rawText: string) =>
    request<BufferDraft>(
      "/api/buffer/drafts",
      {
        method: "POST",
        body: JSON.stringify({ raw_text: rawText }),
      },
      true,
    ),
  getBufferDraft: (draftId: number) => request<BufferDraft>(`/api/buffer/drafts/${draftId}`, undefined, true),
  updateBufferDraft: (
    draftId: number,
    payload: {
      raw_text?: string;
      rows?: Array<{
        id: number;
        normalized_title?: string;
        normalized_date?: string;
        normalized_time?: string;
        venue_name?: string;
        cast_text?: string;
        notes?: string;
      }>;
    },
  ) =>
    request<BufferDraft>(
      `/api/buffer/drafts/${draftId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
      true,
    ),
  importBufferDraft: (draftId: number, rowIds: number[], status: EventSelectionStatus = "watch") =>
    request<BufferImportResponse>(
      `/api/buffer/drafts/${draftId}/import`,
      {
        method: "POST",
        body: JSON.stringify({ row_ids: rowIds, status }),
      },
      true,
    ),
  // This endpoint still uses the legacy query shape, but product-wise it now
  // represents the parsing and normalization entry for future Buffer flows.
  queryAssistant: (query: string, preferences: UserPreferences) =>
    request<AssistantResponse>("/api/assistant/query", {
      method: "POST",
      body: JSON.stringify({
        query,
        preferences,
      }),
    }),
};
