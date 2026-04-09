import { formatShowStatusLabel } from "../lib/format";
import type { UserShowStatus } from "../types";

type Props = {
  status: UserShowStatus | null;
};

export function ShowStateBadge({ status }: Props) {
  if (!status) {
    return <span className="status-badge status-badge-neutral">未标记</span>;
  }

  return <span className={`status-badge status-badge-${status}`}>{formatShowStatusLabel(status)}</span>;
}
