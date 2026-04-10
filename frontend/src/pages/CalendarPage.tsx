import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { buildCalendarCells, getCurrentMonthKey, getTodayKey } from "../lib/dashboard";
import { formatCompactDateLabel, formatDateTimeLabel, formatMonthLabel } from "../lib/format";
import type { CalendarResponse, EventItem, SourceOption } from "../types";

const WEEKDAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"];

function ensureAllSourceOption(sources: SourceOption[] | undefined) {
  const items = sources ?? [];
  if (items.some((item) => item.key === "all")) {
    return items;
  }

  return [{ key: "all", label: "全部来源" }, ...items];
}

function pickSelectedDate(currentDate: string, resolvedMonth: string) {
  if (currentDate && currentDate.startsWith(resolvedMonth)) {
    return currentDate;
  }

  const todayKey = getTodayKey();
  if (todayKey.startsWith(resolvedMonth)) {
    return todayKey;
  }

  return `${resolvedMonth}-01`;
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
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const availableMonths = meta?.months ?? [];
  const sourceOptions = ensureAllSourceOption(meta?.sources);
  const currentMonthKey = getCurrentMonthKey();
  const resolvedMonth = month || (availableMonths.includes(currentMonthKey) ? currentMonthKey : availableMonths[0] || "");
  const todayKey = getTodayKey();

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
      .then((response) => {
        if (cancelled) {
          return;
        }

        setCalendar(response);
        setSelectedDate((current) => pickSelectedDate(current, resolvedMonth));
      })
      .catch((nextError: Error) => {
        if (cancelled) {
          return;
        }

        setError(nextError.message);
        setCalendar(null);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedMonth, sourceKey, category, venueName, district]);

  const calendarCells = useMemo(
    () => buildCalendarCells(resolvedMonth, calendar, showStateById),
    [calendar, resolvedMonth, showStateById],
  );
  const activeFilterLabels = useMemo(() => {
    const labels = [resolvedMonth ? formatMonthLabel(resolvedMonth) : ""];

    if (sourceKey !== "all") {
      const sourceLabel = sourceOptions.find((source) => source.key === sourceKey)?.label;
      if (sourceLabel) {
        labels.push(sourceLabel);
      }
    }
    if (category) {
      labels.push(category);
    }
    if (district) {
      labels.push(district);
    }
    if (venueName) {
      labels.push(venueName);
    }

    return labels.filter(Boolean);
  }, [category, district, resolvedMonth, sourceKey, sourceOptions, venueName]);

  const selectedEvents: EventItem[] = resolvedMonth && selectedDate && calendar ? calendar.events_by_date[selectedDate] || [] : [];
  const monthHasEvents = resolvedMonth ? (calendar?.day_summaries ?? []).some((day) => day.event_count > 0) : false;

  const resetFilters = () => {
    setLoading(true);
    setError("");
    setSourceKey("all");
    setCategory("");
    setVenueName("");
    setDistrict("");
  };

  return (
    <section className="page">
      <section className="card section-card search-hero-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">搜索</p>
            <h2 className="page-title">按月筛北京演出</h2>
            <p className="page-subtitle">先看真实当前月和你点中的那一天，再按筛选条件缩小范围，不替你自动跳到有结果的日期。</p>
          </div>
        </div>

        <div className="calendar-toolbar">
          <select
            className="app-select"
            value={resolvedMonth}
            onChange={(event) => {
              setLoading(true);
              setError("");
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
                setLoading(true);
                setError("");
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
                setLoading(true);
                setError("");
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
                setLoading(true);
                setError("");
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
                setLoading(true);
                setError("");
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
                setLoading(true);
                setError("");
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

        <div className="scroll-row filter-chip-row" aria-label="当前筛选条件">
          {activeFilterLabels.map((label, index) => (
            <span key={`${label}-${index}`} className={`meta-pill ${index === 0 ? "" : "meta-pill-muted"}`.trim()}>
              {label}
            </span>
          ))}
          {!activeFilterLabels.length ? <span className="meta-pill meta-pill-muted">当前未加额外筛选</span> : null}
        </div>
      </section>

      {resolvedMonth && loading ? <p className="loading-copy">正在整理这个月的演出分布...</p> : null}
      {error ? <p className="inline-error">剧历加载失败：{error}</p> : null}

      <section className="card section-card">
        {!resolvedMonth ? (
          <div className="empty-state">还没有可浏览的月份，等同步完成后再回来看看。</div>
        ) : (
          <div className="calendar-preview-card">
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
          <div className="empty-state">
            {monthHasEvents
              ? "当前选中日期在当前筛选条件下没有演出。你可以继续点这个月的其他日期查看。"
              : "当前月份在这组筛选条件下还没有演出。月历会继续停在这个月，方便你改日期或调整筛选。"}
          </div>
        ) : (
          <div className="agenda-list">
            {selectedEvents.map((event) => (
              <article key={event.id} className="agenda-card">
                <div className="agenda-time">{event.time || "全天"}</div>
                <div className="agenda-body">
                  <div className="event-card-top">
                    <div>
                      <p className="event-title">{event.short_title || event.title}</p>
                      <p className="event-meta">
                        {event.venue_name || event.venue || "场馆待定"}
                        {event.district ? ` · ${event.district}` : ""}
                      </p>
                    </div>
                    <ShowStateBadge status={getShowStatus(event.show_id)} />
                  </div>

                  <p className="event-meta">{formatDateTimeLabel(event.date, event.time)}</p>
                  <p className="event-meta">{event.price || "票价待更新"} · {event.status || "票务状态待确认"}</p>

                  <div className="card-actions">
                    <Link className="ghost-link" to={`/shows/${encodeURIComponent(event.show_id)}`}>
                      查看详情
                    </Link>
                    <a className="ghost-link" href={event.booking_url || event.detail_url} target="_blank" rel="noreferrer">
                      官方入口
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
