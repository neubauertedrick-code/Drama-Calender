import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChangeCard } from "../components/ChangeCard";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import {
  buildCalendarCells,
  buildChangePreview,
  buildHomeEventCards,
  buildHomeReminderModels,
  buildHomeSummary,
  getCurrentMonthKey,
  getNextMonthKey,
  getTodayKey,
} from "../lib/dashboard";
import { formatCompactDateLabel, formatDateTimeLabel, formatMonthLabel } from "../lib/format";
import type { CalendarResponse, ChangesResponse, EventItem, ShowsResponse, SourceOption } from "../types";

const WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"];

function ensureAllSourceOption(sources: SourceOption[] | undefined) {
  const items = sources ?? [];
  if (items.some((item) => item.key === "all")) {
    return items;
  }
  return [{ key: "all", label: "全部来源" }, ...items];
}

function flattenEvents(calendars: Array<CalendarResponse | null>) {
  const deduped = new Map<string, EventItem>();

  for (const calendar of calendars) {
    if (!calendar) continue;

    for (const items of Object.values(calendar.events_by_date)) {
      for (const event of items) {
        deduped.set(event.id, event);
      }
    }
  }

  return Array.from(deduped.values());
}

export function CalendarPage() {
  const { meta, showStateById, getShowStatus } = useAppShellContext();
  const [sourceKey, setSourceKey] = useState("all");
  const [category, setCategory] = useState("");
  const [venueName, setVenueName] = useState("");
  const [district, setDistrict] = useState("");
  const [month, setMonth] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [actionShowsResponse, setActionShowsResponse] = useState<ShowsResponse | null>(null);
  const [actionChangesResponse, setActionChangesResponse] = useState<ChangesResponse | null>(null);
  const [actionCurrentCalendar, setActionCurrentCalendar] = useState<CalendarResponse | null>(null);
  const [actionNextCalendar, setActionNextCalendar] = useState<CalendarResponse | null>(null);
  const [actionLoading, setActionLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [browseLoading, setBrowseLoading] = useState(true);
  const [browseError, setBrowseError] = useState("");

  const availableMonths = meta?.months ?? [];
  const sourceOptions = ensureAllSourceOption(meta?.sources);
  const currentMonthKey = getCurrentMonthKey();
  const actionMonth = availableMonths.includes(currentMonthKey) ? currentMonthKey : availableMonths[0] || "";
  const nextActionCandidate = actionMonth ? getNextMonthKey(actionMonth) : "";
  const nextActionMonth = nextActionCandidate && availableMonths.includes(nextActionCandidate) ? nextActionCandidate : "";
  const resolvedMonth = !month && availableMonths.includes(actionMonth) ? actionMonth : month || availableMonths[0] || "";

  useEffect(() => {
    if (!actionMonth) {
      return;
    }

    let cancelled = false;

    Promise.allSettled([
      api.getShows(),
      api.getChanges("all", 8),
      api.getCalendar({ month: actionMonth }),
      nextActionMonth ? api.getCalendar({ month: nextActionMonth }) : Promise.resolve(null),
    ])
      .then(([showsResult, changesResult, currentCalendarResult, nextCalendarResult]) => {
        if (cancelled) return;

        const failedLabels: string[] = [];

        if (showsResult.status === "fulfilled") {
          setActionShowsResponse(showsResult.value);
        } else {
          setActionShowsResponse(null);
          failedLabels.push("提醒清单");
        }

        if (changesResult.status === "fulfilled") {
          setActionChangesResponse(changesResult.value);
        } else {
          setActionChangesResponse(null);
          failedLabels.push("变化预览");
        }

        if (currentCalendarResult.status === "fulfilled") {
          setActionCurrentCalendar(currentCalendarResult.value);
        } else {
          setActionCurrentCalendar(null);
          failedLabels.push("本周场次");
        }

        if (!nextActionMonth) {
          setActionNextCalendar(null);
        } else if (nextCalendarResult.status === "fulfilled") {
          setActionNextCalendar(nextCalendarResult.value);
        } else {
          setActionNextCalendar(null);
          failedLabels.push("跨月场次");
        }

        setActionError(
          failedLabels.length ? `今日行动台部分数据加载失败：${failedLabels.join("、")}。下面的月历浏览仍可继续使用。` : "",
        );
      })
      .finally(() => {
        if (!cancelled) {
          setActionLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [actionMonth, nextActionMonth]);

  useEffect(() => {
    if (!resolvedMonth) {
      return;
    }

    let cancelled = false;

    api
      .getCalendar({
        month: resolvedMonth,
        sourceKey,
        category: category || undefined,
        venueName: venueName || undefined,
        district: district || undefined,
      })
      .then((calendarData) => {
        if (cancelled) return;

        setCalendar(calendarData);
        setBrowseError("");
        setSelectedDate((current) => {
          const todayKey = getTodayKey();
          const currentStillValid = Boolean(current) && current.startsWith(calendarData.selected_month);

          if (currentStillValid) {
            return current;
          }

          if (calendarData.selected_month === todayKey.slice(0, 7)) {
            return todayKey;
          }

          return calendarData.day_summaries[0]?.date || `${calendarData.selected_month}-01`;
        });
      })
      .catch((nextError: Error) => {
        if (!cancelled) {
          setBrowseError(nextError.message);
          setCalendar(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBrowseLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedMonth, sourceKey, category, venueName, district]);

  const todayKey = getTodayKey();
  const actionEvents = useMemo(() => flattenEvents([actionCurrentCalendar, actionNextCalendar]), [actionCurrentCalendar, actionNextCalendar]);
  const summary = useMemo(
    () => buildHomeSummary(actionShowsResponse?.shows ?? [], actionEvents, showStateById),
    [actionEvents, actionShowsResponse?.shows, showStateById],
  );
  const priorityCards = useMemo(
    () => buildHomeEventCards(actionEvents, showStateById, 5),
    [actionEvents, showStateById],
  );
  const reminderCards = useMemo(
    () => buildHomeReminderModels(actionShowsResponse?.shows ?? [], showStateById, 4),
    [actionShowsResponse?.shows, showStateById],
  );
  const changePreview = useMemo(
    () => buildChangePreview(actionChangesResponse?.changes ?? [], 4),
    [actionChangesResponse?.changes],
  );
  const isActionLoading = actionLoading && Boolean(actionMonth || !meta);
  const isBrowseLoading = browseLoading && Boolean(resolvedMonth || !meta);
  const calendarCells = useMemo(
    () => buildCalendarCells(resolvedMonth, calendar, showStateById),
    [calendar, resolvedMonth, showStateById],
  );
  const selectedEvents = selectedDate && calendar ? calendar.events_by_date[selectedDate] || [] : [];

  const resetFilters = () => {
    setBrowseLoading(true);
    setBrowseError("");
    setSourceKey("all");
    setCategory("");
    setVenueName("");
    setDistrict("");
  };

  return (
    <section className="page">
      <section className="card section-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">今日行动台</p>
            <h2 className="page-title">先看这周该处理什么</h2>
            <p className="page-subtitle">第一屏只回答三件事：最近有什么、这周优先处理哪几场、哪些变化值得先看一眼。</p>
          </div>
          <Link className="ghost-link" to="/changes">
            看变化
          </Link>
        </div>

        <div className="summary-card">
          <div className="summary-main">
            <span className="summary-label">今天</span>
            <strong>{summary.today_label}</strong>
          </div>
          <div className="summary-grid">
            <div className="summary-item">
              <span>本周可看</span>
              <strong>{summary.week_event_count}</strong>
            </div>
            <div className="summary-item">
              <span>想看未买</span>
              <strong>{summary.watch_count}</strong>
            </div>
            <div className="summary-item">
              <span>已买待看</span>
              <strong>{summary.bought_count}</strong>
            </div>
          </div>
        </div>
      </section>

      {isActionLoading ? <p className="loading-copy">正在整理这周最值得先看的演出…</p> : null}
      {actionError ? <p className="inline-error">{actionError}</p> : null}

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">本周优先处理</p>
            <h3 className="section-title">今天到未来 7 天</h3>
          </div>
          <Link className="ghost-link" to="/me">
            看我的标记
          </Link>
        </div>

        {!priorityCards.length ? (
          <div className="empty-state">未来 7 天还没有需要优先处理的场次，先慢慢看剧历就好。</div>
        ) : (
          <div className="stack-list">
            {priorityCards.map((item) => (
              <Link key={item.event.id} to={`/shows/${encodeURIComponent(item.event.show_id)}`} className="event-card">
                <div className="event-card-top">
                  <div>
                    <p className="event-title">{item.event.short_title || item.event.title}</p>
                    <p className="event-meta">{formatDateTimeLabel(item.event.date, item.event.time)}</p>
                  </div>
                  <div className="event-top-side">
                    <ShowStateBadge status={item.status} />
                    <small>{item.countdown_label}</small>
                  </div>
                </div>
                <p className="event-meta">
                  {item.event.venue_name || item.event.venue || "场馆待定"}
                  {item.event.district ? ` · ${item.event.district}` : ""}
                </p>
                <p className="event-meta">
                  {item.event.price || "票价待更新"} · {item.event.status || "票务状态待确认"}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">我的提醒</p>
            <h3 className="section-title">想看和已买</h3>
          </div>
          <Link className="ghost-link" to="/me">
            去我的
          </Link>
        </div>

        {!reminderCards.length ? (
          <div className="empty-state">先把演出标记为想看或已买，这里就会开始帮你收束注意力。</div>
        ) : (
          <div className="stack-list">
            {reminderCards.map((item) => (
              <Link key={`${item.status}-${item.show.id}`} to={`/shows/${encodeURIComponent(item.show.id)}`} className="reminder-card">
                <div className="event-card-top">
                  <div>
                    <p className="event-title">{item.show.short_title || item.show.title}</p>
                    <p className="event-meta">{item.title}</p>
                  </div>
                  <ShowStateBadge status={item.status} />
                </div>
                <p className="reminder-countdown">{item.countdown_label}</p>
                <p className="event-meta">{item.show.next_event_label || "场次待定"}</p>
                <p className="event-meta">{item.detail}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">值得留意的变化</p>
            <h3 className="section-title">先看会影响决策的更新</h3>
          </div>
          <Link className="ghost-link" to="/changes">
            查看全部
          </Link>
        </div>

        {!changePreview.length ? (
          <div className="empty-state">最近还没有需要特别留意的变化，先按日期慢慢看就好。</div>
        ) : (
          <div className="stack-list">
            {changePreview.map((change) => (
              <ChangeCard key={change.id} change={change} />
            ))}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">月历浏览</p>
            <h2 className="page-title">再按日期慢慢看</h2>
            <p className="page-subtitle">下面的月份和筛选只影响浏览区，不会打断上面的行动台。</p>
          </div>
        </div>

        <div className="calendar-toolbar">
          <select
            className="app-select"
            value={resolvedMonth}
            onChange={(event) => {
              setBrowseLoading(true);
              setBrowseError("");
              setMonth(event.target.value);
            }}
          >
            {availableMonths.map((item) => (
              <option key={item} value={item}>
                {formatMonthLabel(item)}
              </option>
            ))}
          </select>

          <div className="calendar-toolbar-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => {
                setBrowseLoading(true);
                setBrowseError("");
                setMonth(todayKey.slice(0, 7));
                setSelectedDate(todayKey);
              }}
            >
              今天
            </button>
            <button type="button" className={`ghost-button ${showFilters ? "is-active" : ""}`} onClick={() => setShowFilters((current) => !current)}>
              筛选
            </button>
          </div>
        </div>

        {showFilters ? (
          <div className="filter-panel">
            <select
              className="app-select"
              value={sourceKey}
              onChange={(event) => {
                setBrowseLoading(true);
                setBrowseError("");
                setSourceKey(event.target.value);
              }}
            >
              {sourceOptions.map((source) => (
                <option key={source.key} value={source.key}>
                  {source.label}
                </option>
              ))}
            </select>
            <select
              className="app-select"
              value={category}
              onChange={(event) => {
                setBrowseLoading(true);
                setBrowseError("");
                setCategory(event.target.value);
              }}
            >
              <option value="">全部类型</option>
              {(meta?.categories ?? []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <select
              className="app-select"
              value={district}
              onChange={(event) => {
                setBrowseLoading(true);
                setBrowseError("");
                setDistrict(event.target.value);
              }}
            >
              <option value="">全部区域</option>
              {(meta?.districts ?? []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <select
              className="app-select"
              value={venueName}
              onChange={(event) => {
                setBrowseLoading(true);
                setBrowseError("");
                setVenueName(event.target.value);
              }}
            >
              <option value="">全部场馆</option>
              {(meta?.venues ?? []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <button type="button" className="ghost-button" onClick={resetFilters}>
              重置筛选
            </button>
          </div>
        ) : null}
      </section>

      {isBrowseLoading ? <p className="loading-copy">正在整理当前筛选下的剧历…</p> : null}
      {browseError ? <p className="inline-error">剧历加载失败：{browseError}</p> : null}

      <section className="card section-card">
        {!resolvedMonth ? (
          <div className="empty-state">还没有可浏览的月份，等同步完成后再回来看看。</div>
        ) : (
          <div className="month-grid">
            {WEEKDAY_LABELS.map((weekday) => (
              <div key={weekday} className="month-weekday">
                {weekday}
              </div>
            ))}

            {calendarCells.map((cell, index) => {
              if (!cell) {
                return <div key={`blank-${index}`} className="month-cell month-cell-blank" />;
              }

              const isToday = cell.date === todayKey;
              const isSelected = cell.date === selectedDate;

              return (
                <button
                  key={cell.date}
                  type="button"
                  className={`month-cell ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setSelectedDate(cell.date)}
                >
                  <div className="month-cell-head">
                    <strong>{Number(cell.date.slice(8, 10))}</strong>
                    <span>{cell.event_count ? `${cell.event_count} 场` : ""}</span>
                  </div>
                  {cell.marker_label ? <span className={`month-marker month-marker-${cell.marker_tone}`}>{cell.marker_label}</span> : null}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">当天场次</p>
            <h3 className="section-title">{selectedDate ? formatCompactDateLabel(selectedDate) : "请选择日期"}</h3>
          </div>
        </div>

        {!selectedEvents.length ? (
          <div className="empty-state">这一天还没有匹配到演出，换个日期或调整筛选试试。</div>
        ) : (
          <div className="stack-list">
            {selectedEvents.map((event) => (
              <article key={event.id} className="event-card">
                <div className="event-card-top">
                  <div>
                    <p className="event-title">{event.short_title || event.title}</p>
                    <p className="event-meta">{formatDateTimeLabel(event.date, event.time)}</p>
                  </div>
                  <ShowStateBadge status={getShowStatus(event.show_id)} />
                </div>

                <p className="event-meta">
                  {event.venue_name || event.venue || "场馆待定"}
                  {event.district ? ` · ${event.district}` : ""}
                </p>
                <p className="event-meta">
                  {event.price || "票价待更新"} · {event.status || "票务状态待确认"}
                </p>

                <div className="card-actions">
                  <Link className="ghost-link" to={`/shows/${encodeURIComponent(event.show_id)}`}>
                    查看详情
                  </Link>
                  <a className="ghost-link" href={event.booking_url || event.detail_url} target="_blank" rel="noreferrer">
                    官方入口
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
