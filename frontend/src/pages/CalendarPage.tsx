import { startTransition, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AvatarEntry } from "../components/AvatarEntry";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api, type BrowseFilters } from "../lib/api";
import { getCurrentMonthKey, getTodayKey } from "../lib/dashboard";
import type { CalendarResponse, EventItem, MetaResponse, UserShowStateMap, UserShowStatus } from "../types";

type SearchMetaModel = Pick<MetaResponse, "months" | "cities" | "categories" | "districts" | "venues">;

type SearchSceneProps = {
  meta: SearchMetaModel;
  client: SearchDataClient;
  showStateById?: UserShowStateMap;
  hasUnreadChanges?: boolean;
  avatarTo?: string;
  initialMonth?: string;
  initialCalendar?: CalendarResponse | null;
};

type SearchDataClient = {
  getCalendar: (filters: BrowseFilters) => Promise<CalendarResponse | null>;
};

type SearchFilterState = {
  keyword: string;
  city: string;
  category: string;
  district: string;
  venueName: string;
  showQuery: string;
  actorQuery: string;
};

type SearchCalendarCellModel = {
  date: string;
  dayLabel: string;
  count: number;
  isOutsideMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  canSwitchMonth: boolean;
};

type SearchResultEventModel = {
  id: string;
  dateLabel: string;
  timeLabel: string;
  venueLabel: string;
  priceLabel: string;
  statusLabel: string;
  bookingUrl: string;
};

type SearchResultGroupModel = {
  showId: string;
  title: string;
  venueLabel: string;
  districtLabel: string;
  castLabel: string;
  posterUrl: string;
  eventCount: number;
  state: UserShowStatus | null;
  detailLink: string;
  events: SearchResultEventModel[];
};

type SearchActiveChip = {
  id: string;
  label: string;
  tone?: "muted" | "strong";
};

type SearchFilterSheetProps = {
  isOpen: boolean;
  draftFilters: SearchFilterState;
  meta: SearchMetaModel;
  onClose: () => void;
  onApply: () => void;
  onReset: () => void;
  onChange: (partial: Partial<SearchFilterState>) => void;
};

type SearchCalendarDayButtonProps = {
  cell: SearchCalendarCellModel;
  onSelect: (cell: SearchCalendarCellModel) => void;
};

type SearchResultGroupCardProps = {
  group: SearchResultGroupModel;
};

const SEARCH_WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"];
const EMPTY_FILTERS: SearchFilterState = {
  keyword: "",
  city: "",
  category: "",
  district: "",
  venueName: "",
  showQuery: "",
  actorQuery: "",
};

function getDateValue(value: string) {
  return new Date(`${value}T12:00:00`);
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMonthKey(dateKey: string) {
  return dateKey.slice(0, 7);
}

function getMonthBounds(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const firstDate = new Date(year, month - 1, 1);
  const lastDate = new Date(year, month, 0);
  const startOffset = (firstDate.getDay() + 6) % 7;
  const endOffset = 6 - ((lastDate.getDay() + 6) % 7);
  const gridStart = new Date(firstDate);
  const gridEnd = new Date(lastDate);
  gridStart.setDate(firstDate.getDate() - startOffset);
  gridEnd.setDate(lastDate.getDate() + endOffset);
  return { gridStart, gridEnd };
}

function getMonthGridDateKeys(monthKey: string) {
  const { gridStart, gridEnd } = getMonthBounds(monthKey);
  const cursor = new Date(gridStart);
  const keys: string[] = [];

  while (cursor <= gridEnd) {
    keys.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return keys;
}

function formatMonthHeading(monthKey: string) {
  const [year, month] = monthKey.split("-");
  return `${year}年${Number(month)}月`;
}

function formatDateHeading(dateKey: string) {
  const value = getDateValue(dateKey);
  return `${value.getMonth() + 1}月${value.getDate()}日`;
}

function formatEventCountLabel(count: number) {
  return `${count} 场`;
}

function formatTicketStateLabel(status?: string | null) {
  return status?.trim() || "票务待确认";
}

function formatCastLabel(value?: string | null) {
  return value?.trim() || "卡司信息待补充";
}

function normalizeText(value: string) {
  return value.trim().toLocaleLowerCase("zh-CN").replace(/\s+/g, "");
}

function eventMatchesFilters(event: EventItem, filters: SearchFilterState) {
  const quickQuery = normalizeText(filters.keyword);
  const showQuery = normalizeText(filters.showQuery);
  const actorQuery = normalizeText(filters.actorQuery);
  const haystack = normalizeText(
    [event.title, event.short_title, event.cast_text, event.city, event.venue_name, event.venue, event.district].join(" "),
  );
  const titleText = normalizeText(`${event.title} ${event.short_title}`);
  const actorText = normalizeText(event.cast_text || "");

  if (quickQuery && !haystack.includes(quickQuery)) {
    return false;
  }

  if (showQuery && !titleText.includes(showQuery)) {
    return false;
  }

  if (actorQuery && !actorText.includes(actorQuery)) {
    return false;
  }

  return true;
}

function sortEvents(left: EventItem, right: EventItem) {
  return `${left.date}T${left.time ?? "23:59"}`.localeCompare(`${right.date}T${right.time ?? "23:59"}`);
}

function buildCountsByDate(events: EventItem[]) {
  const counts = new Map<string, number>();

  for (const event of events) {
    counts.set(event.date, (counts.get(event.date) ?? 0) + 1);
  }

  return counts;
}

function buildCalendarCells(
  monthKey: string,
  countsByDate: Map<string, number>,
  selectedDate: string,
  availableMonths: string[],
  todayKey: string,
) {
  return getMonthGridDateKeys(monthKey).map((date) => ({
    date,
    dayLabel: String(getDateValue(date).getDate()),
    count: countsByDate.get(date) ?? 0,
    isOutsideMonth: !date.startsWith(`${monthKey}-`),
    isToday: date === todayKey,
    isSelected: date === selectedDate,
    canSwitchMonth: availableMonths.includes(getMonthKey(date)),
  })) satisfies SearchCalendarCellModel[];
}

function buildActiveChips(monthKey: string, filters: SearchFilterState, selectedDate: string) {
  const chips: SearchActiveChip[] = [
    {
      id: "month",
      label: formatMonthHeading(monthKey),
    },
  ];

  if (filters.keyword) {
    chips.push({ id: "keyword", label: `搜索：${filters.keyword}`, tone: "strong" });
  }

  if (filters.city) {
    chips.push({ id: "city", label: `城市：${filters.city}`, tone: "muted" });
  }

  if (filters.district) {
    chips.push({ id: "district", label: `地区：${filters.district}`, tone: "muted" });
  }

  if (filters.category) {
    chips.push({ id: "category", label: `类型：${filters.category}`, tone: "muted" });
  }

  if (filters.venueName) {
    chips.push({ id: "venue", label: `剧院：${filters.venueName}`, tone: "muted" });
  }

  if (filters.showQuery) {
    chips.push({ id: "show", label: `剧目：${filters.showQuery}`, tone: "muted" });
  }

  if (filters.actorQuery) {
    chips.push({ id: "actor", label: `演员：${filters.actorQuery}`, tone: "muted" });
  }

  if (selectedDate) {
    chips.push({ id: "date", label: `日期：${formatDateHeading(selectedDate)}`, tone: "strong" });
  }

  return chips;
}

function buildResultGroups(events: EventItem[], showStateById: UserShowStateMap = {}) {
  const map = new Map<string, SearchResultGroupModel>();

  for (const event of [...events].sort(sortEvents)) {
    const currentGroup = map.get(event.show_id);

    if (currentGroup) {
      currentGroup.eventCount += 1;
      currentGroup.events.push({
        id: event.id,
        dateLabel: formatDateHeading(event.date),
        timeLabel: event.time || "时间待定",
        venueLabel: event.venue_name || event.venue || "剧院待定",
        priceLabel: event.price || "票价待更新",
        statusLabel: formatTicketStateLabel(event.status),
        bookingUrl: event.booking_url || event.detail_url,
      });
      continue;
    }

    map.set(event.show_id, {
      showId: event.show_id,
      title: event.short_title || event.title,
      venueLabel: event.venue_name || event.venue || "剧院待定",
      districtLabel: [event.city, event.district].filter(Boolean).join(" · ") || "城市待补充",
      castLabel: formatCastLabel(event.cast_text),
      posterUrl: event.poster_url,
      eventCount: 1,
      state: showStateById[event.show_id]?.status ?? null,
      detailLink: `/shows/${encodeURIComponent(event.show_id)}`,
      events: [
        {
          id: event.id,
          dateLabel: formatDateHeading(event.date),
          timeLabel: event.time || "时间待定",
          venueLabel: event.venue_name || event.venue || "剧院待定",
          priceLabel: event.price || "票价待更新",
          statusLabel: formatTicketStateLabel(event.status),
          bookingUrl: event.booking_url || event.detail_url,
        },
      ],
    });
  }

  return [...map.values()].sort((left, right) => {
    const leftFirstEvent = left.events[0];
    const rightFirstEvent = right.events[0];
    return `${leftFirstEvent.dateLabel} ${leftFirstEvent.timeLabel}`.localeCompare(
      `${rightFirstEvent.dateLabel} ${rightFirstEvent.timeLabel}`,
      "zh-CN",
    );
  });
}

function SearchFilterSheet({
  isOpen,
  draftFilters,
  meta,
  onClose,
  onApply,
  onReset,
  onChange,
}: SearchFilterSheetProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="search-filter-scrim" onClick={onClose}>
      <section
        className="search-filter-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="检索条件"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="search-filter-sheet-head">
          <div>
            <p className="page-kicker">筛选条件</p>
            <h2 className="search-filter-sheet-title">限制检索范围</h2>
            <p className="page-subtitle">先限定城市与演出信息，再从月历缩到具体日期。</p>
          </div>
          <button type="button" className="ghost-button" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="search-filter-sheet-grid">
          <label className="field-block">
            <span className="field-label">城市</span>
            <select
              className="app-select"
              value={draftFilters.city}
              onChange={(event) => onChange({ city: event.target.value })}
            >
              <option value="">全部城市</option>
              {meta.cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </label>

          <label className="field-block">
            <span className="field-label">地区</span>
            <select
              className="app-select"
              value={draftFilters.district}
              onChange={(event) => onChange({ district: event.target.value })}
            >
              <option value="">全部地区</option>
              {meta.districts.map((district) => (
                <option key={district} value={district}>
                  {district}
                </option>
              ))}
            </select>
          </label>

          <label className="field-block">
            <span className="field-label">类型</span>
            <select
              className="app-select"
              value={draftFilters.category}
              onChange={(event) => onChange({ category: event.target.value })}
            >
              <option value="">全部类型</option>
              {meta.categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label className="field-block">
            <span className="field-label">剧院</span>
            <select
              className="app-select"
              value={draftFilters.venueName}
              onChange={(event) => onChange({ venueName: event.target.value })}
            >
              <option value="">全部剧院</option>
              {meta.venues.map((venue) => (
                <option key={venue} value={venue}>
                  {venue}
                </option>
              ))}
            </select>
          </label>

          <label className="field-block">
            <span className="field-label">具体剧目</span>
            <input
              className="app-input"
              value={draftFilters.showQuery}
              onChange={(event) => onChange({ showQuery: event.target.value })}
              placeholder="输入剧目名"
            />
          </label>

          <label className="field-block">
            <span className="field-label">具体演员</span>
            <input
              className="app-input"
              value={draftFilters.actorQuery}
              onChange={(event) => onChange({ actorQuery: event.target.value })}
              placeholder="输入演员或卡司"
            />
          </label>
        </div>

        <div className="search-filter-sheet-actions">
          <button type="button" className="ghost-button" onClick={onReset}>
            重置抽屉条件
          </button>
          <button type="button" className="search-filter-apply-button" onClick={onApply}>
            应用筛选
          </button>
        </div>
      </section>
    </div>
  );
}

function SearchCalendarDayButton({ cell, onSelect }: SearchCalendarDayButtonProps) {
  return (
    <button
      type="button"
      className={`search-calendar-day ${cell.isOutsideMonth ? "is-outside-month" : ""} ${cell.isToday ? "is-today" : ""} ${
        cell.isSelected ? "is-selected" : ""
      } ${cell.count > 0 ? "has-results" : ""}`}
      data-calendar-date={cell.date}
      data-count={cell.count}
      onClick={() => onSelect(cell)}
      disabled={cell.isOutsideMonth && !cell.canSwitchMonth}
    >
      <span className="search-calendar-day-number">{cell.dayLabel}</span>
      {cell.count > 0 ? <span className="search-calendar-day-count">{formatEventCountLabel(cell.count)}</span> : null}
    </button>
  );
}

function SearchResultGroupCard({ group }: SearchResultGroupCardProps) {
  return (
    <article className="search-result-group" data-show-id={group.showId}>
      <div className="search-result-group-head">
        <div className="search-result-poster-frame">
          {group.posterUrl ? (
            <img className="search-result-poster" src={group.posterUrl} alt={`${group.title} 海报`} />
          ) : (
            <div className="search-result-poster search-result-poster-fallback" aria-hidden="true">
              {group.title.slice(0, 2)}
            </div>
          )}
        </div>

        <div className="search-result-group-copy">
          <div className="search-result-group-top">
            <div className="search-result-group-title-wrap">
              <p className="search-result-group-title">{group.title}</p>
              <p className="search-result-group-meta">
                {group.districtLabel} · {group.venueLabel}
              </p>
            </div>
            <ShowStateBadge status={group.state} />
          </div>

          <p className="search-result-group-cast">{group.castLabel}</p>

          <div className="search-result-group-actions">
            <span className="meta-pill">{group.eventCount} 场</span>
            <Link className="ghost-link" to={group.detailLink}>
              剧目详情
            </Link>
          </div>
        </div>
      </div>

      <div className="search-result-event-list">
        {group.events.map((event) => (
          <div key={event.id} className="search-result-event-row">
            <div className="search-result-event-time">
              <strong>{event.timeLabel}</strong>
              <span>{event.dateLabel}</span>
            </div>

            <div className="search-result-event-meta">
              <p>{event.venueLabel}</p>
              <p>
                {event.priceLabel} · {event.statusLabel}
              </p>
            </div>

            <a className="ghost-link" href={event.bookingUrl} target="_blank" rel="noreferrer">
              官方入口
            </a>
          </div>
        ))}
      </div>
    </article>
  );
}

export function SearchScene({
  meta,
  client,
  showStateById = {},
  hasUnreadChanges = false,
  avatarTo = "/follow",
  initialMonth,
  initialCalendar = null,
}: SearchSceneProps) {
  const availableMonths = useMemo(
    () => (meta.months.length ? meta.months : [getCurrentMonthKey()]),
    [meta.months],
  );
  const currentMonthKey = getCurrentMonthKey();
  const todayKey = getTodayKey();
  const defaultMonth =
    initialMonth ||
    (availableMonths.includes(currentMonthKey) ? currentMonthKey : availableMonths[availableMonths.length - 1] || currentMonthKey);
  const [month, setMonth] = useState(defaultMonth);
  const [selectedDate, setSelectedDate] = useState("");
  const [filters, setFilters] = useState<SearchFilterState>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] = useState<SearchFilterState>(EMPTY_FILTERS);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [calendar, setCalendar] = useState<CalendarResponse | null>(initialCalendar);
  const [loading, setLoading] = useState(!initialCalendar);
  const [error, setError] = useState("");

  const deferredKeyword = useDeferredValue(filters.keyword);
  const deferredShowQuery = useDeferredValue(filters.showQuery);
  const deferredActorQuery = useDeferredValue(filters.actorQuery);

  const serverFilters = useMemo(
    () =>
      ({
        month,
        city: filters.city || undefined,
        category: filters.category || undefined,
        district: filters.district || undefined,
        venueName: filters.venueName || undefined,
      }) satisfies BrowseFilters,
    [filters.category, filters.city, filters.district, filters.venueName, month],
  );

  useEffect(() => {
    let cancelled = false;

    client
      .getCalendar(serverFilters)
      .then((response) => {
        if (cancelled) {
          return;
        }

        setCalendar(response);
        setError("");
      })
      .catch((nextError: Error) => {
        if (cancelled) {
          return;
        }

        setCalendar(null);
        setError(nextError.message);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [client, serverFilters]);

  const monthEvents = useMemo(
    () =>
      Object.values(calendar?.events_by_date ?? {})
        .flat()
        .sort(sortEvents),
    [calendar],
  );

  const localFilters = useMemo(
    () => ({
      ...filters,
      keyword: deferredKeyword,
      showQuery: deferredShowQuery,
      actorQuery: deferredActorQuery,
    }),
    [deferredActorQuery, deferredKeyword, deferredShowQuery, filters],
  );

  const monthFilteredEvents = useMemo(
    () => monthEvents.filter((event) => eventMatchesFilters(event, localFilters)),
    [localFilters, monthEvents],
  );

  const filterMeta = useMemo(() => {
    const cityScopedEvents = draftFilters.city ? monthEvents.filter((event) => event.city === draftFilters.city) : monthEvents;
    const districts = [...new Set(cityScopedEvents.map((event) => event.district).filter(Boolean))];
    const venues = [...new Set(cityScopedEvents.map((event) => event.venue_name || event.venue).filter(Boolean))];

    return {
      ...meta,
      districts: districts.length ? districts : meta.districts,
      venues: venues.length ? venues : meta.venues,
    } satisfies SearchMetaModel;
  }, [draftFilters.city, meta, monthEvents]);

  const visibleEvents = useMemo(
    () => (selectedDate ? monthFilteredEvents.filter((event) => event.date === selectedDate) : monthFilteredEvents),
    [monthFilteredEvents, selectedDate],
  );

  const countsByDate = useMemo(() => buildCountsByDate(monthFilteredEvents), [monthFilteredEvents]);
  const calendarCells = useMemo(
    () => buildCalendarCells(month, countsByDate, selectedDate, availableMonths, todayKey),
    [availableMonths, countsByDate, month, selectedDate, todayKey],
  );
  const resultGroups = useMemo(() => buildResultGroups(visibleEvents, showStateById), [showStateById, visibleEvents]);
  const activeChips = useMemo(() => buildActiveChips(month, filters, selectedDate), [filters, month, selectedDate]);

  const groupCount = resultGroups.length;
  const eventCount = visibleEvents.length;
  const monthIndex = availableMonths.indexOf(month);
  const canGoPrev = monthIndex > 0;
  const canGoNext = monthIndex >= 0 && monthIndex < availableMonths.length - 1;
  const hasAnyFilter = Boolean(
    filters.keyword ||
      filters.city ||
      filters.category ||
      filters.district ||
      filters.venueName ||
      filters.showQuery ||
      filters.actorQuery ||
      selectedDate,
  );

  const openFilterSheet = () => {
    setDraftFilters(filters);
    setIsFilterSheetOpen(true);
  };

  const resetAllFilters = () => {
    const shouldRefetch = Boolean(filters.city || filters.category || filters.district || filters.venueName);
    if (shouldRefetch) {
      setLoading(true);
    }
    setFilters(EMPTY_FILTERS);
    setDraftFilters(EMPTY_FILTERS);
    setSelectedDate("");
  };

  const applyDraftFilters = () => {
    const shouldRefetch =
      draftFilters.city !== filters.city ||
      draftFilters.category !== filters.category ||
      draftFilters.district !== filters.district ||
      draftFilters.venueName !== filters.venueName;
    if (shouldRefetch) {
      setLoading(true);
    }
    setFilters((current) => ({
      ...current,
      city: draftFilters.city,
      category: draftFilters.category,
      district: draftFilters.district,
      venueName: draftFilters.venueName,
      showQuery: draftFilters.showQuery,
      actorQuery: draftFilters.actorQuery,
    }));
    setIsFilterSheetOpen(false);
  };

  const changeMonth = (nextMonth: string, nextSelectedDate = "") => {
    if (!availableMonths.includes(nextMonth)) {
      return;
    }

    setLoading(true);
    startTransition(() => {
      setMonth(nextMonth);
      setSelectedDate(nextSelectedDate);
    });
  };

  const handleCalendarSelect = (cell: SearchCalendarCellModel) => {
    if (cell.isOutsideMonth) {
      const nextMonth = getMonthKey(cell.date);
      changeMonth(nextMonth, availableMonths.includes(nextMonth) ? cell.date : "");
      return;
    }

    startTransition(() => {
      setSelectedDate((current) => (current === cell.date ? "" : cell.date));
    });
  };

  const resultsTitle = selectedDate ? formatDateHeading(selectedDate) : formatMonthHeading(month);
  const resultsSubtitle = selectedDate
    ? "已缩到所选日期，下方只保留这一天符合条件的剧目与场次。"
    : "按当前月份与筛选条件汇总结果，点日期后可以再缩到单日。";

  return (
    <section className="page search-discovery-page">
      <section className="search-discovery-shell">
        <section className="search-stage-panel search-stage-top">
          <header className="search-stage-header">
            <div>
              <p className="page-kicker">找场次</p>
              <h1 className="page-title search-stage-title">按月检索你要去看的场次</h1>
              <p className="page-subtitle search-stage-subtitle">
                先限定地区、类型和人物，再从月历里缩到某一天，最后直接进入剧目详情或官方入口。
              </p>
            </div>

            <AvatarEntry
              to={avatarTo}
              ariaLabel="打开个人中心"
              hasUnread={hasUnreadChanges}
              className="search-header-avatar"
            />
          </header>

          <div className="search-toolbar">
            <label className="search-query-field">
              <span className="field-label">快速搜索</span>
              <input
                className="app-input search-query-input"
                value={filters.keyword}
                onChange={(event) => setFilters((current) => ({ ...current, keyword: event.target.value }))}
                placeholder="搜剧目、演员、剧院"
              />
            </label>

            <div className="search-toolbar-actions">
              <button type="button" className="ghost-button" onClick={openFilterSheet}>
                筛选条件
              </button>
              {hasAnyFilter ? (
                <button type="button" className="ghost-button" onClick={resetAllFilters}>
                  清空条件
                </button>
              ) : null}
            </div>
          </div>

          <div className="scroll-row search-active-chip-row" aria-label="当前检索条件">
            {activeChips.map((chip) => (
              <span
                key={chip.id}
                className={`meta-pill ${chip.tone === "strong" ? "" : "meta-pill-muted"}`.trim()}
              >
                {chip.label}
              </span>
            ))}
          </div>
        </section>

        <section className="search-stage-panel search-calendar-panel">
          <div className="search-calendar-head">
            <button type="button" className="ghost-button" onClick={() => changeMonth(availableMonths[monthIndex - 1])} disabled={!canGoPrev}>
              上月
            </button>

            <div className="search-calendar-heading">
              <p className="page-kicker">月历</p>
              <h2 className="search-calendar-title">{formatMonthHeading(month)}</h2>
              <p className="page-subtitle">中间月历保持原生态排列，用来查看整月分布并二次收口到某一天。</p>
            </div>

            <button type="button" className="ghost-button" onClick={() => changeMonth(availableMonths[monthIndex + 1])} disabled={!canGoNext}>
              下月
            </button>
          </div>

          <div className="search-calendar-weekdays" aria-hidden="true">
            {SEARCH_WEEKDAY_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="search-calendar-grid">
            {calendarCells.map((cell) => (
              <SearchCalendarDayButton key={cell.date} cell={cell} onSelect={handleCalendarSelect} />
            ))}
          </div>
        </section>

        <section className="search-stage-panel search-results-panel">
          <div className="search-results-head">
            <div>
              <p className="page-kicker">剧目索引</p>
              <h2 className="search-results-title">{resultsTitle}</h2>
              <p className="page-subtitle">{resultsSubtitle}</p>
            </div>

            <div className="search-results-metrics">
              <span className="meta-pill">{groupCount} 个剧目</span>
              <span className="meta-pill meta-pill-muted">{eventCount} 场结果</span>
            </div>
          </div>

          {loading ? <p className="loading-copy">正在整理这个月的场次索引...</p> : null}
          {error ? <p className="inline-error">检索页加载失败：{error}</p> : null}

          {!loading && !error && !resultGroups.length ? (
            <div className="empty-state">
              当前月份在这组条件下还没有匹配结果。你可以改筛选条件，或者点月历里的其他日期继续缩小范围。
            </div>
          ) : null}

          {!loading && !error && resultGroups.length ? (
            <div className="search-results-stack">
              {resultGroups.map((group) => (
                <SearchResultGroupCard key={group.showId} group={group} />
              ))}
            </div>
          ) : null}
        </section>
      </section>

      <SearchFilterSheet
        isOpen={isFilterSheetOpen}
        draftFilters={draftFilters}
        meta={filterMeta}
        onClose={() => setIsFilterSheetOpen(false)}
        onApply={applyDraftFilters}
        onReset={() =>
          setDraftFilters((current) => ({
            ...current,
            city: "",
            category: "",
            district: "",
            venueName: "",
            showQuery: "",
            actorQuery: "",
          }))
        }
        onChange={(partial) =>
          setDraftFilters((current) => {
            const next = { ...current, ...partial };
            if ("city" in partial && partial.city !== current.city) {
              next.district = "";
              next.venueName = "";
            }
            return next;
          })
        }
      />
    </section>
  );
}

export function CalendarPage() {
  const { meta, showStateById } = useAppShellContext();

  const client = useMemo<SearchDataClient>(
    () => ({
      getCalendar: (filters) => api.getCalendar(filters),
    }),
    [],
  );

  if (!meta) {
    return <p className="loading-copy">正在准备检索页...</p>;
  }

  return (
    <SearchScene
      meta={{
        months: meta.months,
        cities: meta.cities,
        categories: meta.categories,
        districts: meta.districts,
        venues: meta.venues,
      }}
      client={client}
      showStateById={showStateById}
      hasUnreadChanges={(meta.stats.recent_change_count ?? 0) > 0}
    />
  );
}
