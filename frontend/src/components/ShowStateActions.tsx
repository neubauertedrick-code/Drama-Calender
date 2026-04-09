import type { UserShowStatus } from "../types";

type Props = {
  activeStatus: UserShowStatus | null;
  onSelect: (status: UserShowStatus) => void;
  onClear?: () => void;
  compact?: boolean;
};

const options: Array<{ value: UserShowStatus; label: string }> = [
  { value: "watch", label: "想看" },
  { value: "bought", label: "已买" },
  { value: "seen", label: "已看" },
];

export function ShowStateActions({ activeStatus, onSelect, onClear, compact = false }: Props) {
  return (
    <div className={`state-actions ${compact ? "state-actions-compact" : ""}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`state-action ${activeStatus === option.value ? "is-active" : ""}`}
          onClick={() => onSelect(option.value)}
        >
          {option.label}
        </button>
      ))}
      {onClear ? (
        <button type="button" className="state-clear" onClick={onClear}>
          清除
        </button>
      ) : null}
    </div>
  );
}
