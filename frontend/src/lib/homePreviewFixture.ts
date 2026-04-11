import type { CalendarResponse, ChangeItem, EventItem, ShowSummary, SourceOption, UserShowStateMap } from "../types";

const PREVIEW_TODAY_KEY = "2026-04-11";
const PREVIEW_SELECTED_DATE = PREVIEW_TODAY_KEY;
const PREVIEW_SOURCES: SourceOption[] = [{ key: "damai", label: "Damai", kind: "ticketing", city: "Beijing" }];
const PREVIEW_MONTHS = ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06"] as const;

type HomePreviewFixture = {
  todayKey: string;
  selectedDate: string;
  showStateById: UserShowStateMap;
  monthCalendars: Record<string, CalendarResponse | null>;
  changes: ChangeItem[];
};

function toIsoDateTime(dateKey: string, time = "10:00:00") {
  return `${dateKey}T${time}`;
}

function createPosterDataUri(title: string, accent: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${accent}" />
          <stop offset="100%" stop-color="#10151f" />
        </linearGradient>
      </defs>
      <rect width="240" height="320" rx="26" fill="url(#bg)" />
      <circle cx="182" cy="64" r="72" fill="rgba(255,255,255,0.11)" />
      <path d="M0 248 C78 218 134 208 240 168 L240 320 L0 320 Z" fill="rgba(0,0,0,0.18)" />
      <text x="20" y="52" fill="#F7F1E8" font-family="Arial, sans-serif" font-size="18" letter-spacing="4">DRAMA</text>
      <text x="20" y="236" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="34" font-weight="700">${title}</text>
      <text x="20" y="274" fill="rgba(255,255,255,0.8)" font-family="Arial, sans-serif" font-size="16">Stable preview fixture</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildShow(input: {
  id: string;
  title: string;
  shortTitle: string;
  category: string;
  district: string;
  venueName: string;
  nextDate: string;
  nextTime: string;
  latestChangeSummary: string;
  posterUrl: string;
}): ShowSummary {
  return {
    id: input.id,
    title: input.title,
    short_title: input.shortTitle,
    genre: input.category,
    category: input.category,
    source: "Damai",
    source_key: "damai",
    connector_key: "damai-web",
    connector_kind: "ticketing",
    city: "Beijing",
    district: input.district,
    venue_name: input.venueName,
    poster_url: input.posterUrl,
    detail_url: `https://example.com/shows/${input.id}`,
    booking_url: `https://example.com/booking/${input.id}`,
    cast_text: "Lead cast ensemble",
    next_event_at: `${input.nextDate}T${input.nextTime}:00`,
    next_event_date: input.nextDate,
    next_event_time: input.nextTime,
    next_event_label: `${input.nextDate} ${input.nextTime}`,
    price_summary: "280-880 RMB",
    status_summary: "Tickets available",
    venue_summary: input.venueName,
    event_count: 1,
    platform_count: 1,
    available_platforms: ["Damai"],
    has_new_event: true,
    is_new_show: false,
    latest_change_at: toIsoDateTime(input.nextDate, "08:30:00"),
    latest_change_summary: input.latestChangeSummary,
    change_count: 1,
    recent_change_summaries: [input.latestChangeSummary],
  };
}

function buildEvent(input: {
  id: string;
  show: ShowSummary;
  date: string;
  time: string;
  posterUrl?: string;
}): EventItem {
  return {
    id: input.id,
    show_id: input.show.id,
    title: input.show.title,
    short_title: input.show.short_title,
    genre: input.show.genre,
    category: input.show.category,
    source: input.show.source,
    source_key: input.show.source_key,
    connector_key: input.show.connector_key,
    connector_kind: input.show.connector_kind,
    city: input.show.city,
    district: input.show.district,
    venue: input.show.venue_name,
    venue_name: input.show.venue_name,
    date: input.date,
    time: input.time,
    time_label: input.time,
    starts_at: `${input.date}T${input.time}:00`,
    status: "Available",
    price: "280-880 RMB",
    booking_url: input.show.booking_url,
    detail_url: input.show.detail_url,
    poster_url: input.posterUrl ?? input.show.poster_url,
    description: `${input.show.short_title} performance`,
    raw_time_desc: `${input.time}-22:00`,
    source_reference: `SRC-${input.id}`,
    cast_text: input.show.cast_text,
    is_new: true,
    is_new_show: false,
  };
}

function buildChange(input: {
  id: string;
  show: ShowSummary;
  type: string;
  label: string;
  summary: string;
  detectedAt: string;
  detectedAtLabel: string;
}): ChangeItem {
  return {
    id: input.id,
    show_id: input.show.id,
    source_key: input.show.source_key,
    show_title: input.show.title,
    show_short_title: input.show.short_title,
    show_source: input.show.source,
    show_poster_url: input.show.poster_url,
    type: input.type,
    label: input.label,
    summary: input.summary,
    detected_at: input.detectedAt,
    detected_at_label: input.detectedAtLabel,
  };
}

function buildCalendarResponse(month: string, events: EventItem[]): CalendarResponse {
  const monthEvents = events
    .filter((event) => event.date.startsWith(`${month}-`))
    .sort((left, right) => `${left.date}T${left.time ?? "23:59"}`.localeCompare(`${right.date}T${right.time ?? "23:59"}`));

  const eventsByDate = monthEvents.reduce<Record<string, EventItem[]>>((accumulator, event) => {
    const bucket = accumulator[event.date];
    if (bucket) {
      bucket.push(event);
    } else {
      accumulator[event.date] = [event];
    }
    return accumulator;
  }, {});

  return {
    generated_at: toIsoDateTime(PREVIEW_TODAY_KEY, "11:30:00"),
    generated_at_label: "Stable preview fixture",
    sources: PREVIEW_SOURCES,
    months: [...PREVIEW_MONTHS],
    selected_month: month,
    selected_source_key: "all",
    selected_city: "",
    selected_category: "",
    selected_venue_name: "",
    selected_district: "",
    day_summaries: Object.entries(eventsByDate).map(([date, dayEvents]) => ({
      date,
      event_count: dayEvents.length,
      show_ids: [...new Set(dayEvents.map((event) => event.show_id))],
      source_keys: [...new Set(dayEvents.map((event) => event.source_key))],
    })),
    events_by_date: eventsByDate,
  };
}

function buildHomePreviewFixture(): HomePreviewFixture {
  const hamletPoster = createPosterDataUri("HAMLET", "#6778FF");
  const matineePoster = createPosterDataUri("MATINEE", "#D86271");
  const orchardPoster = createPosterDataUri("CHERRY", "#8E7BFF");
  const stormPoster = createPosterDataUri("TEMPEST", "#3FAF9F");

  const hamlet = buildShow({
    id: "hamlet-beijing",
    title: "Hamlet in Beijing",
    shortTitle: "Hamlet",
    category: "Drama",
    district: "Dongcheng",
    venueName: "Capital Theatre",
    nextDate: PREVIEW_TODAY_KEY,
    nextTime: "19:30",
    latestChangeSummary: "New seats released for tonight.",
    posterUrl: hamletPoster,
  });

  const cherryOrchard = buildShow({
    id: "cherry-orchard-beijing",
    title: "The Cherry Orchard",
    shortTitle: "Cherry Orchard",
    category: "Drama",
    district: "Xicheng",
    venueName: "Poly Theatre",
    nextDate: "2026-04-14",
    nextTime: "20:00",
    latestChangeSummary: "Sunday show time moved to 20:00.",
    posterUrl: orchardPoster,
  });

  const tempest = buildShow({
    id: "tempest-beijing",
    title: "The Tempest",
    shortTitle: "Tempest",
    category: "Drama",
    district: "Chaoyang",
    venueName: "National Centre Studio",
    nextDate: "2026-05-02",
    nextTime: "19:30",
    latestChangeSummary: "Second balcony seats opened.",
    posterUrl: stormPoster,
  });

  const events = [
    buildEvent({ id: "event-hamlet-preview-start", show: hamlet, date: "2026-03-31", time: "19:30" }),
    buildEvent({ id: "event-hamlet-preview-matinee", show: hamlet, date: PREVIEW_TODAY_KEY, time: "14:00", posterUrl: matineePoster }),
    buildEvent({ id: "event-hamlet-preview-main", show: hamlet, date: PREVIEW_TODAY_KEY, time: "19:30" }),
    buildEvent({ id: "event-cherry-preview-watch", show: cherryOrchard, date: PREVIEW_TODAY_KEY, time: "16:00" }),
    buildEvent({ id: "event-cherry-preview-main", show: cherryOrchard, date: "2026-04-14", time: "20:00" }),
    buildEvent({ id: "event-hamlet-preview-weekend", show: hamlet, date: "2026-04-21", time: "14:00" }),
    buildEvent({ id: "event-tempest-preview-main", show: tempest, date: "2026-05-02", time: "19:30" }),
  ];

  const changes = [
    buildChange({
      id: "change-hamlet-preview-seats",
      show: hamlet,
      type: "inventory",
      label: "Seats update",
      summary: "New seats released for Hamlet.",
      detectedAt: toIsoDateTime(PREVIEW_TODAY_KEY, "09:00:00"),
      detectedAtLabel: "Today 09:00",
    }),
    buildChange({
      id: "change-tempest-preview-balcony",
      show: tempest,
      type: "inventory",
      label: "Balcony release",
      summary: "The Tempest opened extra balcony seats.",
      detectedAt: toIsoDateTime("2026-04-10", "18:30:00"),
      detectedAtLabel: "Yesterday 18:30",
    }),
  ];

  const monthCalendars = Object.fromEntries(
    PREVIEW_MONTHS.map((month) => [month, buildCalendarResponse(month, events)]),
  ) satisfies Record<string, CalendarResponse | null>;

  return {
    todayKey: PREVIEW_TODAY_KEY,
    selectedDate: PREVIEW_SELECTED_DATE,
    showStateById: {
      [hamlet.id]: { status: "bought", updated_at: toIsoDateTime("2026-04-01", "12:00:00") },
      [cherryOrchard.id]: { status: "watch", updated_at: toIsoDateTime("2026-04-02", "09:30:00") },
      [tempest.id]: { status: "bought", updated_at: toIsoDateTime("2026-04-03", "11:15:00") },
    },
    monthCalendars,
    changes,
  };
}

export const homePreviewFixture = buildHomePreviewFixture();
