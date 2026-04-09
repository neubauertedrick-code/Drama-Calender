import { Link } from "react-router-dom";
import { formatCastSummary, formatPriceSummary, formatStatusSummary } from "../lib/format";
import type { ShowSummary } from "../types";

type Props = {
  show: ShowSummary;
  watched: boolean;
  onToggleWatchlist: (showId: string) => void;
};

export function ShowCard({ show, watched, onToggleWatchlist }: Props) {
  return (
    <article className="card show-card">
      <div className="poster-wrap">
        {show.poster_url ? <img className="poster" src={show.poster_url} alt={show.short_title || show.title} /> : <div className="poster placeholder" />}
      </div>
      <div className="card-body">
        <div className="pill-row">
          <span className="pill">{show.source}</span>
          <span className="pill muted">{show.genre || "剧目"}</span>
          {show.change_count ? <span className="pill subtle">{show.change_count} 条变化</span> : null}
        </div>
        <Link to={`/shows/${encodeURIComponent(show.id)}`} className="card-title">
          {show.short_title || show.title}
        </Link>
        <p className="subline">{show.next_event_label || "场次待定"}</p>
        <p className="body-copy">
          {formatPriceSummary(show.price_summary)} · {formatStatusSummary(show.status_summary)}
        </p>
        <p className="subline">{formatCastSummary(show.cast_text)}</p>
        {show.latest_change_summary ? <p className="highlight-line">最近变化：{show.latest_change_summary}</p> : null}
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
      </div>
    </article>
  );
}
