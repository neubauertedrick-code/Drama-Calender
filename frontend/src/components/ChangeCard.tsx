import { Link } from "react-router-dom";
import type { ChangeItem } from "../types";

type Props = {
  change: ChangeItem;
};

function resolveTone(change: ChangeItem) {
  const probe = [change.type, change.label, change.summary].join(" ");

  if (["开票", "开售", "补票", "降价", "加场", "售罄", "新增"].some((keyword) => probe.includes(keyword))) {
    return "alert";
  }
  if (["换卡", "时间", "场次", "调整", "变更", "延期", "取消"].some((keyword) => probe.includes(keyword))) {
    return "watch";
  }
  return "calm";
}

export function ChangeCard({ change }: Props) {
  const tone = resolveTone(change);

  return (
    <Link to={`/shows/${encodeURIComponent(change.show_id)}`} className={`change-card change-card-${tone}`}>
      <div className="change-card-head">
        <span className={`change-badge change-badge-${tone}`}>{change.label}</span>
        <small>{change.detected_at_label}</small>
      </div>
      <p className="event-title">{change.show_short_title || change.show_title}</p>
      <p className="event-meta">{change.show_source}</p>
      <p className="change-summary">{change.summary}</p>
    </Link>
  );
}
