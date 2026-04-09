import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { formatSyncStatus } from "../lib/format";
import { loadShowStates, saveShowStates } from "../lib/storage";
import type { AppShellContext as AppShellContextValue, MetaResponse, UserShowStateMap, UserShowStatus } from "../types";

const navItems = [
  { to: "/calendar", label: "剧历" },
  { to: "/changes", label: "变化" },
  { to: "/me", label: "我的" },
];

export function AppShell() {
  const location = useLocation();
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState("");
  const [showStateById, setShowStateById] = useState<UserShowStateMap>(() => loadShowStates());

  useEffect(() => {
    let cancelled = false;

    api
      .getMeta()
      .then((nextMeta) => {
        if (cancelled) {
          return;
        }
        setMeta(nextMeta);
        setMetaError("");
      })
      .catch((error: Error) => {
        if (cancelled) {
          return;
        }
        setMetaError(error.message);
      })
      .finally(() => {
        if (!cancelled) {
          setMetaLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setShowStatus = (showId: string, status: UserShowStatus) => {
    setShowStateById((current) => {
      const next = {
        ...current,
        [showId]: {
          status,
          updated_at: new Date().toISOString(),
        },
      };
      saveShowStates(next);
      return next;
    });
  };

  const clearShowStatus = (showId: string) => {
    setShowStateById((current) => {
      const next = { ...current };
      delete next[showId];
      saveShowStates(next);
      return next;
    });
  };

  const getShowState = (showId: string) => showStateById[showId] ?? null;
  const getShowStatus = (showId: string) => showStateById[showId]?.status ?? null;

  const watchlistShowIds = useMemo(
    () =>
      Object.entries(showStateById)
        .filter(([, value]) => value.status === "watch")
        .map(([showId]) => showId),
    [showStateById],
  );

  const toggleWatchlist = (showId: string) => {
    if (getShowStatus(showId) === "watch") {
      clearShowStatus(showId);
      return;
    }
    setShowStatus(showId, "watch");
  };

  const contextValue = {
    meta,
    metaLoading,
    metaError,
    showStateById,
    getShowState,
    getShowStatus,
    setShowStatus,
    clearShowStatus,
    watchlistShowIds,
    toggleWatchlist,
  } satisfies AppShellContextValue;

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div>
          <p className="app-topbar-label">北京演出日历</p>
          <h1 className="app-topbar-title">先看这周该处理什么</h1>
        </div>
        <div className="app-topbar-meta">
          <span className="status-badge status-badge-neutral">{formatSyncStatus(meta?.latest_sync.status)}</span>
          <small>{meta?.generated_at_label ?? "等待同步"}</small>
        </div>
      </header>

      {metaError ? <p className="inline-error">元数据加载失败：{metaError}</p> : null}

      <main className="screen">
        <Outlet context={contextValue} />
      </main>

      <nav className="bottom-nav">
        {navItems.map((item) => {
          const active = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
          return (
            <NavLink key={item.to} to={item.to} className={`bottom-link ${active ? "is-active" : ""}`}>
              {item.label}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
