import { Link } from "react-router-dom";
import { formatPriceSummary, formatStatusSummary } from "../lib/format";
import type { FocusShowModel } from "../types";

type Props = {
  item: FocusShowModel;
  watched: boolean;
  onToggleWatchlist: (showId: string) => void;
};

export function FocusShowCard({ item, watched, onToggleWatchlist }: Props) {
  const { show, urgency } = item;

  return (
    <article className="focus-card">
      <div className="focus-card-header">
        <div className="poster-wrap spotlight-poster">
          {show.poster_url ? <img className="poster" src={show.poster_url} alt={show.short_title || show.title} /> : <div className="poster placeholder" />}
        </div>
        <div className="focus-card-copy">
          <div className="pill-row">
            <span className={`urgency-pill tone-${urgency.tone}`}>{urgency.label}</span>
            <span className="pill muted">{show.genre || "剧目"}</span>
            <span className="pill">{show.source}</span>
          </div>
          <Link to={`/shows/${encodeURIComponent(show.id)}`} className="card-title">
            {show.short_title || show.title}
          </Link>
          <p className="body-copy">{item.primaryReason}</p>
          <p className="subline">{urgency.detail}</p>
        </div>
      </div>

      <div className="focus-card-grid">
        <div className="metric-chip">
          <span>最近场次</span>
          <strong>{show.next_event_label || "场次待定"}</strong>
        </div>
        <div className="metric-chip">
          <span>票务状态</span>
          <strong>{formatStatusSummary(show.status_summary)}</strong>
        </div>
        <div className="metric-chip">
          <span>票价摘要</span>
          <strong>{formatPriceSummary(show.price_summary)}</strong>
        </div>
      </div>

      <p className="highlight-line">{item.secondarySummary}</p>

      <div className="actions">
        <button className={`secondary-button ${watched ? "is-watched" : ""}`} type="button" onClick={() => onToggleWatchlist(show.id)}>
          {watched ? "移出想看" : "加入想看"}
        </button>
        <Link className="primary-link" to={`/shows/${encodeURIComponent(show.id)}`}>
          进入决策页
        </Link>
        <a className="secondary-link" href={show.booking_url || show.detail_url} target="_blank" rel="noreferrer">
          官方入口
        </a>
      </div>
    </article>
  );
}
