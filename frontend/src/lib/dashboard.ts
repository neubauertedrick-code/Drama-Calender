import type {
  CalendarCellModel,
  CalendarResponse,
  ChangeItem,
  ChangeTimelineGroup,
  EventItem,
  PersonalCalendarListItem,
  PersonalCalendarMonthCell,
  PersonalCalendarWeekLaneItem,
  PersonalShowCardModel,
  ShowSummary,
  UserShowStateMap,
  UserShowStatus,
} from "../types";

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const DEFAULT_EVENT_DURATION = 150;

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function parseDateValue(value?: string | null) {
  if (!value) {
    return null;
  }

  const normalized = value.length === 10 ? `${value}T00:00:00` : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function toDateValue(value?: string | null) {
  return parseDateValue(value)?.getTime() ?? Number.POSITIVE_INFINITY;
}

function toMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function startOfWeek(date: Date) {
  const next = startOfDay(date);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

function addDays(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function getStatusPriority(status: UserShowStatus | null) {
  switch (status) {
    case "bought":
      return 0;
    case "watch":
      return 1;
    case "seen":
      return 2;
    default:
      return 3;
  }
}

function getEventStatus(event: EventItem, showStateById: UserShowStateMap): UserShowStatus | null {
  return showStateById[event.show_id]?.status ?? null;
}

function getPersonalStatus(event: EventItem, showStateById: UserShowStateMap) {
  const status = getEventStatus(event, showStateById);
  return status === "watch" || status === "bought" ? status : null;
}

function isWithinWindow(dateKey: string, startDateKey: string, endDateKey: string) {
  return dateKey >= startDateKey && dateKey <= endDateKey;
}

function sortEvents(left: EventItem, right: EventItem, showStateById: UserShowStateMap) {
  const leftStatus = getEventStatus(left, showStateById);
  const rightStatus = getEventStatus(right, showStateById);
  return (
    toDateValue(left.starts_at || `${left.date}T${left.time ?? "23:59:00"}`) -
      toDateValue(right.starts_at || `${right.date}T${right.time ?? "23:59:00"}`) ||
    getStatusPriority(leftStatus) - getStatusPriority(rightStatus) ||
    left.title.localeCompare(right.title, "zh-CN")
  );
}

function parseTimeToMinutes(value?: string | null) {
  if (!value) {
    return null;
  }

  const matched = value.match(/(\d{1,2}):(\d{2})/);
  if (!matched) {
    return null;
  }

  const hours = Number(matched[1]);
  const minutes = Number(matched[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null;
  }

  return hours * 60 + minutes;
}

function parseDurationMinutes(event: EventItem) {
  const source = event.raw_time_desc || event.time_label || "";
  const matches = [...source.matchAll(/(\d{1,2}):(\d{2})/g)];
  if (matches.length >= 2) {
    const start = parseTimeToMinutes(`${matches[0][1]}:${matches[0][2]}`);
    const end = parseTimeToMinutes(`${matches[1][1]}:${matches[1][2]}`);
    if (start !== null && end !== null && end > start) {
      return end - start;
    }
  }
  return DEFAULT_EVENT_DURATION;
}

function getChangePriority(change: ChangeItem) {
  const probe = [change.type, change.label, change.summary].join(" ");

  if (["开票", "开售", "补票", "降价", "加场", "售罄", "新增"].some((keyword) => probe.includes(keyword))) {
    return 0;
  }

  if (["时间", "场次", "调档", "调整", "变更", "延期", "取消", "换卡"].some((keyword) => probe.includes(keyword))) {
    return 1;
  }

  return 2;
}

function collectUniqueEvents(calendars: Record<string, CalendarResponse | null>) {
  const unique = new Map<string, EventItem>();

  for (const response of Object.values(calendars)) {
    if (!response) {
      continue;
    }

    for (const events of Object.values(response.events_by_date)) {
      for (const event of events) {
        if (!unique.has(event.id)) {
          unique.set(event.id, event);
        }
      }
    }
  }

  return [...unique.values()];
}

export function getTodayKey() {
  return toDateKey(startOfDay(new Date()));
}

export function getCurrentMonthKey() {
  return toMonthKey(new Date());
}

export function addMonthsToKey(monthKey: string, amount: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const next = new Date(year, month - 1 + amount, 1);
  return toMonthKey(next);
}

export function getMonthWindowKeys(monthKey: string) {
  if (!monthKey) {
    return [];
  }

  return [addMonthsToKey(monthKey, -1), monthKey, addMonthsToKey(monthKey, 1)].filter(
    (item, index, items) => item && items.indexOf(item) === index,
  );
}

export function getWeekDateKeys(dateKey: string) {
  const anchor = parseDateValue(dateKey) ?? new Date();
  const firstDay = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, index) => toDateKey(addDays(firstDay, index)));
}

export function getDaysUntil(value?: string | null) {
  const parsed = parseDateValue(value);
  if (!parsed) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.floor((startOfDay(parsed).getTime() - startOfDay(new Date()).getTime()) / DAY_IN_MS);
}

export function formatCountdown(daysUntil: number) {
  if (!Number.isFinite(daysUntil)) {
    return "时间待定";
  }
  if (daysUntil < 0) {
    return "已开演";
  }
  if (daysUntil === 0) {
    return "今天可看";
  }
  if (daysUntil === 1) {
    return "还有 1 天";
  }
  return `还有 ${daysUntil} 天`;
}

export function findBestSelectedDate(
  month: string,
  _calendar: CalendarResponse | null,
  _showStateById: UserShowStateMap,
  currentSelectedDate: string,
) {
  if (currentSelectedDate && currentSelectedDate.startsWith(month)) {
    return currentSelectedDate;
  }

  const todayKey = getTodayKey();
  if (todayKey.startsWith(month)) {
    return todayKey;
  }

  return `${month}-01`;
}

export function buildCalendarCells(month: string, calendar: CalendarResponse | null, showStateById: UserShowStateMap): Array<CalendarCellModel | null> {
  if (!month) {
    return [];
  }

  const [year, monthValue] = month.split("-").map(Number);
  const firstDay = new Date(year, monthValue - 1, 1);
  const lastDay = new Date(year, monthValue, 0);
  const leading = Array.from({ length: firstDay.getDay() }, () => null);

  const days = Array.from({ length: lastDay.getDate() }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, "0")}`;
    const dayEvents = calendar?.events_by_date[date] ?? [];

    const markerTone = dayEvents.some((event) => getEventStatus(event, showStateById) === "bought")
      ? "bought"
      : dayEvents.some((event) => getEventStatus(event, showStateById) === "watch")
        ? "watch"
        : dayEvents.length > 0 && getDaysUntil(date) >= 0 && getDaysUntil(date) <= 7
          ? "soon"
          : null;

    const markerLabel =
      markerTone === "bought"
        ? "已买"
        : markerTone === "watch"
          ? "想看"
          : markerTone === "soon"
            ? "本周"
            : "";

    return {
      date,
      event_count: dayEvents.length,
      marker_label: markerLabel,
      marker_tone: markerTone,
    } satisfies CalendarCellModel;
  });

  return [...leading, ...days];
}

export function buildPersonalCalendarMonthCells(
  month: string,
  calendar: CalendarResponse | null,
  showStateById: UserShowStateMap,
): Array<PersonalCalendarMonthCell | null> {
  if (!month) {
    return [];
  }

  const [year, monthValue] = month.split("-").map(Number);
  const firstDay = new Date(year, monthValue - 1, 1);
  const lastDay = new Date(year, monthValue, 0);
  const leading = Array.from({ length: firstDay.getDay() }, () => null);

  const days = Array.from({ length: lastDay.getDate() }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, "0")}`;
    const personalEvents = (calendar?.events_by_date[date] ?? []).filter((event) => getPersonalStatus(event, showStateById));
    const boughtCount = personalEvents.filter((event) => getPersonalStatus(event, showStateById) === "bought").length;
    const watchCount = personalEvents.filter((event) => getPersonalStatus(event, showStateById) === "watch").length;

    return {
      date,
      event_count: personalEvents.length,
      bought_count: boughtCount,
      watch_count: watchCount,
      marker_label: boughtCount ? "已买" : watchCount ? "想看" : "",
      marker_tone: boughtCount ? "bought" : watchCount ? "watch" : null,
    } satisfies PersonalCalendarMonthCell;
  });

  return [...leading, ...days];
}

export function buildPersonalCalendarListItems(
  calendars: Record<string, CalendarResponse | null>,
  showStateById: UserShowStateMap,
  startDateKey: string,
  windowDays = 30,
): PersonalCalendarListItem[] {
  const startDate = parseDateValue(startDateKey) ?? startOfDay(new Date());
  const endDate = addDays(startDate, windowDays);
  const lowerBound = toDateKey(startDate);
  const upperBound = toDateKey(endDate);
  const todayKey = getTodayKey();

  return collectUniqueEvents(calendars)
    .filter((event) => getPersonalStatus(event, showStateById))
    .filter((event) => isWithinWindow(event.date, lowerBound, upperBound))
    .sort((left, right) => sortEvents(left, right, showStateById))
    .map((event) => ({
      event,
      status: getPersonalStatus(event, showStateById) ?? "watch",
      countdown_label: formatCountdown(getDaysUntil(event.date)),
      is_today: event.date === todayKey,
    }));
}

export function buildPersonalCalendarWeekLaneItems(
  calendars: Record<string, CalendarResponse | null>,
  showStateById: UserShowStateMap,
  selectedDateKey: string,
): PersonalCalendarWeekLaneItem[] {
  const weekDates = getWeekDateKeys(selectedDateKey);
  const firstDate = weekDates[0];
  const lastDate = weekDates[weekDates.length - 1];

  return collectUniqueEvents(calendars)
    .filter((event) => getPersonalStatus(event, showStateById))
    .filter((event) => isWithinWindow(event.date, firstDate, lastDate))
    .sort((left, right) => sortEvents(left, right, showStateById))
    .map((event) => {
      const startMinutes = parseTimeToMinutes(event.time);
      return {
        event,
        status: getPersonalStatus(event, showStateById) ?? "watch",
        date: event.date,
        start_minutes: startMinutes ?? 12 * 60,
        duration_minutes: parseDurationMinutes(event),
        all_day: startMinutes === null,
      } satisfies PersonalCalendarWeekLaneItem;
    });
}

export function buildPersonalShowCards(shows: ShowSummary[], showStateById: UserShowStateMap, status: UserShowStatus): PersonalShowCardModel[] {
  return shows
    .filter((show) => showStateById[show.id]?.status === status)
    .map((show) => {
      const stored = showStateById[show.id];
      const daysUntil = getDaysUntil(show.next_event_date || show.next_event_at);

      return {
        show,
        status,
        primary_label: status === "seen" ? `已看 · ${stored.updated_at.slice(0, 10)}` : show.next_event_label || "场次待定",
        secondary_label:
          status === "seen"
            ? `归档记录 · ${show.venue_name || show.venue_summary || "场馆待定"}`
            : `${formatCountdown(daysUntil)} · ${show.venue_name || show.venue_summary || "场馆待定"}`,
        updated_at: stored.updated_at,
      };
    })
    .sort((left, right) => {
      if (status === "seen") {
        return toDateValue(right.updated_at) - toDateValue(left.updated_at);
      }
      return getDaysUntil(left.show.next_event_date || left.show.next_event_at) - getDaysUntil(right.show.next_event_date || right.show.next_event_at);
    });
}

export function buildChangePreview(changes: ChangeItem[], limit = 4) {
  return [...changes]
    .sort((left, right) => getChangePriority(left) - getChangePriority(right) || toDateValue(right.detected_at) - toDateValue(left.detected_at))
    .slice(0, limit);
}

export function buildChangeTimelineGroups(changes: ChangeItem[], limit = 100): ChangeTimelineGroup[] {
  const sorted = [...changes]
    .sort((left, right) => toDateValue(right.detected_at) - toDateValue(left.detected_at))
    .slice(0, limit);

  const groups: Record<string, ChangeItem[]> = {
    urgent: [],
    watch: [],
    calm: [],
  };

  for (const change of sorted) {
    const priority = getChangePriority(change);
    if (priority === 0) {
      groups.urgent.push(change);
      continue;
    }
    if (priority === 1) {
      groups.watch.push(change);
      continue;
    }
    groups.calm.push(change);
  }

  return [
    {
      id: "decision-now",
      title: "优先留意",
      description: "更偏向开票、补票、价格变化和新增场次，适合先看这一组。",
      changes: groups.urgent,
    },
    {
      id: "watch-next",
      title: "继续观察",
      description: "多是时间、场次和演出安排变更，适合持续跟进。",
      changes: groups.watch,
    },
    {
      id: "later",
      title: "其他变化",
      description: "保留最近动态，方便你回看来源和上下文。",
      changes: groups.calm,
    },
  ].filter((group) => group.changes.length > 0);
}
