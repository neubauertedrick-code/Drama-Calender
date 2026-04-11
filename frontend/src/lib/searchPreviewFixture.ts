import type { CalendarResponse, EventItem, MetaResponse, ShowSummary, SourceOption, UserShowStateMap } from "../types";
import type { BrowseFilters } from "./api";

const PREVIEW_MONTHS = ["2026-04", "2026-05", "2026-06"] as const;
const PREVIEW_CURRENT_MONTH = "2026-04";
const PREVIEW_SOURCES: SourceOption[] = [
  { key: "damai", label: "大麦", kind: "ticketing", city: "全国", province: "全国" },
  { key: "maoyan", label: "猫眼", kind: "ticketing", city: "全国", province: "全国" },
];

type PreviewShowInput = {
  id: string;
  title: string;
  shortTitle: string;
  category: string;
  city: string;
  district: string;
  venueName: string;
  posterAccent: string;
  nextDate: string;
  nextTime: string;
  castText: string;
  sourceKey?: string;
  sourceLabel?: string;
};

type PreviewEventInput = {
  id: string;
  showId: string;
  date: string;
  time: string;
  price: string;
  status: string;
};

type SearchPreviewFixture = {
  currentMonth: string;
  meta: Pick<MetaResponse, "months" | "cities" | "categories" | "districts" | "venues">;
  monthCalendars: Record<string, CalendarResponse | null>;
  showStateById: UserShowStateMap;
  resolveCalendar: (filters: BrowseFilters) => CalendarResponse | null;
};

function createPosterDataUri(title: string, accent: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${accent}" />
          <stop offset="100%" stop-color="#10151f" />
        </linearGradient>
      </defs>
      <rect width="240" height="320" rx="28" fill="url(#bg)" />
      <circle cx="188" cy="72" r="66" fill="rgba(255,255,255,0.12)" />
      <path d="M0 250 C60 220 120 210 240 170 L240 320 L0 320 Z" fill="rgba(0,0,0,0.18)" />
      <text x="20" y="58" fill="#F8F4ED" font-family="Arial, sans-serif" font-size="18" letter-spacing="4">DRAMA</text>
      <text x="20" y="238" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="32" font-weight="700">${title}</text>
      <text x="20" y="272" fill="rgba(255,255,255,0.78)" font-family="Arial, sans-serif" font-size="16">National preview</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildShow(input: PreviewShowInput): ShowSummary {
  return {
    id: input.id,
    title: input.title,
    short_title: input.shortTitle,
    genre: input.category,
    category: input.category,
    source: input.sourceLabel ?? "大麦",
    source_key: input.sourceKey ?? "damai",
    connector_key: `${input.sourceKey ?? "damai"}-preview`,
    connector_kind: "ticketing",
    city: input.city,
    district: input.district,
    venue_name: input.venueName,
    poster_url: createPosterDataUri(input.shortTitle.toUpperCase().slice(0, 12), input.posterAccent),
    detail_url: `https://example.com/shows/${input.id}`,
    booking_url: `https://example.com/booking/${input.id}`,
    cast_text: input.castText,
    next_event_at: `${input.nextDate}T${input.nextTime}:00`,
    next_event_date: input.nextDate,
    next_event_time: input.nextTime,
    next_event_label: `${input.nextDate} ${input.nextTime}`,
    price_summary: "280-1080 RMB",
    status_summary: "售票中",
    venue_summary: `${input.city} · ${input.venueName}`,
    event_count: 2,
    platform_count: 1,
    available_platforms: [input.sourceLabel ?? "大麦"],
    has_new_event: true,
    is_new_show: false,
    latest_change_at: `${input.nextDate}T08:30:00`,
    latest_change_summary: "预览数据：用于全国 Search 骨架联调。",
    change_count: 1,
    recent_change_summaries: ["预览数据：用于全国 Search 骨架联调。"],
  };
}

function buildEvent(show: ShowSummary, input: PreviewEventInput): EventItem {
  return {
    id: input.id,
    show_id: show.id,
    title: show.title,
    short_title: show.short_title,
    genre: show.genre,
    category: show.category,
    source: show.source,
    source_key: show.source_key,
    connector_key: show.connector_key,
    connector_kind: show.connector_kind,
    city: show.city,
    district: show.district,
    venue: show.venue_name,
    venue_name: show.venue_name,
    date: input.date,
    time: input.time,
    time_label: input.time,
    starts_at: `${input.date}T${input.time}:00`,
    status: input.status,
    price: input.price,
    booking_url: show.booking_url,
    detail_url: show.detail_url,
    poster_url: show.poster_url,
    description: `${show.short_title} preview event`,
    raw_time_desc: `${input.time}-22:00`,
    source_reference: `SRC-${input.id}`,
    cast_text: show.cast_text,
    is_new: true,
    is_new_show: false,
  };
}

function buildCalendarResponse(month: string, events: EventItem[], filters: BrowseFilters = {}): CalendarResponse {
  const monthEvents = events.filter((event) => event.date.startsWith(`${month}-`));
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
    generated_at: "2026-04-12T11:00:00",
    generated_at_label: "Stable preview fixture",
    sources: PREVIEW_SOURCES,
    months: [...PREVIEW_MONTHS],
    selected_month: month,
    selected_source_key: "all",
    selected_city: filters.city ?? "",
    selected_category: filters.category ?? "",
    selected_venue_name: filters.venueName ?? "",
    selected_district: filters.district ?? "",
    day_summaries: Object.entries(eventsByDate).map(([date, dayEvents]) => ({
      date,
      event_count: dayEvents.length,
      show_ids: [...new Set(dayEvents.map((event) => event.show_id))],
      source_keys: [...new Set(dayEvents.map((event) => event.source_key))],
    })),
    events_by_date: eventsByDate,
  };
}

function uniqueValues(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

function buildSearchPreviewFixture(): SearchPreviewFixture {
  const hamlet = buildShow({
    id: "hamlet-beijing",
    title: "Hamlet in Beijing",
    shortTitle: "Hamlet",
    category: "话剧",
    city: "北京",
    district: "东城区",
    venueName: "首都剧场",
    posterAccent: "#6778FF",
    nextDate: "2026-04-12",
    nextTime: "19:30",
    castText: "蒋奇明、邱炯炯",
  });

  const phantom = buildShow({
    id: "phantom-shanghai",
    title: "The Phantom of the Opera",
    shortTitle: "Phantom",
    category: "音乐剧",
    city: "上海",
    district: "黄浦区",
    venueName: "上海大剧院",
    posterAccent: "#8B6AF4",
    nextDate: "2026-04-16",
    nextTime: "19:30",
    castText: "Anna Green、Li Wei",
    sourceKey: "maoyan",
    sourceLabel: "猫眼",
  });

  const matilda = buildShow({
    id: "matilda-guangzhou",
    title: "Matilda in Guangzhou",
    shortTitle: "Matilda",
    category: "音乐剧",
    city: "广州",
    district: "天河区",
    venueName: "广州大剧院",
    posterAccent: "#4AB8A8",
    nextDate: "2026-04-21",
    nextTime: "20:00",
    castText: "陈姝、黄宇航",
  });

  const river = buildShow({
    id: "river-shenzhen",
    title: "River and Moonlight",
    shortTitle: "River",
    category: "音乐现场",
    city: "深圳",
    district: "福田区",
    venueName: "深圳保利剧院",
    posterAccent: "#D86271",
    nextDate: "2026-05-03",
    nextTime: "14:30",
    castText: "王清和、秦朗",
  });

  const events = [
    buildEvent(hamlet, {
      id: "event-hamlet-preview-1",
      date: "2026-04-12",
      time: "14:00",
      price: "380-880 RMB",
      status: "余票紧张",
      showId: hamlet.id,
    }),
    buildEvent(hamlet, {
      id: "event-hamlet-preview-2",
      date: "2026-04-12",
      time: "19:30",
      price: "380-980 RMB",
      status: "售票中",
      showId: hamlet.id,
    }),
    buildEvent(phantom, {
      id: "event-phantom-preview-1",
      date: "2026-04-16",
      time: "19:30",
      price: "480-1280 RMB",
      status: "售票中",
      showId: phantom.id,
    }),
    buildEvent(phantom, {
      id: "event-phantom-preview-2",
      date: "2026-04-18",
      time: "14:30",
      price: "480-1280 RMB",
      status: "加场开售",
      showId: phantom.id,
    }),
    buildEvent(matilda, {
      id: "event-matilda-preview-1",
      date: "2026-04-21",
      time: "20:00",
      price: "280-880 RMB",
      status: "售票中",
      showId: matilda.id,
    }),
    buildEvent(matilda, {
      id: "event-matilda-preview-2",
      date: "2026-04-24",
      time: "15:00",
      price: "280-880 RMB",
      status: "周末场次增加",
      showId: matilda.id,
    }),
    buildEvent(river, {
      id: "event-river-preview-1",
      date: "2026-05-03",
      time: "14:30",
      price: "480-1080 RMB",
      status: "售票中",
      showId: river.id,
    }),
    buildEvent(river, {
      id: "event-river-preview-2",
      date: "2026-05-10",
      time: "19:30",
      price: "480-1080 RMB",
      status: "售票中",
      showId: river.id,
    }),
  ];

  const resolveCalendar = (filters: BrowseFilters) => {
    const month = filters.month ?? PREVIEW_CURRENT_MONTH;
    const scopedEvents = events.filter((event) => {
      if (!event.date.startsWith(`${month}-`)) {
        return false;
      }
      if (filters.city && event.city !== filters.city) {
        return false;
      }
      if (filters.category && event.category !== filters.category) {
        return false;
      }
      if (filters.district && event.district !== filters.district) {
        return false;
      }
      if (filters.venueName && event.venue_name !== filters.venueName) {
        return false;
      }
      return true;
    });

    return buildCalendarResponse(month, scopedEvents, filters);
  };

  return {
    currentMonth: PREVIEW_CURRENT_MONTH,
    meta: {
      months: [...PREVIEW_MONTHS],
      cities: ["北京", "上海", "广州", "深圳"],
      categories: uniqueValues(events.map((event) => event.category)),
      districts: uniqueValues(events.map((event) => event.district)),
      venues: uniqueValues(events.map((event) => event.venue_name)),
    },
    monthCalendars: Object.fromEntries(PREVIEW_MONTHS.map((month) => [month, buildCalendarResponse(month, events)])),
    resolveCalendar,
    showStateById: {
      [hamlet.id]: { status: "bought", updated_at: "2026-04-03T12:00:00" },
      [phantom.id]: { status: "watch", updated_at: "2026-04-04T09:30:00" },
      [matilda.id]: { status: "watch", updated_at: "2026-04-05T11:00:00" },
      [river.id]: { status: "seen", updated_at: "2026-04-06T10:00:00" },
    },
  };
}

export const searchPreviewFixture = buildSearchPreviewFixture();
