import type {
  CalendarResponse,
  ChangeItem,
  ChangeTimelineGroup,
  DashboardHeroModel,
  FocusShowModel,
  MetaResponse,
  ShowSummary,
  UrgencyTag,
  WatchlistBucket,
} from "../types";
import { formatSyncStatus } from "./format";

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const ACTION_KEYWORDS = ["开售", "补票", "降价", "加场", "售票", "有票", "现票", "新增", "可购"];

function getTodayStart() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function toDateValue(value?: string | null) {
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }
  const normalized = value.length === 10 ? `${value}T00:00:00` : value;
  const parsed = new Date(normalized).getTime();
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

function getDaysUntil(value?: string | null) {
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.floor((toDateValue(value) - getTodayStart().getTime()) / DAY_IN_MS);
}

function isRecent(value?: string | null, hours = 72) {
  if (!value) {
    return false;
  }
  const parsed = toDateValue(value);
  if (!Number.isFinite(parsed)) {
    return false;
  }
  return Date.now() - parsed <= hours * 60 * 60 * 1000;
}

function isActionableText(value?: string | null) {
  const text = value?.trim() ?? "";
  return ACTION_KEYWORDS.some((keyword) => text.includes(keyword));
}

function compareNewest(left?: string | null, right?: string | null) {
  return toDateValue(right) - toDateValue(left);
}

function compareSoonest(left?: string | null, right?: string | null) {
  return toDateValue(left) - toDateValue(right);
}

function buildUrgencyTag(show: ShowSummary, watchlistLookup: Set<string>, recentChangeLookup: Set<string>): UrgencyTag {
  const upcomingInDays = getDaysUntil(show.next_event_date || show.next_event_at);
  const isWatchlisted = watchlistLookup.has(show.id);
  const changedRecently = recentChangeLookup.has(show.id) || isRecent(show.latest_change_at);

  if (isWatchlisted && changedRecently) {
    return {
      label: "现在值得看",
      tone: "alert",
      detail: show.latest_change_summary || "你的想看剧目刚出现新变化",
    };
  }

  if (changedRecently || isActionableText(show.latest_change_summary) || isActionableText(show.status_summary)) {
    return {
      label: "变化刚发生",
      tone: "alert",
      detail: show.latest_change_summary || show.status_summary || "最近出现了新的决策信号",
    };
  }

  if (upcomingInDays <= 7) {
    return {
      label: "本周临近",
      tone: "watch",
      detail: show.next_event_label || "接下来一周内有场次",
    };
  }

  if (isWatchlisted) {
    return {
      label: "持续跟进",
      tone: "watch",
      detail: "这是你的想看剧目，适合每天看一眼变化",
    };
  }

  return {
    label: "先收进雷达",
    tone: "calm",
    detail: show.next_event_label || "暂时没有强信号，但可以继续留意",
  };
}

function buildFocusScore(show: ShowSummary, watchlistLookup: Set<string>, recentChangeLookup: Set<string>) {
  const upcomingInDays = getDaysUntil(show.next_event_date || show.next_event_at);
  const isWatchlisted = watchlistLookup.has(show.id);
  const changedRecently = recentChangeLookup.has(show.id) || isRecent(show.latest_change_at);
  let score = 0;

  if (isWatchlisted) score += 40;
  if (changedRecently) score += 28;
  if (upcomingInDays <= 7) score += 20;
  if (upcomingInDays <= 3) score += 10;
  if (isActionableText(show.status_summary)) score += 14;
  if (show.has_new_event) score += 10;
  if (show.is_new_show) score += 4;
  score += Math.min(show.change_count, 6) * 2;

  return score;
}

function buildPrimaryReason(show: ShowSummary, urgency: UrgencyTag, watchlistLookup: Set<string>) {
  if (watchlistLookup.has(show.id) && urgency.tone === "alert") {
    return "你的想看剧目有新变化，今天值得先判断。";
  }
  if (urgency.tone === "alert") {
    return "它的排期或票务出现了变化，适合立刻看一眼。";
  }
  if (urgency.tone === "watch") {
    return "它已经进入你本周的观察窗口，别等到最后再补作业。";
  }
  return "先放进今日雷达，避免之后又回头翻平台。";
}

export function buildFocusShows(shows: ShowSummary[], watchlistShowIds: string[], changes: ChangeItem[], limit = 4): FocusShowModel[] {
  const watchlistLookup = new Set(watchlistShowIds);
  const recentChangeLookup = new Set(changes.map((change) => change.show_id));

  return [...shows]
    .map((show) => {
      const urgency = buildUrgencyTag(show, watchlistLookup, recentChangeLookup);
      return {
        show,
        urgency,
        primaryReason: buildPrimaryReason(show, urgency, watchlistLookup),
        secondarySummary: `${show.next_event_label || "场次待定"} · ${show.price_summary || "票价待更新"}`,
        score: buildFocusScore(show, watchlistLookup, recentChangeLookup),
      };
    })
    .sort((left, right) => right.score - left.score || compareSoonest(left.show.next_event_at, right.show.next_event_at))
    .slice(0, limit);
}

export function buildDashboardHeroModel(
  meta: MetaResponse | null,
  calendar: CalendarResponse | null,
  changes: ChangeItem[],
  watchlistCount: number,
): DashboardHeroModel {
  const highlightEvents = Object.values(calendar?.events_by_date ?? {})
    .flat()
    .filter((event) => {
      const daysUntil = getDaysUntil(event.date);
      return daysUntil >= 0 && daysUntil <= 7;
    })
    .sort((left, right) => compareSoonest(left.starts_at || left.date, right.starts_at || right.date))
    .slice(0, 4);

  const notes: string[] = [];
  if (changes.length) {
    notes.push(`最近捕捉到 ${changes.length} 条变化，优先看开售、加场和票价波动。`);
  }
  if (highlightEvents.length) {
    notes.push(`未来 7 天内有 ${highlightEvents.length} 个重点场次值得先盯。`);
  }
  if (!notes.length) {
    notes.push("今天没有明显的强信号，可以先看想看列表，再等下一轮同步。");
  }

  return {
    syncStatusLabel: formatSyncStatus(meta?.latest_sync.status),
    syncSummary: meta?.generated_at_label ? `最近同步：${meta.generated_at_label}` : "最近同步：等待数据刷新",
    watchlistCount,
    recentChangeCount: changes.length || meta?.stats.recent_change_count || 0,
    highlightEvents,
    notes,
  };
}

function isDecisionChange(change: ChangeItem) {
  const probe = [change.type, change.label, change.summary].join(" ");
  return ACTION_KEYWORDS.some((keyword) => probe.includes(keyword));
}

export function buildChangeTimelineGroups(changes: ChangeItem[], limit = 12): ChangeTimelineGroup[] {
  const ordered = [...changes]
    .sort((left, right) => compareNewest(left.detected_at, right.detected_at))
    .slice(0, limit);
  const now = ordered.filter((change) => isDecisionChange(change));
  const later = ordered.filter((change) => !isDecisionChange(change));
  const groups: ChangeTimelineGroup[] = [];

  if (now.length) {
    groups.push({
      id: "decision-now",
      title: "先看这些变化",
      description: "它们更可能直接影响你今天是否出手。",
      changes: now,
    });
  }

  if (later.length) {
    groups.push({
      id: "steady-watch",
      title: "继续跟进",
      description: "这些变化未必需要立刻行动，但值得留在视线里。",
      changes: later,
    });
  }

  return groups;
}

export function buildWatchlistBuckets(shows: ShowSummary[], watchlistShowIds: string[], changes: ChangeItem[]): WatchlistBucket[] {
  const watchlistLookup = new Set(watchlistShowIds);
  const focusedWatchlist = buildFocusShows(
    shows.filter((show) => watchlistLookup.has(show.id)),
    watchlistShowIds,
    changes,
    Number.POSITIVE_INFINITY,
  );

  const buckets: WatchlistBucket[] = [
    {
      id: "today",
      title: "需要今天看",
      description: "有新变化，或者已经接近出手窗口。",
      items: [],
    },
    {
      id: "week",
      title: "本周继续跟",
      description: "还没到立刻决策，但这一周别让它消失在视线外。",
      items: [],
    },
    {
      id: "later",
      title: "先稳住",
      description: "暂时没有强信号，等下一次变化再抬头。",
      items: [],
    },
  ];

  focusedWatchlist.forEach((item) => {
    if (item.urgency.tone === "alert") {
      buckets[0].items.push(item);
      return;
    }

    if (item.urgency.tone === "watch") {
      buckets[1].items.push(item);
      return;
    }

    buckets[2].items.push(item);
  });

  return buckets.filter((bucket) => bucket.items.length > 0);
}

export function buildCalendarCells(month: string) {
  if (!month) return [];
  const [year, monthValue] = month.split("-").map(Number);
  const firstDay = new Date(year, monthValue - 1, 1);
  const lastDay = new Date(year, monthValue, 0);
  const leading = Array.from({ length: firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1 }, () => "");
  const days = Array.from({ length: lastDay.getDate() }, (_, index) => {
    const day = String(index + 1).padStart(2, "0");
    return `${month}-${day}`;
  });
  return [...leading, ...days];
}
