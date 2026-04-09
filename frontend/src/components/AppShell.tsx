import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { formatSyncStatus } from "../lib/format";
import { loadWatchlist, saveWatchlist } from "../lib/storage";
import type { AppShellContext as AppShellContextValue, MetaResponse } from "../types";
import { ThemePicker } from "./ThemePicker";

const navItems = [
  { to: "/calendar", label: "总览", sublabel: "决策驾驶舱" },
  { to: "/watchlist", label: "想看", sublabel: "我的优先级" },
  { to: "/changes", label: "变化", sublabel: "最近信号" },
];

export function AppShell() {
  const location = useLocation();
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState("");
  const [watchlistShowIds, setWatchlistShowIds] = useState<string[]>(() => loadWatchlist());

  useEffect(() => {
    let cancelled = false;
    api
      .getMeta()
      .then((nextMeta) => {
        if (!cancelled) {
          setMeta(nextMeta);
          setMetaError("");
        }
      })
      .catch((error: Error) => {
        if (!cancelled) {
          setMetaError(error.message);
        }
      })
      .finally(() => {
        if (!cancelled) setMetaLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const toggleWatchlist = (showId: string) => {
    setWatchlistShowIds((current) => {
      const next = current.includes(showId) ? current.filter((item) => item !== showId) : [...current, showId];
      saveWatchlist(next);
      return next;
    });
  };

  return (
    <div className="app-shell">
      <header className="shell-header">
        <div className="brand-lockup">
          <div>
            <p className="eyebrow">Beijing Theatre Planner</p>
            <h1>{meta?.app_title ?? "Beijing Theatre Planner"}</h1>
            <p className="hero-copy">
              {meta?.app_description ?? "把分散的演出排期、票务状态和变化信号收拢成一个更轻松的观演决策台。"}
            </p>
          </div>
          <div className="status-chip-row">
            <span className="status-pill">{formatSyncStatus(meta?.latest_sync.status)}</span>
            <span className="status-pill subtle">{meta?.generated_at_label ?? "等待同步"}</span>
          </div>
        </div>
        {metaError ? <p className="inline-error">元信息加载失败：{metaError}</p> : null}
        <ThemePicker />
      </header>

      <main className="screen">
        <Outlet context={{ meta, metaLoading, metaError, watchlistShowIds, toggleWatchlist } satisfies AppShellContextValue} />
      </main>

      <nav className="bottom-nav">
        {navItems.map((item) => {
          const active = location.pathname.startsWith(item.to);
          return (
            <NavLink key={item.to} to={item.to} className={`bottom-link ${active ? "is-active" : ""}`}>
              <strong>{item.label}</strong>
              <span>{item.sublabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
