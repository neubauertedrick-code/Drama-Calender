import { startTransition, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { buildChangePreview, buildPersonalCalendarListItems, getCurrentMonthKey, getMonthWindowKeys, getTodayKey } from "../lib/dashboard";
import type { CalendarResponse, ChangeItem, PersonalCalendarListItem } from "../types";

type HomeWeekDayModel = {
  date: string;
  weekdayLabel: string;
  dayLabel: string;
  isOutsideMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  boughtCount: number;
};

type HomeAlertStripModel = {
  label: string;
  message: string;
  isPlaceholder: boolean;
};

type HomeTicketFolderCardModel = {
  id: string;
  showId: string;
  badgeLabel: string;
  timeLabel: string;
  title: string;
  venueLabel: string;
  seatLabel: string;
  statusLabel: string;
  ticketLabel: string;
};

type IconProps = {
  className?: string;
};

const monthLabelFormatter = new Intl.DateTimeFormat("en-US", { month: "short" });
const weekdayLabelFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const fullDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  day: "numeric",
  weekday: "long",
});

function getDateValue(value: string) {
  return new Date(`${value}T12:00:00`);
}

function getWeekDateKeys(dateKey: string) {
  const anchor = getDateValue(dateKey);
  const firstDay = new Date(anchor);
  firstDay.setDate(anchor.getDate() - anchor.getDay());

  return Array.from({ length: 7 }, (_, index) => {
    const next = new Date(firstDay);
    next.setDate(firstDay.getDate() + index);
    const year = next.getFullYear();
    const month = String(next.getMonth() + 1).padStart(2, "0");
    const day = String(next.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  });
}

function formatHeaderDay(value: string) {
  return String(getDateValue(value).getDate()).padStart(2, "0");
}

function formatHeaderMonth(value: string) {
  return monthLabelFormatter.format(getDateValue(value)).toUpperCase();
}

function formatHeaderYear(value: string) {
  return String(getDateValue(value).getFullYear());
}

function formatWeekdayLabel(value: string) {
  return weekdayLabelFormatter.format(getDateValue(value)).toUpperCase();
}

function formatDayLabel(value: string) {
  return String(getDateValue(value).getDate()).padStart(2, "0");
}

function formatFullDate(value: string) {
  return fullDateFormatter.format(getDateValue(value));
}

function formatTicketBadge(date: string, todayKey: string) {
  if (date < todayKey) {
    return "PAST";
  }
  if (date === todayKey) {
    return "TODAY";
  }
  return "UPCOMING";
}

function buildAlertStripModel(changes: ChangeItem[]) {
  const [priorityChange] = buildChangePreview(changes, 1);

  if (priorityChange) {
    return {
      label: priorityChange.label || "突发消息",
      message: priorityChange.summary,
      isPlaceholder: false,
    } satisfies HomeAlertStripModel;
  }

  return {
    label: "突发消息",
    message: "暂时没有新的突发提醒，后续这里统一承接首页消息。",
    isPlaceholder: true,
  } satisfies HomeAlertStripModel;
}

function buildWeekDayModels(
  weekDates: string[],
  displayMonthKey: string,
  selectedDate: string,
  todayKey: string,
  boughtCountByDate: Map<string, number>,
) {
  return weekDates.map((date) => ({
    date,
    weekdayLabel: formatWeekdayLabel(date),
    dayLabel: formatDayLabel(date),
    isOutsideMonth: !date.startsWith(displayMonthKey),
    isToday: date === todayKey,
    isSelected: date === selectedDate,
    boughtCount: boughtCountByDate.get(date) ?? 0,
  })) satisfies HomeWeekDayModel[];
}

function buildTicketFolderCards(items: PersonalCalendarListItem[], todayKey: string) {
  return items.map((item) => ({
    id: item.event.id,
    showId: item.event.show_id,
    badgeLabel: formatTicketBadge(item.event.date, todayKey),
    timeLabel: item.event.time || "时间待定",
    title: item.event.short_title || item.event.title,
    venueLabel: item.event.venue_name || item.event.venue || "场馆待定",
    seatLabel: "待同步",
    statusLabel: item.event.date < todayKey ? "已过场" : "已买",
    ticketLabel: "DIGITAL TICKET",
  })) satisfies HomeTicketFolderCardModel[];
}

function BellIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 4a4 4 0 0 0-4 4v1.1c0 .9-.3 1.8-.8 2.6L6 13.5V15h12v-1.5l-1.2-1.8c-.5-.8-.8-1.7-.8-2.6V8a4 4 0 0 0-4-4Zm0 16a2.5 2.5 0 0 1-2.3-1.5h4.6A2.5 2.5 0 0 1 12 20Z"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function AvatarIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 12a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm0 2c-3.3 0-6 2.1-6 4.7V20h12v-1.3c0-2.6-2.7-4.7-6-4.7Z"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function WeekModeIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="6" width="16" height="13" rx="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 4v4M16 4v4M4 10h16" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
    </svg>
  );
}

function MonthModeIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 8h12M6 12h12M6 16h12" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.9" />
    </svg>
  );
}

function YearModeIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="5" width="5" height="5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <rect x="14" y="5" width="5" height="5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <rect x="5" y="14" width="5" height="5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <rect x="14" y="14" width="5" height="5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function TicketIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 8.5A2.5 2.5 0 0 0 7.5 11v2A2.5 2.5 0 0 0 5 15.5V18h14v-2.5A2.5 2.5 0 0 0 16.5 13v-2A2.5 2.5 0 0 0 19 8.5V6H5v2.5Z"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
      <path d="M12 6v12" fill="none" stroke="currentColor" strokeDasharray="2.2 2.2" strokeWidth="1.5" />
    </svg>
  );
}

type HomeViewModeButtonProps = {
  label: string;
  icon: React.ComponentType<IconProps>;
  active?: boolean;
};

function HomeViewModeButton({ label, icon: Icon, active = false }: HomeViewModeButtonProps) {
  return (
    <button type="button" className={`home-view-mode-button ${active ? "is-active" : "is-placeholder"}`} aria-pressed={active}>
      <Icon className="home-view-mode-icon" />
      <span>{label}</span>
    </button>
  );
}

type HomeWeekDayButtonProps = {
  day: HomeWeekDayModel;
  onSelect: (date: string) => void;
};

function HomeWeekDayButton({ day, onSelect }: HomeWeekDayButtonProps) {
  return (
    <button
      type="button"
      className={`home-week-day-button ${day.isOutsideMonth ? "is-outside-month" : ""} ${day.isToday ? "is-today" : ""} ${day.isSelected ? "is-selected" : ""}`}
      onClick={() => onSelect(day.date)}
      data-week-date={day.date}
    >
      <span className="home-week-day-label">{day.weekdayLabel}</span>
      <strong className="home-week-day-number">{day.dayLabel}</strong>
      <span className={`home-week-day-dot ${day.boughtCount ? "has-bought" : ""}`} aria-hidden="true" />
    </button>
  );
}

type HomeTicketFolderCardProps = {
  card: HomeTicketFolderCardModel;
};

function HomeTicketFolderCard({ card }: HomeTicketFolderCardProps) {
  return (
    <article className="home-ticket-card" data-ticket-card={card.id}>
      <div className="home-ticket-card-top">
        <span className="home-ticket-badge">{card.badgeLabel}</span>
        <div className="home-ticket-thumb" aria-hidden="true" />
      </div>

      <div className="home-ticket-card-copy">
        <strong className="home-ticket-time">{card.timeLabel}</strong>
        <h3 className="home-ticket-title">{card.title}</h3>
        <p className="home-ticket-venue">{card.venueLabel}</p>
      </div>

      <div className="home-ticket-meta-grid">
        <div className="home-ticket-meta-block">
          <span>SEAT</span>
          <strong>{card.seatLabel}</strong>
        </div>
        <div className="home-ticket-meta-block">
          <span>STATUS</span>
          <strong>{card.statusLabel}</strong>
        </div>
      </div>

      <Link className="home-ticket-action" to={`/shows/${encodeURIComponent(card.showId)}`}>
        <TicketIcon className="home-ticket-action-icon" />
        <span>{card.ticketLabel}</span>
      </Link>
    </article>
  );
}

export function HomePage() {
  const { showStateById } = useAppShellContext();
  const todayKey = getTodayKey();
  const displayMonthKey = getCurrentMonthKey();
  const [selectedDateState, setSelectedDateState] = useState(todayKey);
  const [monthCalendars, setMonthCalendars] = useState<Record<string, CalendarResponse | null>>({});
  const [changes, setChanges] = useState<ChangeItem[]>([]);
  const [error, setError] = useState("");

  const weekDates = useMemo(() => getWeekDateKeys(todayKey), [todayKey]);
  const weekDateSet = useMemo(() => new Set(weekDates), [weekDates]);
  const selectedDate = weekDateSet.has(selectedDateState) ? selectedDateState : todayKey;
  const monthWindow = useMemo(() => getMonthWindowKeys(displayMonthKey), [displayMonthKey]);
  const loading = monthWindow.some((month) => !(month in monthCalendars));

  useEffect(() => {
    let cancelled = false;

    Promise.all(
      monthWindow.map(async (month) => {
        try {
          const response = await api.getCalendar({ month });
          return [month, response] as const;
        } catch {
          return [month, null] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) {
        return;
      }

      setMonthCalendars((current) => ({
        ...current,
        ...Object.fromEntries(entries),
      }));

      if (entries.some(([, response]) => !response)) {
        setError("部分周视图数据加载失败，首页先展示当前拿到的内容。");
      } else {
        setError("");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [monthWindow]);

  useEffect(() => {
    let cancelled = false;

    api
      .getChanges("all", 8)
      .then((response) => {
        if (!cancelled) {
          setChanges(response.changes);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setChanges([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const weekItems = useMemo(
    () =>
      buildPersonalCalendarListItems(monthCalendars, showStateById, weekDates[0], 8).filter((item) =>
        weekDateSet.has(item.event.date),
      ),
    [monthCalendars, showStateById, weekDateSet, weekDates],
  );

  const boughtItems = useMemo(() => weekItems.filter((item) => item.status === "bought"), [weekItems]);
  const selectedBoughtItems = useMemo(
    () => boughtItems.filter((item) => item.event.date === selectedDate),
    [boughtItems, selectedDate],
  );
  const selectedWatchCount = useMemo(
    () => weekItems.filter((item) => item.status === "watch" && item.event.date === selectedDate).length,
    [selectedDate, weekItems],
  );

  const boughtCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const date of weekDates) {
      counts.set(date, 0);
    }
    for (const item of boughtItems) {
      counts.set(item.event.date, (counts.get(item.event.date) ?? 0) + 1);
    }
    return counts;
  }, [boughtItems, weekDates]);

  const weekDayModels = useMemo(
    () => buildWeekDayModels(weekDates, displayMonthKey, selectedDate, todayKey, boughtCountByDate),
    [boughtCountByDate, displayMonthKey, selectedDate, todayKey, weekDates],
  );
  const alertStrip = useMemo(() => buildAlertStripModel(changes), [changes]);
  const ticketFolders = useMemo(
    () => buildTicketFolderCards(selectedBoughtItems, todayKey),
    [selectedBoughtItems, todayKey],
  );

  const selectDate = (date: string) => {
    startTransition(() => {
      setSelectedDateState(date);
    });
  };

  return (
    <section className="page home-week-page">
      <section className="home-week-shell">
        <header className="home-week-header">
          <div className="home-week-date-block" aria-label="今天日期">
            <strong className="home-week-date-day">{formatHeaderDay(todayKey)}</strong>
            <div className="home-week-date-copy">
              <span className="home-week-date-month">{formatHeaderMonth(todayKey)}</span>
              <span className="home-week-date-year">{formatHeaderYear(todayKey)}</span>
            </div>
          </div>

          <div className="home-week-header-actions">
            <Link className="home-header-icon-button" to="/changes" aria-label="消息提醒">
              <BellIcon className="home-header-icon" />
              {changes.length ? <span className="home-header-icon-badge" aria-hidden="true" /> : null}
            </Link>
            <button type="button" className="home-header-avatar" aria-label="个人头像">
              <AvatarIcon className="home-header-icon" />
            </button>
          </div>
        </header>

        <section className="home-view-mode-panel" aria-label="主页模式">
          <p className="home-view-mode-label">VIEW MODE</p>
          <div className="home-view-mode-row">
            <HomeViewModeButton label="周视图" icon={WeekModeIcon} active />
            <HomeViewModeButton label="月视图" icon={MonthModeIcon} />
            <HomeViewModeButton label="年视图" icon={YearModeIcon} />
          </div>
        </section>

        <section className="home-week-strip" aria-label="本周七天">
          {weekDayModels.map((day) => (
            <HomeWeekDayButton key={day.date} day={day} onSelect={selectDate} />
          ))}
        </section>

        <section className={`home-alert-strip ${alertStrip.isPlaceholder ? "is-placeholder" : ""}`} aria-label="突发消息提醒">
          <div className="home-alert-strip-icon">i</div>
          <div className="home-alert-strip-copy">
            <span className="home-alert-strip-label">{alertStrip.label}</span>
            <p>{alertStrip.message}</p>
          </div>
          <Link className="home-alert-strip-link" to="/changes">
            查看
          </Link>
        </section>

        <section className="home-ticket-section" aria-label="单日电子票夹">
          <div className="home-ticket-section-head">
            <div>
              <h2 className="home-ticket-section-title">单日电子票夹</h2>
              <p className="home-ticket-section-date">{formatFullDate(selectedDate)}</p>
            </div>
            <span className="home-ticket-section-count">
              {ticketFolders.length ? `${ticketFolders.length} 张已买票` : "暂无已买票"}
            </span>
          </div>

          {loading ? (
            <p className="loading-copy">正在同步这一周的票夹数据...</p>
          ) : ticketFolders.length ? (
            <div className="home-ticket-list">
              {ticketFolders.map((card) => (
                <HomeTicketFolderCard key={card.id} card={card} />
              ))}
            </div>
          ) : (
            <div className="home-ticket-empty" data-ticket-empty="true">
              <strong>这一天还没有已买电子票夹</strong>
              <p>1.2 首页的周视图只显示已买票夹，不会自动跳到最近有票的日期。</p>
              {selectedWatchCount ? <p>这一天有 {selectedWatchCount} 个想看未买场次，它们会留到 1.3 的月视图 / 年视图处理。</p> : null}
            </div>
          )}
        </section>
      </section>

      {error ? <p className="inline-error">{error}</p> : null}
    </section>
  );
}
