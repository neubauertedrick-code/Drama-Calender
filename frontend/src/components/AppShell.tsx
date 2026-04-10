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
      subtitle: "全量浏览北京未来演出，按月份、区域、场馆和类型筛选。",
      note: "先收束月份和区域，再回到当天场次做判断。",
    };
  }

  if (pathname.startsWith("/follow")) {
    return {
      label: "关注",
      subtitle: "管理想看、已买、已看，以及你正在关注的演员卡司。",
      note: "状态、偏好和关注的人只保留最少必要设置。",
    };
  }

  if (pathname.startsWith("/changes")) {
    return {
      label: "变化",
      subtitle: "只看最近会影响决策的开票、补票、调档和价格波动。",
      note: "变化是判断背景，不是催促你立刻下单的警报。",
    };
  }

  if (pathname.startsWith("/shows/")) {
    return {
      label: "详情",
      subtitle: "先看场次和平台票务，再决定要不要继续盯票。",
      note: "把单演出的时间、票务、变化和来源动态收在同一页。",
    };
  }

  return {
    label: "剧历",
    subtitle: "把已买和想看未买的场次收进同一套个人剧历里。",
    note: "先回答这个月怎么安排，再决定要不要继续扩大浏览范围。",
  };
}

export function AppShell() {
  const location = useLocation();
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
    <div className="app-shell">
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
