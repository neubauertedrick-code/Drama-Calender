import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChangeCard } from "../components/ChangeCard";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import {
  buildChangePreview,
  buildHomeEventCards,
  buildHomeReminderModels,
  buildHomeSummary,
  getCurrentMonthKey,
  getNextMonthKey,
} from "../lib/dashboard";
import { formatDateTimeLabel } from "../lib/format";
import type { CalendarResponse, ChangesResponse, EventItem, ShowsResponse } from "../types";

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

export function HomePage() {
  const { meta, showStateById } = useAppShellContext();
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [changesResponse, setChangesResponse] = useState<ChangesResponse | null>(null);
  const [currentCalendar, setCurrentCalendar] = useState<CalendarResponse | null>(null);
  const [nextCalendar, setNextCalendar] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const months = meta?.months ?? [];
  const preferredMonth = getCurrentMonthKey();
  const currentMonth = months.includes(preferredMonth) ? preferredMonth : months[0] ?? "";
  const nextMonth = currentMonth ? (() => {
    const candidate = getNextMonthKey(currentMonth);
    return months.includes(candidate) ? candidate : "";
  })() : "";

  useEffect(() => {
    if (!currentMonth) {
      return;
    }

    let cancelled = false;

    Promise.all([
      api.getShows(),
      api.getChanges("all", 8),
      api.getCalendar({ month: currentMonth }),
      nextMonth ? api.getCalendar({ month: nextMonth }) : Promise.resolve(null),
    ])
      .then(([showsData, changesData, currentCalendarData, nextCalendarData]) => {
        if (cancelled) return;

        setShowsResponse(showsData);
        setChangesResponse(changesData);
        setCurrentCalendar(currentCalendarData);
        setNextCalendar(nextCalendarData);
        setError("");
      })
      .catch((nextError: Error) => {
        if (!cancelled) {
          setError(nextError.message);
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
  }, [currentMonth, nextMonth]);

  const upcomingEvents = useMemo(() => flattenEvents([currentCalendar, nextCalendar]), [currentCalendar, nextCalendar]);
  const summary = useMemo(
    () => buildHomeSummary(showsResponse?.shows ?? [], upcomingEvents, showStateById),
    [showStateById, showsResponse?.shows, upcomingEvents],
  );
  const recentEventCards = useMemo(
    () => buildHomeEventCards(upcomingEvents, showStateById, 5),
    [showStateById, upcomingEvents],
  );
  const reminderCards = useMemo(
    () => buildHomeReminderModels(showsResponse?.shows ?? [], showStateById, 4),
    [showStateById, showsResponse?.shows],
  );
  const changePreview = useMemo(
    () => buildChangePreview(changesResponse?.changes ?? [], 4),
    [changesResponse?.changes],
  );

  return (
    <section className="page">
      <section className="card section-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">首页</p>
            <h2 className="page-title">最近先看这些</h2>
            <p className="page-subtitle">第一屏只回答四件事：最近能看什么、想看什么、买没买、离开演还有几天。</p>
          </div>
          <Link className="ghost-link" to="/calendar">
            打开剧历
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

      {loading ? <p className="loading-copy">正在整理最近可看的演出…</p> : null}
      {error ? <p className="inline-error">首页加载失败：{error}</p> : null}

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">最近可看</p>
            <h3 className="section-title">今天到未来 7 天</h3>
          </div>
          <Link className="ghost-link" to="/calendar">
            看完整剧历
          </Link>
        </div>

        {!recentEventCards.length ? (
          <div className="empty-state">这几天还没有可以优先展示的场次。</div>
        ) : (
          <div className="stack-list">
            {recentEventCards.map((item) => (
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
            <p className="page-kicker">提醒</p>
            <h3 className="section-title">想看和已买</h3>
          </div>
          <Link className="ghost-link" to="/me">
            去我的
          </Link>
        </div>

        {!reminderCards.length ? (
          <div className="empty-state">先把演出标记为想看或已买，这里就会开始提醒你。</div>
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
            <p className="page-kicker">最近变化</p>
            <h3 className="section-title">只看值得留意的</h3>
          </div>
          <Link className="ghost-link" to="/changes">
            查看全部
          </Link>
        </div>

        {!changePreview.length ? (
          <div className="empty-state">最近还没有需要特别留意的变化。</div>
        ) : (
          <div className="stack-list">
            {changePreview.map((change) => (
              <ChangeCard key={change.id} change={change} />
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
