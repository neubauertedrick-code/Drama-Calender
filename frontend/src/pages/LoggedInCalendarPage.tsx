import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ShowStateActions } from "../components/ShowStateActions";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { getMonthKeyFromDate, sortPersonalEventViews, toPersonalEventView } from "../lib/personalEvents";

function formatDateHeading(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

export function LoggedInCalendarPage() {
  const { userEventSelections, eventSelectionsLoading, updateEventSelectionStatus } = useAppShellContext();
  const personalEvents = useMemo(
    () => sortPersonalEventViews(userEventSelections.map(toPersonalEventView)),
    [userEventSelections],
  );
  const months = useMemo(
    () => [...new Set(personalEvents.map((item) => getMonthKeyFromDate(item.date)))],
    [personalEvents],
  );
  const [selectedMonth, setSelectedMonth] = useState(months[0] ?? "");
  const effectiveSelectedMonth = months.includes(selectedMonth) ? selectedMonth : months[0] ?? "";
  const monthEvents = useMemo(
    () => personalEvents.filter((item) => !effectiveSelectedMonth || getMonthKeyFromDate(item.date) === effectiveSelectedMonth),
    [effectiveSelectedMonth, personalEvents],
  );
  const dates = useMemo(() => [...new Set(monthEvents.map((item) => item.date))], [monthEvents]);
  const [selectedDate, setSelectedDate] = useState(dates[0] ?? "");
  const effectiveSelectedDate = dates.includes(selectedDate) ? selectedDate : dates[0] ?? "";

  const selectedDateEvents = useMemo(
    () => monthEvents.filter((item) => item.date === effectiveSelectedDate),
    [effectiveSelectedDate, monthEvents],
  );
  const summary = useMemo(
    () => ({
      watch: monthEvents.filter((item) => item.status === "watch").length,
      bought: monthEvents.filter((item) => item.status === "bought").length,
      seen: monthEvents.filter((item) => item.status === "seen").length,
      personalOnly: monthEvents.filter((item) => !item.canonicalEventId).length,
    }),
    [monthEvents],
  );

  if (eventSelectionsLoading) {
    return (
      <section className="page">
        <section className="card section-card">
          <p className="loading-copy">正在加载你的个人场次...</p>
        </section>
      </section>
    );
  }

  if (!personalEvents.length) {
    return (
      <section className="page">
        <section className="card section-card">
          <div className="page-heading">
            <div>
              <p className="page-kicker">Calendar</p>
              <h2 className="page-title">你的个人日历还没有 event</h2>
              <p className="page-subtitle">先去 Buffer 粘贴排期文案，导入为想看后，这里就会开始承接 matched 和 unmatched 的个人场次。</p>
            </div>
          </div>

          <div className="card-actions">
            <Link className="primary-action-button" to="/search">
              去 Buffer 导入
            </Link>
          </div>
        </section>
      </section>
    );
  }

  return (
    <section className="page">
      <section className="card section-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">Calendar</p>
            <h2 className="page-title">个人 event 月历承接区</h2>
            <p className="page-subtitle">这里优先显示你已确认的个人场次。未匹配主库的个人 event 也会正常留在这层。</p>
          </div>
        </div>

        <div className="summary-strip">
          <article className="summary-mini-card">
            <span>想看</span>
            <strong>{summary.watch}</strong>
            <small>默认从 Buffer 导入</small>
          </article>
          <article className="summary-mini-card">
            <span>已买</span>
            <strong>{summary.bought}</strong>
            <small>可在详情里升级</small>
          </article>
          <article className="summary-mini-card">
            <span>个人场次</span>
            <strong>{summary.personalOnly}</strong>
            <small>未匹配主库也保留</small>
          </article>
        </div>
      </section>

      <section className="card section-card">
        <div className="buffer-database-filters">
          <label className="field-block">
            <span className="field-label">月份</span>
            <select className="app-select" value={effectiveSelectedMonth} onChange={(event) => setSelectedMonth(event.target.value)}>
              {months.map((month) => (
                <option key={month} value={month}>
                  {month}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="scroll-row">
          {dates.map((date) => (
            <button
              key={date}
              type="button"
              className={`choice-pill ${effectiveSelectedDate === date ? "is-active" : ""}`}
              onClick={() => setSelectedDate(date)}
            >
              {formatDateHeading(date)}
            </button>
          ))}
        </div>
      </section>

      <section className="stack-list">
        {selectedDateEvents.map((item) => (
          <article key={item.id} className="card personal-card">
            <div className="event-card-top">
              <div>
                <p className="event-title">{item.title}</p>
                <p className="event-meta">
                  {item.date} {item.time || "时间待定"} / {item.venue || "场馆待定"}
                </p>
              </div>
              <ShowStateBadge status={item.status} />
            </div>

            <p className="event-meta">
              {[item.city, item.district].filter(Boolean).join(" / ") || "城市待补充"} / {item.sourceLabel}
            </p>
            <p className="event-meta">{item.cast || "卡司待补充"}</p>

            <div className="card-actions card-actions-split">
              <ShowStateActions
                activeStatus={item.status}
                onSelect={(status) => {
                  void updateEventSelectionStatus(item.id, status);
                }}
              />
              <div className="link-row">
                {item.showId ? (
                  <Link className="ghost-link" to={`/shows/${encodeURIComponent(item.showId)}`}>
                    查看详情
                  </Link>
                ) : null}
                {item.bookingUrl ? (
                  <a className="ghost-link" href={item.bookingUrl} target="_blank" rel="noreferrer">
                    官方购票
                  </a>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </section>
    </section>
  );
}
