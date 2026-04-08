import { Link } from "react-router-dom";
import type { ChangeItem } from "../types";

type Props = {
  change: ChangeItem;
};

export function ChangeCard({ change }: Props) {
  return (
    <article className="card change-card">
      <div className="pill-row">
        <span className="pill">{change.show_source}</span>
        <span className="pill muted">{change.label}</span>
      </div>
      <Link to={`/shows/${encodeURIComponent(change.show_id)}`} className="card-title">
        {change.show_short_title || change.show_title}
      </Link>
      <p className="subline">{change.detected_at_label}</p>
      <p className="body-copy">{change.summary}</p>
    </article>
  );
}
