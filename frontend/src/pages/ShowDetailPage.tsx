import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChangeCard } from "../components/ChangeCard";
import { useAppShellContext } from "../components/AppShell";
import { api } from "../lib/api";
import { formatDateTimeLabel } from "../lib/format";
import type { ShowDetailResponse } from "../types";

export function ShowDetailPage() {
  const { showId = "" } = useParams();
  const { watchlistShowIds, toggleWatchlist } = useAppShellContext();
  const [response, setResponse] = useState<ShowDetailResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!showId) return;
    let cancelled = false;
    api
      .getShowDetail(showId)
      .then((data) => {
        if (!cancelled) {
          setResponse(data);
          setError("");
        }
      })
      .catch((nextError: Error) => {
        if (!cancelled) setError(nextError.message);
      });
    return () => {
      cancelled = true;
    };
  }, [showId]);

  if (error) {
    return <section className="panel"><p className="inline-error">加载剧目详情失败：{error}</p></section>;
  }

  if (!response) {
    return <section className="panel"><p className="loading-copy">剧目详情加载中…</p></section>;
  }

  const { show, events, changes } = response;
  const watched = watchlistShowIds.includes(show.id);

  return (
    <section className="panel detail-panel">
      <Link className="back-link" to="/calendar">返回月历</Link>
      <div className="detail-hero">
        {show.poster_url ? <img className="detail-poster" src={show.poster_url} alt={show.short_title} /> : <div className="detail-poster placeholder" />}
        <div>
          <div className="pill-row">
            <span className="pill">{show.source}</span>
            <span className="pill muted">{show.genre}</span>
          </div>
          <h2>{show.short_title || show.title}</h2>
          <p className="subline">{show.title}</p>
          <p className="subline">票务：{show.price_summary || "以官方为准"} / {show.status_summary || "状态待定"}</p>
          <p className="subline">卡司：{show.cast_text || "当前未自动提取到，可后续补充。"}</p>
          <div className="actions">
            <button className={`secondary-button ${watched ? "is-watched" : ""}`} onClick={() => toggleWatchlist(show.id)}>
              {watched ? "移出想看" : "加入想看"}
            </button>
            <a className="primary-link" href={show.booking_url || show.detail_url} target="_blank" rel="noreferrer">
              官方入口
            </a>
          </div>
        </div>
      </div>

      <div className="section-head">
        <div>
          <h2>最近变化</h2>
          <p>优先关注排期和票务波动。</p>
        </div>
      </div>
      {!changes.length ? <div className="empty-state">这个剧目最近还没有新的变化记录。</div> : null}
      <div className="stack">
        {changes.map((change) => (
          <ChangeCard key={change.id} change={change} />
        ))}
      </div>

      <div className="section-head">
        <div>
          <h2>全部场次</h2>
          <p>看完整排期，再决定是否现在出手。</p>
        </div>
      </div>
      <div className="stack">
        {events.map((event) => (
          <article key={event.id} className="card">
            <h3 className="card-title">{formatDateTimeLabel(event.date, event.time)}</h3>
            <p className="subline">{event.venue || "场地待定"}</p>
            <p className="subline">票价：{event.price || "以官方为准"} / 状态：{event.status || "状态待定"}</p>
            <div className="actions">
              <a className="primary-link" href={event.booking_url || event.detail_url} target="_blank" rel="noreferrer">
                去官方
              </a>
              <a className="secondary-link" href={event.detail_url} target="_blank" rel="noreferrer">
                详情页
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
