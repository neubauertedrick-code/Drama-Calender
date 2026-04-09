import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChangeCard } from "../components/ChangeCard";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { formatCastSummary, formatDateTimeLabel, formatPriceSummary, formatStatusSummary } from "../lib/format";
import { getRecommendedThemeIdForGenre, getThemeDefinition } from "../theme/themes";
import { useTheme } from "../theme/useTheme";
import type { ShowDetailResponse } from "../types";

export function ShowDetailPage() {
  const { showId = "" } = useParams();
  const { watchlistShowIds, toggleWatchlist } = useAppShellContext();
  const { currentThemeId, setTheme } = useTheme();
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

  const recommendedTheme = useMemo(() => {
    const themeId = getRecommendedThemeIdForGenre(response?.show.genre);
    return getThemeDefinition(themeId);
  }, [response?.show.genre]);

  if (error) {
    return (
      <section className="page">
        <section className="panel">
          <p className="inline-error">加载剧目详情失败：{error}</p>
        </section>
      </section>
    );
  }

  if (!response) {
    return (
      <section className="page">
        <section className="panel">
          <p className="loading-copy">正在整理这个剧目的决策信息...</p>
        </section>
      </section>
    );
  }

  const { show, events, changes, price_snapshots } = response;
  const watched = watchlistShowIds.includes(show.id);
  const isRecommendedThemeActive = currentThemeId === recommendedTheme.id;

  return (
    <section className="page">
      <section className="hero-panel detail-hero-panel">
        <Link className="back-link" to="/calendar">
          返回总览
        </Link>
        <div className="detail-hero-grid">
          <div className="detail-poster-wrap">
            {show.poster_url ? <img className="detail-poster" src={show.poster_url} alt={show.short_title || show.title} /> : <div className="detail-poster placeholder" />}
          </div>
          <div className="detail-copy">
            <div className="pill-row">
              <span className="pill">{show.source}</span>
              <span className="pill muted">{show.genre || "剧目"}</span>
              {show.change_count ? <span className="pill subtle">{show.change_count} 条变化</span> : null}
            </div>
            <h2>{show.short_title || show.title}</h2>
            <p className="hero-copy">{show.title}</p>
            <p className="body-copy">
              {formatPriceSummary(show.price_summary)} · {formatStatusSummary(show.status_summary)}
            </p>
            <p className="subline">{formatCastSummary(show.cast_text)}</p>

            <div className="detail-summary-grid">
              <div className="metric-chip">
                <span>最近场次</span>
                <strong>{show.next_event_label || "场次待定"}</strong>
              </div>
              <div className="metric-chip">
                <span>场次数量</span>
                <strong>{show.event_count} 场</strong>
              </div>
              <div className="metric-chip">
                <span>变化摘要</span>
                <strong>{show.latest_change_summary || "暂时没有新变化"}</strong>
              </div>
            </div>

            <div className="actions">
              <button className={`secondary-button ${watched ? "is-watched" : ""}`} type="button" onClick={() => toggleWatchlist(show.id)}>
                {watched ? "移出想看" : "加入想看"}
              </button>
              <a className="primary-link" href={show.booking_url || show.detail_url} target="_blank" rel="noreferrer">
                官方入口
              </a>
            </div>
          </div>
        </div>

        <div className="theme-recommendation">
          <div>
            <p className="section-kicker">主题推荐</p>
            <h3>{recommendedTheme.shortName}</h3>
            <p>基于剧目气质，这个页面更适合用这套皮肤来阅读。默认不自动切换，仍然由你手动决定。</p>
          </div>
          <div className="actions">
            {isRecommendedThemeActive ? (
              <span className="status-pill">当前使用中</span>
            ) : (
              <button className="secondary-button" type="button" onClick={() => setTheme(recommendedTheme.id)}>
                切到这套皮肤
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="section-kicker">最近变化</p>
            <h2>先看这里，再决定要不要出手</h2>
            <p>变化比静态信息更能说明你今天是否需要采取行动。</p>
          </div>
        </div>
        {!changes.length ? <div className="empty-state">这个剧目最近还没有新的变化记录。</div> : null}
        <div className="stack">
          {changes.map((change) => (
            <ChangeCard key={change.id} change={change} />
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="section-kicker">票务快照</p>
            <h2>官方票价参考</h2>
            <p>把近期官方票价放在一起，帮你快速感知这个剧的售票温度。</p>
          </div>
        </div>
        {!price_snapshots.length ? (
          <div className="empty-state">当前还没有官方票价快照，等后续同步后这里会补上。</div>
        ) : (
          <div className="snapshot-grid">
            {price_snapshots.slice(0, 6).map((snapshot) => (
              <article key={snapshot.id} className="snapshot-card">
                <strong>{snapshot.time_label ? `${snapshot.date} ${snapshot.time_label}` : snapshot.date}</strong>
                <span>{snapshot.venue || "场地待定"}</span>
                <p>{snapshot.price_summary || "票价待更新"}</p>
                <small>{snapshot.captured_at}</small>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <p className="section-kicker">全部场次</p>
            <h2>完整排期</h2>
            <p>决定要不要现在出手之前，把这部戏的完整窗口看一遍。</p>
          </div>
        </div>
        <div className="stack">
          {events.map((event) => (
            <article key={event.id} className="agenda-card">
              <div className="agenda-card-top">
                <div>
                  <h3 className="card-title">{formatDateTimeLabel(event.date, event.time)}</h3>
                  <p className="subline">{event.venue || "场地待定"}</p>
                </div>
                <span className="agenda-time">{event.status || "待确认"}</span>
              </div>
              <p className="body-copy">
                {event.price || "票价待更新"} · {formatCastSummary(event.cast_text)}
              </p>
              <div className="actions">
                <a className="primary-link" href={event.booking_url || event.detail_url} target="_blank" rel="noreferrer">
                  去官方
                </a>
                <a className="secondary-link" href={event.detail_url} target="_blank" rel="noreferrer">
                  查看详情
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
