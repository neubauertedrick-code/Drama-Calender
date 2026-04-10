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

function buildShowSummary(input: {
  id: string;
  title: string;
  shortTitle: string;
  category: string;
  district: string;
  venueName: string;
  nextDate: string;
  nextTime: string;
  platforms: string[];
  latestChangeSummary: string;
}) {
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
    poster_url: "",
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
  district: string;
  venueName: string;
  date: string;
  time: string;
}) {
  return {
    id: input.id,
    show_id: input.showId,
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
    venue: input.venueName,
    venue_name: input.venueName,
    date: input.date,
    time: input.time,
    time_label: input.time,
    starts_at: `${input.date}T${input.time}:00`,
    status: "Available",
    price: "280-880 RMB",
    booking_url: `https://example.com/booking/${input.id}`,
    detail_url: `https://example.com/events/${input.id}`,
    poster_url: "",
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
      events: [primaryEvent, tertiaryEvent],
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
  };

  return {
    currentMonth,
    updatedAt,
    primaryShow,
    secondaryShow,
    primaryEvent,
    secondaryEvent,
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
      sources: [{ key: "damai", label: "Damai", kind: "ticketing", city: "Beijing" }],
      connectors: [
        {
          key: "damai-web",
          label: "Damai Web",
          kind: "ticketing",
          city: "Beijing",
          source_key: "damai",
        },
      ],
      categories: ["Drama"],
      venues: [primaryShow.venue_name, secondaryShow.venue_name],
      districts: [primaryShow.district, secondaryShow.district],
      connector_kinds: ["ticketing"],
      stats: {
        event_count: 3,
        show_count: 2,
        new_event_count: 1,
        new_show_count: 0,
        recent_change_count: 2,
        changed_show_count: 2,
        by_source: { damai: 3 },
        by_genre: { Drama: 2 },
        by_category: { Drama: 2 },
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
      sources: [{ key: "damai", label: "Damai", kind: "ticketing", city: "Beijing" }],
      months: [currentMonth],
      selected_month: currentMonth,
      selected_source_key: "all",
      selected_category: "",
      selected_venue_name: "",
      selected_district: "",
      day_summaries: [
        {
          date: primaryEvent.date,
          event_count: 1,
          show_ids: [primaryShow.id],
          source_keys: ["damai"],
        },
        {
          date: secondaryEvent.date,
          event_count: 1,
          show_ids: [secondaryShow.id],
          source_keys: ["damai"],
        },
      ],
      events_by_date: {
        [primaryEvent.date]: [primaryEvent],
        [secondaryEvent.date]: [secondaryEvent],
      },
    },
    showsResponse: {
      generated_at: toIsoDateTime(today),
      generated_at_label: "Updated just now",
      shows: [primaryShow, secondaryShow],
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
      await route.fulfill({
        json: {
          ...fixture.calendar,
          selected_month: requestedMonth,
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
