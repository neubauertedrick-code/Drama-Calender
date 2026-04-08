import { useEffect, useMemo, useState } from "react";
import { ShowCard } from "../components/ShowCard";
import { useAppShellContext } from "../components/AppShell";
import { api } from "../lib/api";
import { formatDateLabel, formatMonthLabel } from "../lib/format";
import type { CalendarResponse, ShowsResponse } from "../types";

function buildCalendarCells(month: string) {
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

export function CalendarPage() {
  const { meta, watchlistShowIds, toggleWatchlist } = useAppShellContext();
  const [sourceKey, setSourceKey] = useState("all");
  const [month, setMonth] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!month && meta?.months?.length) setMonth(meta.months[0]);
  }, [meta, month]);

  useEffect(() => {
    if (!month) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([api.getCalendar(month, sourceKey), api.getShows(month, sourceKey)])
      .then(([calendarData, showsData]) => {
        if (cancelled) return;
        setCalendar(calendarData);
        setShowsResponse(showsData);
        const availableDates = calendarData.day_summaries.map((item) => item.date);
        setSelectedDate((current) => (current && availableDates.includes(current) ? current : availableDates[0] || ""));
        setError("");
      })
      .catch((nextError: Error) => {
        if (!cancelled) setError(nextError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month, sourceKey]);

  const showsMap = useMemo(() => new Map((showsResponse?.shows ?? []).map((show) => [show.id, show])), [showsResponse]);
  const selectedEvents = selectedDate && calendar ? calendar.events_by_date[selectedDate] || [] : [];
  const calendarCells = useMemo(() => buildCalendarCells(month), [month]);

  return (
    <section className="panel">
      <div className="stats-grid">
        <div className="stat-card"><span>剧目</span><strong>{meta?.stats.show_count ?? 0}</strong></div>
        <div className="stat-card"><span>场次</span><strong>{meta?.stats.event_count ?? 0}</strong></div>
        <div className="stat-card"><span>变化</span><strong>{meta?.stats.recent_change_count ?? 0}</strong></div>
        <div className="stat-card"><span>想看</span><strong>{watchlistShowIds.length}</strong></div>
      </div>

      <div className="section-head">
        <div>
          <h2>完整月历</h2>
          <p>先看全局排期，再决定你要不要今天出手。</p>
        </div>
      </div>

      <div className="toolbar">
        <div className="segmented">
          {(meta?.sources ?? []).map((source) => (
            <button
              key={source.key}
              className={`segment ${sourceKey === source.key ? "is-active" : ""}`}
              onClick={() => setSourceKey(source.key)}
            >
              {source.label}
            </button>
          ))}
        </div>
        <select className="month-select" value={month} onChange={(event) => setMonth(event.target.value)}>
          {(meta?.months ?? []).map((item) => (
            <option key={item} value={item}>
              {formatMonthLabel(item)}
            </option>
          ))}
        </select>
      </div>

      {error ? <p className="inline-error">加载月历失败：{error}</p> : null}
      {loading ? <p className="loading-copy">月历加载中…</p> : null}

      <div className="calendar-grid">
        {["一", "二", "三", "四", "五", "六", "日"].map((weekday) => (
          <div key={weekday} className="weekday">{weekday}</div>
        ))}
        {calendarCells.map((dateValue, index) => {
          if (!dateValue) {
            return <div key={`blank-${index}`} className="day-cell blank" />;
          }
          const summary = calendar?.day_summaries.find((item) => item.date === dateValue);
          return (
            <button
              key={dateValue}
              className={`day-cell ${selectedDate === dateValue ? "is-selected" : ""}`}
              onClick={() => setSelectedDate(dateValue)}
            >
              <strong>{Number(dateValue.slice(8, 10))}</strong>
              <span>{summary?.event_count ?? 0}</span>
            </button>
          );
        })}
      </div>

      <div className="section-head">
        <div>
          <h2>{selectedDate ? formatDateLabel(selectedDate) : "当日演出"}</h2>
          <p>{selectedEvents.length ? `当天共 ${selectedEvents.length} 场` : "这个日期当前没有演出"}</p>
        </div>
      </div>

      <div className="stack">
        {selectedEvents.map((event) => {
          const show = showsMap.get(event.show_id);
          if (!show) return null;
          return (
            <ShowCard
              key={event.id}
              show={show}
              watched={watchlistShowIds.includes(show.id)}
              onToggleWatchlist={toggleWatchlist}
            />
          );
        })}
      </div>
    </section>
  );
}
