import type { Page } from "@playwright/test";

const STORAGE_KEY = "beijing-performance-calendar-mobile-v3";

type ShowStatus = "watch" | "bought" | "seen";

type PersistedShowState = {
  status: ShowStatus;
  updated_at: string;
};

type PersistedPreferences = {
  home_district: string;
  preferred_districts: string[];
  followed_people: string[];
  preferred_categories: string[];
};

type BootstrapOptions = {
  showStates?: Record<string, PersistedShowState>;
  preferences?: PersistedPreferences;
};

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toMonthKey(date: Date) {
  return toDateKey(date).slice(0, 7);
}

function toIsoDateTime(date: Date, time = "19:30:00") {
  return `${toDateKey(date)}T${time}`;
}

function createPosterDataUri(title: string, accent: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${accent}" />
          <stop offset="100%" stop-color="#11151d" />
        </linearGradient>
      </defs>
      <rect width="240" height="320" rx="28" fill="url(#bg)" />
      <circle cx="188" cy="72" r="66" fill="rgba(255,255,255,0.12)" />
      <path d="M0 250 C60 220 120 210 240 170 L240 320 L0 320 Z" fill="rgba(0,0,0,0.18)" />
      <text x="20" y="56" fill="#F8F4ED" font-family="Arial, sans-serif" font-size="18" letter-spacing="4">DRAMA</text>
      <text x="20" y="238" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="34" font-weight="700">${title}</text>
      <text x="20" y="274" fill="rgba(255,255,255,0.78)" font-family="Arial, sans-serif" font-size="16">Smoke fixture poster</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildShowSummary(input: {
  id: string;
  title: string;
  shortTitle: string;
  category: string;
  city?: string;
  district: string;
  venueName: string;
  nextDate: string;
  nextTime: string;
  platforms: string[];
  latestChangeSummary: string;
  posterUrl: string;
  sourceKey?: string;
  sourceLabel?: string;
}) {
  return {
    id: input.id,
    title: input.title,
    short_title: input.shortTitle,
    genre: input.category,
    category: input.category,
    source: input.sourceLabel ?? "Damai",
    source_key: input.sourceKey ?? "damai",
    connector_key: `${input.sourceKey ?? "damai"}-web`,
    connector_kind: "ticketing",
    city: input.city ?? "Beijing",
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
    event_count: 2,
    platform_count: input.platforms.length,
    available_platforms: input.platforms,
    has_new_event: true,
    is_new_show: false,
    latest_change_at: `${input.nextDate}T08:00:00`,
    latest_change_summary: input.latestChangeSummary,
    change_count: 2,
    recent_change_summaries: [input.latestChangeSummary],
  };
}

function buildEvent(input: {
  id: string;
  showId: string;
  title: string;
  shortTitle: string;
  category: string;
  city?: string;
  district: string;
  venueName: string;
  date: string;
  time: string;
  posterUrl: string;
  sourceKey?: string;
  sourceLabel?: string;
  status?: string;
  price?: string;
}) {
  return {
    id: input.id,
    show_id: input.showId,
    title: input.title,
    short_title: input.shortTitle,
    genre: input.category,
    category: input.category,
    source: input.sourceLabel ?? "Damai",
    source_key: input.sourceKey ?? "damai",
    connector_key: `${input.sourceKey ?? "damai"}-web`,
    connector_kind: "ticketing",
    city: input.city ?? "Beijing",
    district: input.district,
    venue: input.venueName,
    venue_name: input.venueName,
    date: input.date,
    time: input.time,
    time_label: input.time,
    starts_at: `${input.date}T${input.time}:00`,
    status: input.status ?? "Available",
    price: input.price ?? "280-880 RMB",
    booking_url: `https://example.com/booking/${input.id}`,
    detail_url: `https://example.com/events/${input.id}`,
    poster_url: input.posterUrl,
    description: `${input.shortTitle} performance`,
    raw_time_desc: `${input.time}-22:00`,
    source_reference: `SRC-${input.id}`,
    cast_text: "Lead cast ensemble",
    is_new: true,
    is_new_show: false,
  };
}

function buildFixture() {
  const today = startOfDay(new Date());
  const currentMonth = toMonthKey(today);
  const primaryDate = toDateKey(today);
  const secondaryDate = toDateKey(addDays(today, 3));
  const tertiaryDate = toDateKey(addDays(today, 10));
  const updatedAt = toIsoDateTime(addDays(today, -1), "12:00:00");
  const primaryPoster = createPosterDataUri("HAMLET", "#6778FF");
  const bonusPoster = createPosterDataUri("MATINEE", "#D86271");
  const secondaryPoster = createPosterDataUri("CHERRY", "#8B6AF4");
  const tertiaryPoster = createPosterDataUri("WEEKEND", "#4FBFAD");

  const primaryShow = buildShowSummary({
    id: "hamlet-beijing",
    title: "Hamlet in Beijing",
    shortTitle: "Hamlet",
    category: "Drama",
    district: "Dongcheng",
    venueName: "Capital Theatre",
    nextDate: primaryDate,
    nextTime: "19:30",
    platforms: ["Damai", "Maoyan"],
    latestChangeSummary: "New seats released for tonight.",
    posterUrl: primaryPoster,
  });

  const secondaryShow = buildShowSummary({
    id: "cherry-orchard-beijing",
    title: "The Cherry Orchard",
    shortTitle: "Cherry Orchard",
    category: "Drama",
    district: "Xicheng",
    venueName: "Poly Theatre",
    nextDate: secondaryDate,
    nextTime: "20:00",
    platforms: ["Damai"],
    latestChangeSummary: "Weekend show time updated.",
    posterUrl: secondaryPoster,
  });

  const shanghaiPoster = createPosterDataUri("PHANTOM", "#5B77F8");
  const shanghaiShow = buildShowSummary({
    id: "phantom-shanghai",
    title: "The Phantom of the Opera",
    shortTitle: "Phantom",
    category: "Musical",
    city: "Shanghai",
    district: "Huangpu",
    venueName: "Shanghai Grand Theatre",
    nextDate: secondaryDate,
    nextTime: "19:30",
    platforms: ["Maoyan"],
    latestChangeSummary: "Shanghai weekend block opened.",
    posterUrl: shanghaiPoster,
    sourceKey: "maoyan",
    sourceLabel: "Maoyan",
  });

  const primaryEvent = buildEvent({
    id: "event-hamlet-main",
    showId: primaryShow.id,
    title: primaryShow.title,
    shortTitle: primaryShow.short_title,
    category: primaryShow.category,
    district: primaryShow.district,
    venueName: primaryShow.venue_name,
    date: primaryDate,
    time: "19:30",
    posterUrl: primaryPoster,
  });

  const bonusEvent = buildEvent({
    id: "event-hamlet-matinee",
    showId: primaryShow.id,
    title: primaryShow.title,
    shortTitle: primaryShow.short_title,
    category: primaryShow.category,
    district: primaryShow.district,
    venueName: primaryShow.venue_name,
    date: primaryDate,
    time: "14:00",
    posterUrl: bonusPoster,
  });

  const secondaryEvent = buildEvent({
    id: "event-cherry-main",
    showId: secondaryShow.id,
    title: secondaryShow.title,
    shortTitle: secondaryShow.short_title,
    category: secondaryShow.category,
    district: secondaryShow.district,
    venueName: secondaryShow.venue_name,
    date: secondaryDate,
    time: "20:00",
    posterUrl: secondaryPoster,
  });

  const watchEvent = buildEvent({
    id: "event-cherry-watch",
    showId: secondaryShow.id,
    title: secondaryShow.title,
    shortTitle: secondaryShow.short_title,
    category: secondaryShow.category,
    district: secondaryShow.district,
    venueName: secondaryShow.venue_name,
    date: primaryDate,
    time: "16:00",
    posterUrl: secondaryPoster,
  });

  const tertiaryEvent = buildEvent({
    id: "event-hamlet-weekend",
    showId: primaryShow.id,
    title: primaryShow.title,
    shortTitle: primaryShow.short_title,
    category: primaryShow.category,
    district: primaryShow.district,
    venueName: primaryShow.venue_name,
    date: tertiaryDate,
    time: "14:00",
    posterUrl: tertiaryPoster,
  });

  const shanghaiEvent = buildEvent({
    id: "event-phantom-main",
    showId: shanghaiShow.id,
    title: shanghaiShow.title,
    shortTitle: shanghaiShow.short_title,
    category: shanghaiShow.category,
    city: shanghaiShow.city,
    district: shanghaiShow.district,
    venueName: shanghaiShow.venue_name,
    date: secondaryDate,
    time: "19:30",
    posterUrl: shanghaiPoster,
    sourceKey: "maoyan",
    sourceLabel: "Maoyan",
    price: "480-1280 RMB",
  });

  const primaryChange = {
    id: "change-hamlet-seats",
    show_id: primaryShow.id,
    source_key: "damai",
    show_title: primaryShow.title,
    show_short_title: primaryShow.short_title,
    show_source: primaryShow.source,
    show_poster_url: primaryShow.poster_url,
    type: "inventory",
    label: "Seats update",
    summary: "New seats released for Hamlet.",
    detected_at: toIsoDateTime(today, "09:00:00"),
    detected_at_label: "Today 09:00",
  };

  const secondaryChange = {
    id: "change-cherry-time",
    show_id: secondaryShow.id,
    source_key: "damai",
    show_title: secondaryShow.title,
    show_short_title: secondaryShow.short_title,
    show_source: secondaryShow.source,
    show_poster_url: secondaryShow.poster_url,
    type: "schedule",
    label: "Schedule update",
    summary: "Sunday show time moved to 20:00.",
    detected_at: toIsoDateTime(addDays(today, -1), "18:30:00"),
    detected_at_label: "Yesterday 18:30",
  };

  const detailsById = {
    [primaryShow.id]: {
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      show: primaryShow,
      events: [bonusEvent, primaryEvent, tertiaryEvent],
      changes: [primaryChange],
      ticketing_offers: [
        {
          id: "offer-hamlet-damai",
          show_id: primaryShow.id,
          event_id: primaryEvent.id,
          source_key: "damai",
          connector_key: "damai-web",
          connector_kind: "ticketing",
          platform_key: "damai",
          platform_name: "Damai",
          booking_url: "https://example.com/booking/offer-hamlet-damai",
          seat_map_url: "https://example.com/seats/offer-hamlet-damai",
          price_summary: "280 / 480 / 880 RMB",
          price_min: 280,
          price_max: 880,
          status: "Available",
          captured_at: toIsoDateTime(today, "10:15:00"),
          ticket_tiers: [
            { label: "Balcony", price: 280, price_text: "280 RMB", status: "Available" },
            { label: "Stalls", price: 480, price_text: "480 RMB", status: "Available" },
          ],
          date: primaryEvent.date,
          time: primaryEvent.time,
          time_label: primaryEvent.time_label,
          venue_name: primaryEvent.venue_name,
          district: primaryEvent.district,
          category: primaryEvent.category,
          title: primaryEvent.title,
          short_title: primaryEvent.short_title,
        },
      ],
      price_snapshots: [
        {
          id: 1,
          show_id: primaryShow.id,
          event_id: primaryEvent.id,
          platform: "damai",
          platform_name: "Damai",
          price_summary: "280 / 480 / 880 RMB",
          price_min: 280,
          price_max: 880,
          status: "Available",
          captured_at: toIsoDateTime(today, "10:15:00"),
          date: primaryEvent.date,
          time: primaryEvent.time,
          time_label: primaryEvent.time_label,
          venue: primaryEvent.venue_name,
          title: primaryEvent.title,
          short_title: primaryEvent.short_title,
        },
      ],
      signals: [
        {
          id: "signal-hamlet-social",
          show_id: primaryShow.id,
          source_type: "social",
          source_name: "Official Weibo",
          channel: "post",
          title: "Hamlet added a weekend matinee",
          summary: "Organizer announced an extra matinee for next weekend.",
          url: "https://example.com/signals/hamlet",
          captured_at: toIsoDateTime(today, "08:00:00"),
          published_at: toIsoDateTime(today, "07:45:00"),
          credibility_level: "high",
          match_status: "matched",
        },
      ],
    },
    [secondaryShow.id]: {
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      show: secondaryShow,
      events: [secondaryEvent],
      changes: [secondaryChange],
      ticketing_offers: [],
      price_snapshots: [],
      signals: [],
    },
    [shanghaiShow.id]: {
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      show: shanghaiShow,
      events: [shanghaiEvent],
      changes: [],
      ticketing_offers: [],
      price_snapshots: [],
      signals: [],
    },
  };

  return {
    currentMonth,
    updatedAt,
    primaryShow,
    secondaryShow,
    shanghaiShow,
    primaryEvent,
    bonusEvent,
    secondaryEvent,
    shanghaiEvent,
    watchEvent,
    tertiaryEvent,
    primaryChange,
    secondaryChange,
    defaultPreferences: {
      home_district: "",
      preferred_districts: ["Dongcheng"],
      followed_people: ["Lead Actor"],
      preferred_categories: ["Drama"],
    },
    meta: {
      app_title: "Beijing Performance Calendar",
      app_description: "Smoke-test metadata",
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      sources: [
        { key: "damai", label: "Damai", kind: "ticketing", city: "Beijing", province: "Beijing" },
        { key: "maoyan", label: "Maoyan", kind: "ticketing", city: "Shanghai", province: "Shanghai" },
      ],
      connectors: [
        {
          key: "damai-web",
          label: "Damai Web",
          kind: "ticketing",
          city: "Beijing",
          source_key: "damai",
        },
        {
          key: "maoyan-web",
          label: "Maoyan Web",
          kind: "ticketing",
          city: "Shanghai",
          source_key: "maoyan",
        },
      ],
      cities: ["Beijing", "Shanghai"],
      categories: ["Drama", "Musical"],
      venues: [primaryShow.venue_name, secondaryShow.venue_name, shanghaiShow.venue_name],
      districts: [primaryShow.district, secondaryShow.district, shanghaiShow.district],
      connector_kinds: ["ticketing"],
      stats: {
        event_count: 5,
        show_count: 3,
        new_event_count: 1,
        new_show_count: 0,
        recent_change_count: 2,
        changed_show_count: 2,
        by_source: { damai: 4, maoyan: 1 },
        by_genre: { Drama: 2, Musical: 1 },
        by_category: { Drama: 2, Musical: 1 },
      },
      months: [currentMonth],
      notes: ["Smoke-test fixture"],
      latest_sync: {
        status: "completed",
        started_at: toIsoDateTime(addDays(today, -1), "07:00:00"),
        completed_at: toIsoDateTime(addDays(today, -1), "07:02:00"),
        error_message: "",
      },
    },
    calendar: {
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      sources: [
        { key: "damai", label: "Damai", kind: "ticketing", city: "Beijing", province: "Beijing" },
        { key: "maoyan", label: "Maoyan", kind: "ticketing", city: "Shanghai", province: "Shanghai" },
      ],
      months: [currentMonth],
      selected_month: currentMonth,
      selected_source_key: "all",
      selected_city: "",
      selected_category: "",
      selected_venue_name: "",
      selected_district: "",
      day_summaries: [
        {
          date: primaryEvent.date,
          event_count: 3,
          show_ids: [primaryShow.id, secondaryShow.id],
          source_keys: ["damai"],
        },
        {
          date: secondaryEvent.date,
          event_count: 2,
          show_ids: [secondaryShow.id, shanghaiShow.id],
          source_keys: ["damai", "maoyan"],
        },
        {
          date: tertiaryEvent.date,
          event_count: 1,
          show_ids: [primaryShow.id],
          source_keys: ["damai"],
        },
      ],
      events_by_date: {
        [primaryEvent.date]: [bonusEvent, watchEvent, primaryEvent],
        [secondaryEvent.date]: [secondaryEvent, shanghaiEvent],
        [tertiaryEvent.date]: [tertiaryEvent],
      },
    },
    showsResponse: {
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      shows: [primaryShow, secondaryShow, shanghaiShow],
    },
    changesResponse: {
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      changes: [primaryChange, secondaryChange],
    },
    detailsById,
  };
}

export type SmokeAppFixture = ReturnType<typeof buildFixture>;

export async function bootstrapSmokeApp(page: Page, options: BootstrapOptions = {}) {
  const fixture = buildFixture();

  const storageValue = JSON.stringify({
    show_states: options.showStates ?? {},
    preferences: options.preferences ?? fixture.defaultPreferences,
  });

  await page.addInitScript(
    ({ storageKey, serializedValue }) => {
      window.localStorage.setItem(storageKey, serializedValue);
    },
    {
      storageKey: STORAGE_KEY,
      serializedValue: storageValue,
    },
  );

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const { pathname } = url;

    if (pathname === "/api/meta") {
      await route.fulfill({ json: fixture.meta });
      return;
    }

    if (pathname === "/api/calendar") {
      const requestedMonth = url.searchParams.get("month") ?? fixture.currentMonth;
      const requestedCity = url.searchParams.get("city");
      const requestedCategory = url.searchParams.get("category");
      const requestedDistrict = url.searchParams.get("district");
      const requestedVenueName = url.searchParams.get("venue_name");
      const allEvents = Object.values(fixture.calendar.events_by_date).flat();
      const monthEvents = allEvents.filter((event) => {
        if (!event.date.startsWith(`${requestedMonth}-`)) {
          return false;
        }
        if (requestedCity && event.city !== requestedCity) {
          return false;
        }
        if (requestedCategory && event.category !== requestedCategory) {
          return false;
        }
        if (requestedDistrict && event.district !== requestedDistrict) {
          return false;
        }
        if (requestedVenueName && event.venue_name !== requestedVenueName) {
          return false;
        }
        return true;
      });
      const eventsByDate = monthEvents.reduce<Record<string, (typeof monthEvents)[number][]>>((accumulator, event) => {
        const bucket = accumulator[event.date];
        if (bucket) {
          bucket.push(event);
        } else {
          accumulator[event.date] = [event];
        }
        return accumulator;
      }, {});

      await route.fulfill({
        json: {
          ...fixture.calendar,
          selected_month: requestedMonth,
          selected_city: requestedCity ?? "",
          selected_category: requestedCategory ?? "",
          selected_venue_name: requestedVenueName ?? "",
          selected_district: requestedDistrict ?? "",
          day_summaries: Object.entries(eventsByDate).map(([date, dayEvents]) => ({
            date,
            event_count: dayEvents.length,
            show_ids: [...new Set(dayEvents.map((event) => event.show_id))],
            source_keys: [...new Set(dayEvents.map((event) => event.source_key))],
          })),
          events_by_date: eventsByDate,
        },
      });
      return;
    }

    if (pathname === "/api/shows") {
      await route.fulfill({ json: fixture.showsResponse });
      return;
    }

    if (pathname.startsWith("/api/shows/")) {
      const showId = decodeURIComponent(pathname.replace("/api/shows/", ""));
      const detail = fixture.detailsById[showId as keyof typeof fixture.detailsById];

      await route.fulfill(
        detail
          ? { json: detail }
          : {
              status: 404,
              contentType: "application/json",
              body: JSON.stringify({ detail: "Not found" }),
            },
      );
      return;
    }

    if (pathname === "/api/changes") {
      await route.fulfill({ json: fixture.changesResponse });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ detail: `Unhandled mock route: ${pathname}` }),
    });
  });

  return fixture;
}
