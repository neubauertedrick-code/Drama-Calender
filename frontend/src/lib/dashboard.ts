import type {
  CalendarCellModel,
  CalendarResponse,
  ChangeItem,
  ChangeTimelineGroup,
  EventItem,
  HomeEventCardModel,
  HomeReminderModel,
  HomeSummaryModel,
  PersonalShowCardModel,
  ShowSummary,
  UserShowStateMap,
  UserShowStatus,
} from "../types";
import { formatDateLabel } from "./format";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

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

function getStatusPriority(status: UserShowStatus | null) {
  switch (status) {
    case "bought":
      return 0;
    case "watch":
      return 1;
    case "seen":
      return 3;
    default:
      return 2;
  }
}

function getEventStatus(event: EventItem, showStateById: UserShowStateMap): UserShowStatus | null {
  return showStateById[event.show_id]?.status ?? null;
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

export function getTodayKey() {
  return toDateKey(startOfDay(new Date()));
}

export function getCurrentMonthKey() {
  return toMonthKey(new Date());
}

export function getNextMonthKey(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const next = new Date(year, month, 1);
  return toMonthKey(next);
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

export function buildHomeSummary(shows: ShowSummary[], upcomingEvents: EventItem[], showStateById: UserShowStateMap): HomeSummaryModel {
  const weekEventCount = upcomingEvents.filter((event) => {
    const daysUntil = getDaysUntil(event.date);
    return daysUntil >= 0 && daysUntil <= 7;
  }).length;

  const upcomingShows = shows.filter((show) => getDaysUntil(show.next_event_date || show.next_event_at) >= 0);

  return {
    today_label: formatDateLabel(getTodayKey()),
    week_event_count: weekEventCount,
    watch_count: upcomingShows.filter((show) => showStateById[show.id]?.status === "watch").length,
    bought_count: upcomingShows.filter((show) => showStateById[show.id]?.status === "bought").length,
  };
}

export function buildHomeEventCards(events: EventItem[], showStateById: UserShowStateMap, limit = 5): HomeEventCardModel[] {
  return [...events]
    .filter((event) => {
      const daysUntil = getDaysUntil(event.date);
      return daysUntil >= 0 && daysUntil <= 7;
    })
    .sort((left, right) => {
      const leftStatus = getEventStatus(left, showStateById);
      const rightStatus = getEventStatus(right, showStateById);

      return (
        getStatusPriority(leftStatus) - getStatusPriority(rightStatus) ||
        toDateValue(left.starts_at || `${left.date}T${left.time ?? "23:59:00"}`) -
          toDateValue(right.starts_at || `${right.date}T${right.time ?? "23:59:00"}`)
      );
    })
    .slice(0, limit)
    .map((event) => ({
      event,
      status: getEventStatus(event, showStateById),
      countdown_label: formatCountdown(getDaysUntil(event.date)),
    }));
}

export function buildHomeReminderModels(shows: ShowSummary[], showStateById: UserShowStateMap, limit = 4): HomeReminderModel[] {
  const reminders: HomeReminderModel[] = [];

  for (const show of shows) {
    const state = showStateById[show.id];
    if (!state || state.status === "seen") {
      continue;
    }

    const daysUntil = getDaysUntil(show.next_event_date || show.next_event_at);
    if (!Number.isFinite(daysUntil) || daysUntil < 0) {
      continue;
    }

    reminders.push({
      show,
      status: state.status,
      title: state.status === "bought" ? "已买提醒" : "想看提醒",
      detail: state.status === "bought" ? "记得安排好出发时间和交通。" : "还没买票，但已经值得持续关注。",
      countdown_label: formatCountdown(daysUntil),
    });
  }

  return reminders
    .sort((left, right) => getStatusPriority(left.status) - getStatusPriority(right.status) || getDaysUntil(left.show.next_event_date) - getDaysUntil(right.show.next_event_date))
    .slice(0, limit);
}

export function buildCalendarCells(month: string, calendar: CalendarResponse | null, showStateById: UserShowStateMap): Array<CalendarCellModel | null> {
  if (!month) {
    return [];
  }

  const [year, monthValue] = month.split("-").map(Number);
  const firstDay = new Date(year, monthValue - 1, 1);
  const lastDay = new Date(year, monthValue, 0);
  const leadingBlankCount = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
  const leading = Array.from({ length: leadingBlankCount }, () => null);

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
