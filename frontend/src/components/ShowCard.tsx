import { Link } from "react-router-dom";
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
        {show.poster_url ? <img className="poster" src={show.poster_url} alt={show.short_title} /> : <div className="poster placeholder" />}
      </div>
      <div className="card-body">
        <div className="pill-row">
          <span className="pill">{show.source}</span>
          <span className="pill muted">{show.genre}</span>
        </div>
        <Link to={`/shows/${encodeURIComponent(show.id)}`} className="card-title">
          {show.short_title || show.title}
        </Link>
        <p className="subline">{show.next_event_label || "场次待定"}</p>
        <p className="subline">票务：{show.price_summary || "以官方为准"} / {show.status_summary || "状态待定"}</p>
        {show.latest_change_summary ? <p className="highlight-line">最近变化：{show.latest_change_summary}</p> : null}
        <div className="actions">
          <button className={`secondary-button ${watched ? "is-watched" : ""}`} onClick={() => onToggleWatchlist(show.id)}>
            {watched ? "移出想看" : "加入想看"}
          </button>
          <a className="primary-link" href={show.booking_url || show.detail_url} target="_blank" rel="noreferrer">
            去官方
          </a>
        </div>
      </div>
    </article>
  );
}
