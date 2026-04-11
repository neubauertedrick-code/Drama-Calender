import { Link } from "react-router-dom";

type AvatarEntryProps = {
  to: string;
  ariaLabel: string;
  hasUnread?: boolean;
  className?: string;
};

function AvatarIcon() {
  return (
    <svg className="app-avatar-entry-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 12a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm0 2c-3.3 0-6 2.1-6 4.7V20h12v-1.3c0-2.6-2.7-4.7-6-4.7Z"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

export function AvatarEntry({ to, ariaLabel, hasUnread = false, className = "" }: AvatarEntryProps) {
  const classes = ["app-avatar-entry", className].filter(Boolean).join(" ");

  return (
    <Link className={classes} to={to} aria-label={ariaLabel}>
      <AvatarIcon />
      {hasUnread ? <span className="app-avatar-entry-badge" aria-hidden="true" /> : null}
    </Link>
  );
}
