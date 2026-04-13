import type { EventSelectionStatus, UserEventSelection } from "../types";

export type PersonalEventView = {
  id: number;
  status: EventSelectionStatus;
  title: string;
  date: string;
  time: string | null;
  venue: string;
  city: string;
  district: string;
  cast: string;
  showId: string | null;
  detailUrl: string;
  bookingUrl: string;
  posterUrl: string;
  canonicalEventId: string | null;
  sourceLabel: string;
};

function toTimeSortValue(value?: string | null) {
  return value || "99:99";
}

export function toPersonalEventView(selection: UserEventSelection): PersonalEventView {
  const canonicalEvent = selection.canonical_event;
  return {
    id: selection.id,
    status: selection.status,
    title: canonicalEvent?.short_title || canonicalEvent?.title || selection.title_snapshot,
    date: canonicalEvent?.date || selection.date_snapshot,
    time: canonicalEvent?.time || selection.time_snapshot,
    venue: canonicalEvent?.venue_name || canonicalEvent?.venue || selection.venue_snapshot,
    city: canonicalEvent?.city || selection.city_snapshot,
    district: canonicalEvent?.district || selection.district_snapshot,
    cast: canonicalEvent?.cast_text || selection.cast_snapshot,
    showId: canonicalEvent?.show_id || null,
    detailUrl: canonicalEvent?.detail_url || "",
    bookingUrl: canonicalEvent?.booking_url || "",
    posterUrl: canonicalEvent?.poster_url || "",
    canonicalEventId: selection.canonical_event_id,
    sourceLabel: canonicalEvent ? "主库场次" : "个人场次",
  };
}

export function sortPersonalEventViews(items: PersonalEventView[]) {
  return [...items].sort(
    (left, right) =>
      `${left.date}T${toTimeSortValue(left.time)}`.localeCompare(`${right.date}T${toTimeSortValue(right.time)}`) ||
      left.title.localeCompare(right.title, "zh-CN"),
  );
}

export function groupSelectionsByStatus(selections: UserEventSelection[]) {
  const buckets: Record<EventSelectionStatus, UserEventSelection[]> = {
    watch: [],
    bought: [],
    seen: [],
  };

  for (const selection of selections) {
    buckets[selection.status].push(selection);
  }

  return buckets;
}

export function getMonthKeyFromDate(value: string) {
  return value.slice(0, 7);
}
