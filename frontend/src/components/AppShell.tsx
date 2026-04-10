import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { formatSyncStatus } from "../lib/format";
import { loadPreferences, loadShowStates, savePreferences, saveShowStates } from "../lib/storage";
import type {
  AppShellContext as AppShellContextValue,
  MetaResponse,
  UserPreferences,
  UserShowStateMap,
  UserShowStatus,
} from "../types";

const navItems = [
  { to: "/calendar", label: "剧历" },
  { to: "/search", label: "搜索" },
  { to: "/follow", label: "关注" },
];

function getTopbarCopy(pathname: string) {
  if (pathname.startsWith("/search")) {
    return {
      label: "搜索",
      subtitle: "按月份、区域和场馆浏览全量演出，用它补充你的个人剧历。",
      note: "先收缩范围，再回到首页看这一周和这一天。",
    };
  }

  if (pathname.startsWith("/follow")) {
    return {
      label: "关注",
      subtitle: "管理想看、已买、已看和你的偏好设置。",
      note: "这些状态会直接回流到首页和后续的月视图、年视图。",
    };
  }

  if (pathname.startsWith("/changes")) {
    return {
      label: "变化",
      subtitle: "集中查看最近影响判断的票务和场次变化。",
      note: "首页只保留提醒位，细看变化仍然回到这里。",
    };
  }

  if (pathname.startsWith("/shows/")) {
    return {
      label: "详情",
      subtitle: "查看单个演出的场次、变化和票务信息。",
      note: "首页票夹里的数字票入口会跳到这里。",
    };
  }

  return {
    label: "剧历",
    subtitle: "把你的已买和想看场次收进同一套个人剧历。",
    note: "首页先回答今天、本周和这一天有什么安排。",
  };
}

export function AppShell() {
  const location = useLocation();
  const isCalendarHome = location.pathname === "/calendar";
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState("");
  const [showStateById, setShowStateById] = useState<UserShowStateMap>(() => loadShowStates());
  const [preferences, setPreferencesState] = useState<UserPreferences>(() => loadPreferences());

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

  const setPreferences = (nextPreferences: UserPreferences) => {
    setPreferencesState(nextPreferences);
    savePreferences(nextPreferences);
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
    preferences,
    getShowState,
    getShowStatus,
    setShowStatus,
    clearShowStatus,
    setPreferences,
    watchlistShowIds,
    toggleWatchlist,
  } satisfies AppShellContextValue;

  const topbarCopy = getTopbarCopy(location.pathname);

  return (
    <div className={`app-shell ${isCalendarHome ? "is-calendar-home" : ""}`}>
      {!isCalendarHome ? (
        <header className="app-topbar">
          <div className="app-topbar-head">
            <div className="app-topbar-copy">
              <p className="app-topbar-label">Beijing Performance Calendar</p>
              <div className="app-topbar-heading">
                <h1 className="app-topbar-title">北京观演日历</h1>
                <span className="status-badge status-badge-neutral">{topbarCopy.label}</span>
              </div>
              <p className="app-topbar-subtitle">{topbarCopy.subtitle}</p>
            </div>

            <div className="app-topbar-meta">
              <span className="status-badge status-badge-neutral">{formatSyncStatus(meta?.latest_sync.status)}</span>
              <small>{metaLoading ? "同步信息加载中" : meta?.generated_at_label ?? "等待同步"}</small>
            </div>
          </div>

          <div className="app-topbar-foot">
            <div className="app-topbar-stats">
              <span className="meta-pill">{meta?.stats.show_count ?? "--"} 部剧目</span>
              <span className="meta-pill meta-pill-muted">{meta?.stats.event_count ?? "--"} 场排期</span>
              <span className="meta-pill meta-pill-muted">{meta?.stats.recent_change_count ?? "--"} 条变化</span>
            </div>
            <p className="app-topbar-note">{topbarCopy.note}</p>
          </div>
        </header>
      ) : null}

      {metaError ? <p className="inline-error">元数据加载失败：{metaError}</p> : null}

      <main className={`screen ${isCalendarHome ? "is-calendar-home-screen" : ""}`}>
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
