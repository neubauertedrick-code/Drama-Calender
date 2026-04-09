import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useOutletContext } from "react-router-dom";
import { api } from "../lib/api";
import { loadWatchlist, saveWatchlist } from "../lib/storage";
import type { AppShellContext as AppShellContextValue, MetaResponse } from "../types";

const navItems = [
  { to: "/calendar", label: "月历", sublabel: "发现剧目" },
  { to: "/watchlist", label: "想看", sublabel: "我的重点" },
  { to: "/changes", label: "变化", sublabel: "近期波动" },
];

export function AppShell() {
  const location = useLocation();
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState("");
  const [watchlistShowIds, setWatchlistShowIds] = useState<string[]>(() => loadWatchlist());

  useEffect(() => {
    let cancelled = false;
    setMetaLoading(true);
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
      <header className="topbar">
        <div className="hero-card">
          <p className="eyebrow">Beijing Theatre Planner</p>
          <h1>{meta?.app_title ?? "Beijing Theatre Planner"}</h1>
          <p className="hero-copy">{meta?.app_description ?? "聚合公开排期、票务状态与变化信号。"}</p>
          <div className="hero-meta">
            <span>最近同步 {meta?.generated_at_label || "尚未同步"}</span>
            <span>状态 {meta?.latest_sync.status || "idle"}</span>
          </div>
          {metaError ? <p className="inline-error">元信息加载失败：{metaError}</p> : null}
        </div>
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

export function useAppShellContext() {
  return useOutletContext<AppShellContextValue>();
}
