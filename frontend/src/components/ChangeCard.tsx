import { Link } from "react-router-dom";
import type { ChangeItem } from "../types";

type Props = {
  change: ChangeItem;
};

function resolveTone(change: ChangeItem) {
  const probe = [change.type, change.label, change.summary].join(" ");
  if (["开售", "补票", "降价", "加场", "售票", "新增"].some((keyword) => probe.includes(keyword))) {
    return "alert";
  }
  if (["卡司", "换卡", "时间", "场次"].some((keyword) => probe.includes(keyword))) {
    return "watch";
  }
  return "calm";
}

export function ChangeCard({ change }: Props) {
  const tone = resolveTone(change);

  return (
    <article className={`change-card tone-${tone}`}>
      <div className="change-rail" aria-hidden="true" />
      <div className="change-card-body">
        <div className="pill-row">
          <span className={`urgency-pill tone-${tone}`}>{change.label}</span>
          <span className="pill muted">{change.show_source}</span>
        </div>
        <Link to={`/shows/${encodeURIComponent(change.show_id)}`} className="card-title">
          {change.show_short_title || change.show_title}
        </Link>
        <p className="subline">{change.detected_at_label}</p>
        <p className="body-copy">{change.summary}</p>
      </div>
    </article>
  );
}
