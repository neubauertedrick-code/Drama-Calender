import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChangeCard } from "../components/ChangeCard";
import { FocusShowCard } from "../components/FocusShowCard";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import {
  buildCalendarCells,
  buildChangeTimelineGroups,
  buildDashboardHeroModel,
  buildFocusShows,
  buildWatchlistBuckets,
} from "../lib/dashboard";
import { formatDateLabel, formatMonthLabel } from "../lib/format";
import type { CalendarResponse, ChangesResponse, ShowsResponse } from "../types";

export function CalendarPage() {
  const { meta, watchlistShowIds, toggleWatchlist } = useAppShellContext();
  const [sourceKey, setSourceKey] = useState("all");
  const [month, setMonth] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [changesResponse, setChangesResponse] = useState<ChangesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const resolvedMonth = month || meta?.months?.[0] || "";

  useEffect(() => {
    if (!resolvedMonth) return;
    let cancelled = false;

    Promise.all([api.getCalendar(resolvedMonth, sourceKey), api.getShows(undefined, sourceKey), api.getChanges(sourceKey, 18)])
      .then(([calendarData, showsData, changesData]) => {
        if (cancelled) return;
        setCalendar(calendarData);
        setShowsResponse(showsData);
        setChangesResponse(changesData);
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
  }, [resolvedMonth, sourceKey]);

  const heroModel = useMemo(
    () => buildDashboardHeroModel(meta, calendar, changesResponse?.changes ?? [], watchlistShowIds.length),
    [calendar, changesResponse?.changes, meta, watchlistShowIds.length],
  );
  const focusShows = useMemo(
    () => buildFocusShows(showsResponse?.shows ?? [], watchlistShowIds, changesResponse?.changes ?? [], 4),
    [changesResponse?.changes, showsResponse?.shows, watchlistShowIds],
  );
  const changeGroups = useMemo(
    () => buildChangeTimelineGroups(changesResponse?.changes ?? [], 10),
    [changesResponse?.changes],
  );
  const watchlistBuckets = useMemo(
    () => buildWatchlistBuckets(showsResponse?.shows ?? [], watchlistShowIds, changesResponse?.changes ?? []),
    [changesResponse?.changes, showsResponse?.shows, watchlistShowIds],
  );
  const selectedEvents = selectedDate && calendar ? calendar.events_by_date[selectedDate] || [] : [];
  const calendarCells = useMemo(() => buildCalendarCells(resolvedMonth), [resolvedMonth]);

  return (
    <section className="page page-dashboard">
      <section className="hero-panel dashboard-hero">
        <div className="hero-grid">
          <div className="hero-copy-block">
            <p className="eyebrow">总览 / 决策驾驶舱</p>
            <h2>先看变化，再决定今天要不要出手。</h2>
            <p className="hero-copy">
              这不是一张更好看的月历，而是一块把排期、票务和变化信号压缩成低成本判断的舞台面板。
            </p>
            <div className="hero-note-list">
              {heroModel.notes.map((note) => (
                <p key={note} className="hero-note">
                  {note}
                </p>
              ))}
            </div>
            <div className="actions">
              <Link className="primary-link" to="/changes">
                先看变化
              </Link>
              <Link className="secondary-link emphasized" to="/watchlist">
                看我的想看
              </Link>
            </div>
          </div>

          <div className="hero-side">
            <div className="stats-grid dashboard-stats">
              <div className="stat-card">
                <span>同步状态</span>
                <strong>{heroModel.syncStatusLabel}</strong>
                <p>{heroModel.syncSummary}</p>
              </div>
              <div className="stat-card">
                <span>想看剧目</span>
                <strong>{heroModel.watchlistCount}</strong>
                <p>围绕你的关注点收束视线</p>
              </div>
              <div className="stat-card">
                <span>最近变化</span>
                <strong>{heroModel.recentChangeCount}</strong>
                <p>优先处理真正影响决策的信号</p>
              </div>
            </div>

            <div className="spotlight-panel">
              <div className="section-head compact">
                <div>
                  <p className="section-kicker">未来 7 天</p>
                  <h3>重点场次</h3>
                </div>
              </div>
              {!heroModel.highlightEvents.length ? (
                <div className="empty-state">接下来 7 天暂时没有特别突出的重点场次，今天可以先看变化页。</div>
              ) : (
                <div className="spotlight-list">
                  {heroModel.highlightEvents.map((event) => (
                    <Link key={event.id} className="spotlight-item" to={`/shows/${encodeURIComponent(event.show_id)}`}>
                      <div>
                        <strong>{event.short_title || event.title}</strong>
                        <span>{formatDateLabel(event.date)}</span>
                      </div>
                      <p>{event.time_label || event.time || "时间待定"}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="section-kicker">今日优先</p>
            <h2>重点关注剧目</h2>
            <p>先处理今天值得判断的剧，再回头看全量信息。</p>
          </div>
          <Link className="section-cta" to="/watchlist">
            查看全部想看
          </Link>
        </div>
        {loading ? <p className="loading-copy">正在整理今天的关注清单...</p> : null}
        {error ? <p className="inline-error">加载总览失败：{error}</p> : null}
        {!loading && !focusShows.length ? <div className="empty-state">当前没有足够强的决策信号，先去变化页看看最新动态。</div> : null}
        <div className="stack focus-stack">
          {focusShows.map((item) => (
            <FocusShowCard
              key={item.show.id}
              item={item}
              watched={watchlistShowIds.includes(item.show.id)}
              onToggleWatchlist={toggleWatchlist}
            />
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="section-kicker">变化优先</p>
            <h2>最近变化时间线</h2>
            <p>先看会动摇判断的变化，再决定要不要深入某个剧目。</p>
          </div>
          <Link className="section-cta" to="/changes">
            打开变化中心
          </Link>
        </div>
        {!changeGroups.length ? (
          <div className="empty-state">当前还没有足够新的变化记录，等下一轮同步后这里会变得非常有用。</div>
        ) : (
          <div className="timeline-groups">
            {changeGroups.map((group) => (
              <section key={group.id} className="timeline-group">
                <div className="timeline-group-head">
                  <div>
                    <h3>{group.title}</h3>
                    <p>{group.description}</p>
                  </div>
                </div>
                <div className="stack">
                  {group.changes.map((change) => (
                    <ChangeCard key={change.id} change={change} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="section-kicker">想看摘要</p>
            <h2>我的关注分层</h2>
            <p>把想看列表按行动优先级分层，避免它重新变成一个漫长清单。</p>
          </div>
          <Link className="section-cta" to="/watchlist">
            去想看页
          </Link>
        </div>
        {!watchlistBuckets.length ? (
          <div className="empty-state">你还没有加入想看剧目。先从“重点关注剧目”里挑几个放进来，首页就会更懂你。</div>
        ) : (
          <div className="watchlist-bucket-grid">
            {watchlistBuckets.map((bucket) => (
              <section key={bucket.id} className="bucket-card">
                <div className="bucket-head">
                  <div>
                    <h3>{bucket.title}</h3>
                    <p>{bucket.description}</p>
                  </div>
                  <span className="bucket-count">{bucket.items.length}</span>
                </div>
                <div className="bucket-list">
                  {bucket.items.slice(0, 3).map((item) => (
                    <Link key={item.show.id} className="bucket-row" to={`/shows/${encodeURIComponent(item.show.id)}`}>
                      <div>
                        <strong>{item.show.short_title || item.show.title}</strong>
                        <span>{item.urgency.label}</span>
                      </div>
                      <p>{item.show.next_event_label || "场次待定"}</p>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="section-kicker">完整排期</p>
            <h2>紧凑排期区</h2>
            <p>当你需要看全局时，完整月历仍然在这里，只是不再抢占首屏。</p>
          </div>
        </div>

        <div className="toolbar">
          <div className="segmented">
            {(meta?.sources ?? []).map((source) => (
              <button
                key={source.key}
                type="button"
                className={`segment ${sourceKey === source.key ? "is-active" : ""}`}
                onClick={() => {
                  setLoading(true);
                  setError("");
                  setSourceKey(source.key);
                }}
              >
                {source.label}
              </button>
            ))}
          </div>
          <select
            className="month-select"
            value={resolvedMonth}
            onChange={(event) => {
              setLoading(true);
              setError("");
              setMonth(event.target.value);
            }}
          >
            {(meta?.months ?? []).map((item) => (
              <option key={item} value={item}>
                {formatMonthLabel(item)}
              </option>
            ))}
          </select>
        </div>

        <div className="schedule-layout">
          <div className="calendar-panel">
            <div className="calendar-grid compact-calendar">
              {["一", "二", "三", "四", "五", "六", "日"].map((weekday) => (
                <div key={weekday} className="weekday">
                  {weekday}
                </div>
              ))}
              {calendarCells.map((dateValue, index) => {
                if (!dateValue) {
                  return <div key={`blank-${index}`} className="day-cell blank" />;
                }
                const summary = calendar?.day_summaries.find((item) => item.date === dateValue);
                return (
                  <button
                    key={dateValue}
                    type="button"
                    className={`day-cell ${selectedDate === dateValue ? "is-selected" : ""}`}
                    onClick={() => setSelectedDate(dateValue)}
                  >
                    <strong>{Number(dateValue.slice(8, 10))}</strong>
                    <span>{summary?.event_count ?? 0} 场</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="agenda-panel">
            <div className="section-head compact">
              <div>
                <p className="section-kicker">当日排期</p>
                <h3>{selectedDate ? formatDateLabel(selectedDate) : "请选择日期"}</h3>
                <p>{selectedEvents.length ? `这一天共有 ${selectedEvents.length} 场演出。` : "当前选择日期还没有演出。"}</p>
              </div>
            </div>
            <div className="stack">
              {!selectedEvents.length ? <div className="empty-state">换一天看看，或者切到变化中心先找信号。</div> : null}
              {selectedEvents.map((event) => (
                <article key={event.id} className="agenda-card">
                  <div className="agenda-card-top">
                    <div>
                      <Link className="card-title" to={`/shows/${encodeURIComponent(event.show_id)}`}>
                        {event.short_title || event.title}
                      </Link>
                      <p className="subline">{event.venue || "场地待定"}</p>
                    </div>
                    <span className="agenda-time">{event.time_label || event.time || "全天"}</span>
                  </div>
                  <p className="body-copy">
                    {event.price || "票价待更新"} · {event.status || "售票状态待确认"}
                  </p>
                  <div className="actions">
                    <Link className="secondary-link emphasized" to={`/shows/${encodeURIComponent(event.show_id)}`}>
                      进入详情
                    </Link>
                    <a className="secondary-link" href={event.booking_url || event.detail_url} target="_blank" rel="noreferrer">
                      官方入口
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </section>
  );
}
