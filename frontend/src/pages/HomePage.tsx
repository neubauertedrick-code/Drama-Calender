import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ShowStateActions } from "../components/ShowStateActions";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import {
  buildPersonalCalendarListItems,
  buildPersonalCalendarMonthCells,
  buildPersonalCalendarWeekLaneItems,
  findBestSelectedDate,
  getCurrentMonthKey,
  getMonthWindowKeys,
  getTodayKey,
  getWeekDateKeys,
} from "../lib/dashboard";
import {
  formatDateTimeLabel,
  formatMonthDayLabel,
  formatMonthLabel,
  formatShortWeekday,
  formatWeekLabel,
} from "../lib/format";
import type { CalendarResponse, PersonalCalendarListItem, PersonalCalendarView } from "../types";

const WEEKDAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"];
const EMPTY_MONTHS: string[] = [];
const VIEW_OPTIONS: Array<{ value: PersonalCalendarView; label: string }> = [
  { value: "list", label: "列表" },
  { value: "overview", label: "总览" },
  { value: "week", label: "周视图" },
];

function pickInitialMonth(months: string[]) {
  const currentMonth = getCurrentMonthKey();
  return months.includes(currentMonth) ? currentMonth : months[0] ?? "";
}

function groupItemsByDate(items: PersonalCalendarListItem[]) {
  const grouped = new Map<string, PersonalCalendarListItem[]>();

  for (const item of items) {
    const bucket = grouped.get(item.event.date) ?? [];
    bucket.push(item);
    grouped.set(item.event.date, bucket);
  }

  return [...grouped.entries()].map(([date, dateItems]) => ({
    date,
    items: dateItems,
  }));
}

function getMonthSwitchLabel(months: string[], activeMonth: string, offset: -1 | 1) {
  const currentIndex = months.indexOf(activeMonth);
  const nextIndex = currentIndex + offset;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= months.length) {
    return "";
  }
  return months[nextIndex];
}

function filterItemsByMonth(items: PersonalCalendarListItem[], month: string) {
  return items.filter((item) => item.event.date.startsWith(month));
}

export function HomePage() {
  const { meta, showStateById, getShowStatus, setShowStatus, clearShowStatus } = useAppShellContext();
  const [activeView, setActiveView] = useState<PersonalCalendarView>("overview");
  const [activeMonth, setActiveMonth] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [monthCalendars, setMonthCalendars] = useState<Record<string, CalendarResponse | null>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const availableMonths = meta?.months ?? EMPTY_MONTHS;
  const resolvedActiveMonth = activeMonth || pickInitialMonth(availableMonths);
  const todayKey = getTodayKey();
  const monthStartDate = resolvedActiveMonth ? `${resolvedActiveMonth}-01` : todayKey;
  const watchedCount = Object.values(showStateById).filter((item) => item.status === "watch").length;
  const boughtCount = Object.values(showStateById).filter((item) => item.status === "bought").length;
  const hasPersonalShows = watchedCount + boughtCount > 0;

  const monthWindow = useMemo(
    () => getMonthWindowKeys(resolvedActiveMonth).filter((month) => availableMonths.includes(month)),
    [availableMonths, resolvedActiveMonth],
  );

  useEffect(() => {
    if (!monthWindow.length) {
      return;
    }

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
    )
      .then((entries) => {
        if (cancelled) {
          return;
        }

        setMonthCalendars(Object.fromEntries(entries));

        if (entries.some(([, response]) => !response)) {
          setError("部分月份加载失败，下面先展示已拿到的个人剧历。");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [monthWindow]);

  const activeCalendar = resolvedActiveMonth ? monthCalendars[resolvedActiveMonth] ?? null : null;
  const resolvedSelectedDate = useMemo(
    () => findBestSelectedDate(resolvedActiveMonth, activeCalendar, showStateById, selectedDate),
    [activeCalendar, resolvedActiveMonth, selectedDate, showStateById],
  );

  const monthCells = useMemo(
    () => buildPersonalCalendarMonthCells(resolvedActiveMonth, activeCalendar, showStateById),
    [activeCalendar, resolvedActiveMonth, showStateById],
  );

  const monthPersonalItems = useMemo(
    () =>
      filterItemsByMonth(
        buildPersonalCalendarListItems(monthCalendars, showStateById, monthStartDate, 40),
        resolvedActiveMonth,
      ),
    [monthCalendars, monthStartDate, resolvedActiveMonth, showStateById],
  );

  const listItems = useMemo(
    () =>
      filterItemsByMonth(
        buildPersonalCalendarListItems(monthCalendars, showStateById, resolvedSelectedDate || monthStartDate, 40),
        resolvedActiveMonth,
      ),
    [monthCalendars, monthStartDate, resolvedActiveMonth, resolvedSelectedDate, showStateById],
  );

  const selectedDayItems = useMemo(
    () => monthPersonalItems.filter((item) => item.event.date === resolvedSelectedDate),
    [monthPersonalItems, resolvedSelectedDate],
  );

  const weekDates = useMemo(() => getWeekDateKeys(resolvedSelectedDate || todayKey), [resolvedSelectedDate, todayKey]);
  const weekItems = useMemo(
    () => buildPersonalCalendarWeekLaneItems(monthCalendars, showStateById, resolvedSelectedDate || todayKey),
    [monthCalendars, resolvedSelectedDate, showStateById, todayKey],
  );

  const weekAllDayItems = weekItems.filter((item) => item.all_day);
  const weekTimedItems = weekItems.filter((item) => !item.all_day);
  const listGroups = useMemo(() => groupItemsByDate(listItems), [listItems]);
  const currentMonthHasItems = monthPersonalItems.length > 0;
  const weekEventCount = weekItems.length;
  const upcomingHighlight = listItems[0] ?? monthPersonalItems[0] ?? null;
  const selectedDayCount = selectedDayItems.length;

  const timelineBounds = useMemo(() => {
    if (!weekTimedItems.length) {
      return {
        startHour: 10,
        endHour: 22,
      };
    }

    const starts = weekTimedItems.map((item) => item.start_minutes);
    const ends = weekTimedItems.map((item) => item.start_minutes + item.duration_minutes);
    const startHour = Math.max(8, Math.min(...starts.map((value) => Math.floor(value / 60))) - 1);
    const endHour = Math.min(23, Math.max(...ends.map((value) => Math.ceil(value / 60))) + 1);

    return {
      startHour,
      endHour: Math.max(endHour, startHour + 6),
    };
  }, [weekTimedItems]);

  const timelineHours = Array.from(
    { length: timelineBounds.endHour - timelineBounds.startHour + 1 },
    (_, index) => timelineBounds.startHour + index,
  );
  const previousMonth = getMonthSwitchLabel(availableMonths, resolvedActiveMonth, -1);
  const nextMonth = getMonthSwitchLabel(availableMonths, resolvedActiveMonth, 1);

  const startLoading = () => {
    setLoading(true);
    setError("");
  };

  const changeMonth = (nextMonthValue: string) => {
    if (!nextMonthValue || nextMonthValue === resolvedActiveMonth) {
      return;
    }

    startLoading();
    setActiveMonth(nextMonthValue);
    setSelectedDate("");
  };

  const selectDate = (date: string) => {
    const nextMonthValue = date.slice(0, 7);
    if (availableMonths.includes(nextMonthValue) && nextMonthValue !== resolvedActiveMonth) {
      startLoading();
      setActiveMonth(nextMonthValue);
    }

    setSelectedDate(date);
  };

  return (
    <section className="page">
      <section className="card section-card personal-hero">
        <div className="personal-hero-top">
          <div>
            <p className="page-kicker">个人剧历中心</p>
            <div className="personal-hero-heading">
              <h2 className="page-title">{resolvedActiveMonth ? formatMonthLabel(resolvedActiveMonth) : "我的剧历"}</h2>
              <span className="hero-week-label">{resolvedSelectedDate ? formatWeekLabel(resolvedSelectedDate) : ""}</span>
            </div>
            <p className="page-subtitle">先看到当前月和当前这一天，再决定是否继续看这个月的个人安排。</p>
          </div>

          <div className="calendar-nav-inline">
            <button type="button" className="ghost-button" disabled={!previousMonth} onClick={() => previousMonth && changeMonth(previousMonth)}>
              上月
            </button>
            <button
              type="button"
              className="ghost-button"
              onClick={() => {
                const currentMonth = pickInitialMonth(availableMonths);
                if (currentMonth && currentMonth !== resolvedActiveMonth) {
                  startLoading();
                  setActiveMonth(currentMonth);
                }
                setSelectedDate(todayKey);
              }}
            >
              今天
            </button>
            <button type="button" className="ghost-button" disabled={!nextMonth} onClick={() => nextMonth && changeMonth(nextMonth)}>
              下月
            </button>
          </div>
        </div>

        <div className="meta-pill-row">
          <span className="meta-pill">已买 {boughtCount}</span>
          <span className="meta-pill meta-pill-muted">想看未买 {watchedCount}</span>
          <span className="meta-pill meta-pill-muted">当前日期 {resolvedSelectedDate ? formatMonthDayLabel(resolvedSelectedDate) : "未选择"}</span>
        </div>

        <div className="hero-summary-grid">
          <article className="hero-summary-card">
            <span>本周安排</span>
            <strong>{weekEventCount}</strong>
            <small>围绕当前选中周收束</small>
          </article>
          <article className="hero-summary-card">
            <span>当天场次</span>
            <strong>{selectedDayCount}</strong>
            <small>只忠实显示当前选中日</small>
          </article>
          <article className="hero-summary-card">
            <span>继续观察</span>
            <strong>{watchedCount}</strong>
            <small>先盯变化，再决定是否出手</small>
          </article>
        </div>

        {upcomingHighlight ? (
          <article className="hero-focus-card">
            <div className="section-title-row">
              <div>
                <p className="page-kicker">{upcomingHighlight.status === "bought" ? "最近已买" : "最近该处理"}</p>
                <h3 className="section-title">{upcomingHighlight.event.short_title || upcomingHighlight.event.title}</h3>
                <p className="page-subtitle">
                  {upcomingHighlight.countdown_label} · {formatDateTimeLabel(upcomingHighlight.event.date, upcomingHighlight.event.time)}
                </p>
              </div>
              <ShowStateBadge status={upcomingHighlight.status} />
            </div>

            <p className="event-meta">
              {upcomingHighlight.event.venue_name || upcomingHighlight.event.venue || "场馆待定"}
              {upcomingHighlight.event.district ? ` · ${upcomingHighlight.event.district}` : ""}
            </p>
            <p className="event-meta">
              {upcomingHighlight.event.price || "票价待更新"} · {upcomingHighlight.event.status || "票务状态待确认"}
            </p>

            <div className="card-actions">
              <Link className="ghost-link" to={`/shows/${encodeURIComponent(upcomingHighlight.event.show_id)}`}>
                查看详情
              </Link>
              <button
                type="button"
                className="ghost-button"
                onClick={() => setActiveView(upcomingHighlight.status === "bought" ? "week" : "list")}
              >
                {upcomingHighlight.status === "bought" ? "切到周视图" : "切到列表"}
              </button>
            </div>
          </article>
        ) : (
          <div className="hero-focus-note">这个月还没有个人场次，先去搜索页把值得继续观察的演出收进来。</div>
        )}

        <div className="segmented view-segmented">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`segment-button ${activeView === option.value ? "is-active" : ""}`}
              onClick={() => setActiveView(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="week-strip">
          {weekDates.map((date) => {
            const dayCount = monthPersonalItems.filter((item) => item.event.date === date).length;
            const isSelected = date === resolvedSelectedDate;
            const isToday = date === todayKey;

            return (
              <button
                key={date}
                type="button"
                className={`week-strip-day ${isSelected ? "is-selected" : ""} ${isToday ? "is-today" : ""}`}
                onClick={() => selectDate(date)}
              >
                <span>{formatShortWeekday(date)}</span>
                <strong>{Number(date.slice(8, 10))}</strong>
                <small>{dayCount ? `${dayCount} 场` : "空"}</small>
              </button>
            );
          })}
        </div>
      </section>

      {!hasPersonalShows ? (
        <section className="card section-card">
          <div className="empty-state">你还没有把任何演出加入个人剧历。先去搜索页把演出标成“想看”或“已买”，这里就会开始按当前月显示。</div>
          <div className="card-actions">
            <Link className="ghost-link" to="/search">
              去搜索页添加
            </Link>
          </div>
        </section>
      ) : null}

      {hasPersonalShows && !currentMonthHasItems ? (
        <section className="card section-card">
          <div className="empty-state">这个月还没有已买或想看场次。首页会继续停在当前月，不会自动跳到未来月份。</div>
        </section>
      ) : null}

      {loading ? <p className="loading-copy">正在更新当前月附近的个人剧历...</p> : null}
      {error ? <p className="inline-error">{error}</p> : null}

      {activeView === "list" ? (
        <section className="stack-list">
          {!listGroups.length ? (
            <div className="card empty-state">
              {currentMonthHasItems ? "从当前选中日往后，这个月暂时没有更多个人场次。" : "这个月还没有个人场次。"}
            </div>
          ) : (
            <>
              {!selectedDayItems.length ? (
                <div className="card empty-state">当前选中日还没有个人场次，下面继续显示这个月后续已关注的安排。</div>
              ) : null}

              {listGroups.map((group) => (
                <section key={group.date} className="card section-card personal-list-group">
                  <div className="section-title-row">
                    <div>
                      <p className="page-kicker">
                        {group.date === resolvedSelectedDate ? "当前选中" : group.date === todayKey ? "今天" : "本月安排"}
                      </p>
                      <h3 className="section-title">{formatDateTimeLabel(group.date).replace(" 全天", "")}</h3>
                    </div>
                    <span className="status-badge status-badge-neutral">{group.items.length} 场</span>
                  </div>

                  <div className="stack-list compact-stack">
                    {group.items.map((item) => (
                      <article key={item.event.id} className="event-card personal-event-card">
                        <div className="event-card-top">
                          <div>
                            <p className="event-title">{item.event.short_title || item.event.title}</p>
                            <p className="event-meta">
                              {item.event.time || "时间待定"} · {item.event.venue_name || item.event.venue || "场馆待定"}
                              {item.event.district ? ` · ${item.event.district}` : ""}
                            </p>
                          </div>
                          <ShowStateBadge status={item.status} />
                        </div>

                        <p className="personal-primary">{item.countdown_label}</p>
                        <p className="event-meta">{item.event.price || "票价待更新"} · {item.event.status || "票务状态待确认"}</p>

                        <div className="card-actions card-actions-split">
                          <ShowStateActions
                            compact
                            activeStatus={getShowStatus(item.event.show_id)}
                            onSelect={(status) => setShowStatus(item.event.show_id, status)}
                            onClear={() => clearShowStatus(item.event.show_id)}
                          />
                          <Link className="ghost-link" to={`/shows/${encodeURIComponent(item.event.show_id)}`}>
                            查看详情
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
        </section>
      ) : null}

      {activeView === "overview" ? (
        <section className="card section-card">
          <div className="section-title-row">
            <div>
              <p className="page-kicker">总览</p>
              <h3 className="section-title">当前月我的剧历</h3>
              <p className="page-subtitle">月历继续保持在当前月，只用标记提醒你这个月有哪些已关注场次。</p>
            </div>
          </div>

          <div className="month-grid personal-month-grid">
            {WEEKDAY_LABELS.map((weekday) => (
              <div key={weekday} className="month-weekday">
                {weekday}
              </div>
            ))}

            {monthCells.map((cell, index) => {
              if (!cell) {
                return <div key={`blank-${index}`} className="month-cell month-cell-blank" />;
              }

              const isSelected = cell.date === resolvedSelectedDate;
              const isToday = cell.date === todayKey;

              return (
                <button
                  key={cell.date}
                  type="button"
                  className={`month-cell personal-month-cell ${isSelected ? "is-selected" : ""} ${isToday ? "is-today" : ""}`}
                  onClick={() => setSelectedDate(cell.date)}
                >
                  <div className="month-cell-head">
                    <strong>{Number(cell.date.slice(8, 10))}</strong>
                    <span>{cell.event_count ? `${cell.event_count} 场` : ""}</span>
                  </div>
                  <div className="month-cell-markers">
                    {cell.bought_count ? <span className="month-dot dot-bought" /> : null}
                    {cell.watch_count ? <span className="month-dot dot-watch" /> : null}
                  </div>
                  {cell.marker_label ? <span className={`month-marker month-marker-${cell.marker_tone}`}>{cell.marker_label}</span> : null}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {activeView === "week" ? (
        <section className="card section-card">
          <div className="section-title-row">
            <div>
              <p className="page-kicker">周视图</p>
              <h3 className="section-title">当前选中日所在周</h3>
              <p className="page-subtitle">周视图围绕当前选中日期展开，不会为了展示内容自动跳到别的日期。</p>
            </div>
          </div>

          {weekAllDayItems.length ? (
            <div className="all-day-row">
              {weekAllDayItems.map((item) => (
                <button
                  key={`all-day-${item.event.id}`}
                  type="button"
                  className={`all-day-chip tone-${item.status}`}
                  onClick={() => selectDate(item.date)}
                >
                  {formatMonthDayLabel(item.date)} · {item.event.short_title || item.event.title}
                </button>
              ))}
            </div>
          ) : null}

          {!weekTimedItems.length ? (
            <div className="empty-state">当前选中日所在周还没有可排进时间轴的个人场次。</div>
          ) : (
            <div className="week-timeline-shell">
              <div className="week-timeline">
                <div className="week-time-column">
                  {timelineHours.map((hour) => (
                    <div key={hour} className="week-time-label">
                      {String(hour).padStart(2, "0")}:00
                    </div>
                  ))}
                </div>

                {weekDates.map((date) => {
                  const dayItems = weekTimedItems.filter((item) => item.date === date);
                  const columnHeight = (timelineBounds.endHour - timelineBounds.startHour) * 76;

                  return (
                    <div
                      key={date}
                      className={`week-day-column ${date === resolvedSelectedDate ? "is-selected" : ""}`}
                      onClick={() => selectDate(date)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          selectDate(date);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                    >
                      {timelineHours.slice(0, -1).map((hour) => (
                        <div key={`${date}-${hour}`} className="week-hour-slot" />
                      ))}

                      {dayItems.map((item) => {
                        const top = ((item.start_minutes - timelineBounds.startHour * 60) / 60) * 76;
                        const rawHeight = (item.duration_minutes / 60) * 76;
                        const height = Math.min(Math.max(rawHeight, 52), Math.max(columnHeight - top - 8, 52));

                        return (
                          <button
                            key={item.event.id}
                            type="button"
                            className={`week-event-card tone-${item.status}`}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            onClick={(event) => {
                              event.stopPropagation();
                              selectDate(item.date);
                            }}
                          >
                            <strong>{item.event.time || "待定"}</strong>
                            <span>{item.event.short_title || item.event.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {activeView !== "list" ? (
        <section className="card section-card">
          <div className="section-title-row">
            <div>
              <p className="page-kicker">当天安排</p>
              <h3 className="section-title">{resolvedSelectedDate ? formatMonthDayLabel(resolvedSelectedDate) : "请选择日期"}</h3>
              <p className="page-subtitle">这里忠实显示当前选中日的个人场次；如果没有，就直接告诉你没有。</p>
            </div>
          </div>

          {!selectedDayItems.length ? (
            <div className="empty-state">
              {currentMonthHasItems ? "当前选中日还没有个人场次。" : "这个月还没有已买或想看场次，所以当前选中日也没有安排。"}
            </div>
          ) : (
            <div className="stack-list compact-stack">
              {selectedDayItems.map((item) => (
                <article key={item.event.id} className="event-card personal-event-card">
                  <div className="event-card-top">
                    <div>
                      <p className="event-title">{item.event.short_title || item.event.title}</p>
                      <p className="event-meta">
                        {formatDateTimeLabel(item.event.date, item.event.time)} · {item.event.venue_name || item.event.venue || "场馆待定"}
                      </p>
                    </div>
                    <ShowStateBadge status={item.status} />
                  </div>

                  <p className="personal-primary">{item.countdown_label}</p>
                  <p className="event-meta">{item.event.price || "票价待更新"} · {item.event.status || "票务状态待确认"}</p>

                  <div className="card-actions card-actions-split">
                    <ShowStateActions
                      compact
                      activeStatus={getShowStatus(item.event.show_id)}
                      onSelect={(status) => setShowStatus(item.event.show_id, status)}
                      onClear={() => clearShowStatus(item.event.show_id)}
                    />
                    <Link className="ghost-link" to={`/shows/${encodeURIComponent(item.event.show_id)}`}>
                      查看详情
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </section>
  );
}
