import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { formatSyncStatus } from "../lib/format";
import {
  clearAuthSession,
  loadAuthSession,
  loadPreferences,
  loadShowStates,
  saveAuthSession,
  savePreferences,
  saveShowStates,
} from "../lib/storage";
import type {
  AppShellContext as AppShellContextValue,
  AuthSession,
  AuthUser,
  EventSelectionStatus,
  MetaResponse,
  UserEventSelection,
  UserPreferences,
  UserShowStateMap,
  UserShowStatus,
} from "../types";
import { useTheme } from "../theme/useTheme";
import { themeRegistry } from "../theme/themes";
import { AvatarEntry } from "./AvatarEntry";

const navItems = [
  { to: "/calendar", label: "月历" },
  { to: "/search", label: "Buffer" },
  { to: "/tickets", label: "票夹" },
];

function getTopbarCopy(pathname: string) {
  if (pathname.startsWith("/follow")) {
    return {
      label: "账户设置",
      subtitle: "登录、主题和个人偏好都先收在这里，后面的 Metadata 会建立在这层账户基础上。",
      note: "这一页现在只做轻量账户中心，不再承接旧工作台叙事。",
    };
  }

  if (pathname.startsWith("/changes")) {
    return {
      label: "变化",
      subtitle: "这里继续承接近期变动，作为 Calendar 判断的一层辅助视图。",
      note: "变化页保留，但它服务的是决策，不再承担产品主入口叙事。",
    };
  }

  if (pathname.startsWith("/shows/")) {
    return {
      label: "详情",
      subtitle: "单剧目详情继续承接公开信息、票务与个人状态升级。",
      note: "Buffer 导入后的 event 级状态会优先在这里落成和升级。",
    };
  }

  return {
    label: "Drama-Calender",
    subtitle: "把半结构化排期先收进 Buffer，再落到安静 Calendar，后续继续沉淀到 Metadata。",
    note: "Search 现在是 Buffer 的过渡壳，票夹承接 event 级个人场次，/follow 变成账户页。",
  };
}

function getStatusPriority(status: EventSelectionStatus) {
  switch (status) {
    case "bought":
      return 0;
    case "watch":
      return 1;
    case "seen":
      return 2;
    default:
      return 3;
  }
}

function buildShowStateMapFromSelections(selections: UserEventSelection[]): UserShowStateMap {
  const next: UserShowStateMap = {};

  for (const selection of selections) {
    const showId = selection.canonical_event?.show_id;
    if (!showId) {
      continue;
    }

    const current = next[showId];
    const candidate = {
      status: selection.status,
      updated_at: selection.updated_at,
    };

    if (!current || getStatusPriority(candidate.status) < getStatusPriority(current.status)) {
      next[showId] = candidate;
      continue;
    }

    if (getStatusPriority(candidate.status) === getStatusPriority(current.status) && candidate.updated_at > current.updated_at) {
      next[showId] = candidate;
    }
  }

  return next;
}

function updateStoredSession(user: AuthUser, accessToken: string, tokenType: string) {
  const nextSession: AuthSession = {
    access_token: accessToken,
    token_type: tokenType,
    user,
  };
  saveAuthSession(nextSession);
}

export function AppShell() {
  const location = useLocation();
  const { setTheme } = useTheme();
  const storedSession = useMemo(() => loadAuthSession(), []);
  const isPrimaryTabRoute = ["/calendar", "/search", "/tickets"].some(
    (route) => location.pathname === route || location.pathname.startsWith(`${route}/`),
  );
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState("");
  const [guestShowStateById, setGuestShowStateById] = useState<UserShowStateMap>(() => loadShowStates());
  const [guestPreferences, setGuestPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [authUser, setAuthUser] = useState<AuthUser | null>(storedSession?.user ?? null);
  const [authLoading, setAuthLoading] = useState(Boolean(storedSession?.access_token));
  const [userEventSelections, setUserEventSelections] = useState<UserEventSelection[]>([]);
  const [eventSelectionsLoading, setEventSelectionsLoading] = useState(Boolean(storedSession?.access_token));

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

  useEffect(() => {
    if (!storedSession?.access_token) {
      return;
    }

    let cancelled = false;

    api
      .getAuthMe()
      .then((user) => {
        if (cancelled) {
          return;
        }
        setAuthUser(user);
        updateStoredSession(user, storedSession.access_token, storedSession.token_type);
        if (user.theme_id && user.theme_id in themeRegistry) {
          setTheme(user.theme_id as keyof typeof themeRegistry);
        }
        return api.getEventSelections();
      })
      .then((response) => {
        if (cancelled || !response) {
          return;
        }
        setUserEventSelections(response.selections);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        clearAuthSession();
        setAuthUser(null);
        setUserEventSelections([]);
      })
      .finally(() => {
        if (!cancelled) {
          setAuthLoading(false);
          setEventSelectionsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [setTheme, storedSession]);

  const isAuthenticated = Boolean(authUser);
  const showStateById = useMemo(
    () => (isAuthenticated ? buildShowStateMapFromSelections(userEventSelections) : guestShowStateById),
    [guestShowStateById, isAuthenticated, userEventSelections],
  );
  const preferences = isAuthenticated ? authUser?.preferences ?? guestPreferences : guestPreferences;

  const refreshEventSelections = async (filters: { month?: string; status?: EventSelectionStatus } = {}) => {
    const response = await api.getEventSelections(filters);
    if (!filters.month && !filters.status) {
      setUserEventSelections(response.selections);
    }
    return response.selections;
  };

  const register = async (email: string, password: string) => {
    const session = await api.register(email, password);
    saveAuthSession(session);
    setAuthUser(session.user);
    if (session.user.theme_id && session.user.theme_id in themeRegistry) {
      setTheme(session.user.theme_id as keyof typeof themeRegistry);
    }
    setEventSelectionsLoading(true);
    const selections = await refreshEventSelections();
    setUserEventSelections(selections);
    setEventSelectionsLoading(false);
    return session;
  };

  const login = async (email: string, password: string) => {
    const session = await api.login(email, password);
    saveAuthSession(session);
    setAuthUser(session.user);
    if (session.user.theme_id && session.user.theme_id in themeRegistry) {
      setTheme(session.user.theme_id as keyof typeof themeRegistry);
    }
    setEventSelectionsLoading(true);
    const selections = await refreshEventSelections();
    setUserEventSelections(selections);
    setEventSelectionsLoading(false);
    return session;
  };

  const logout = () => {
    clearAuthSession();
    setAuthUser(null);
    setUserEventSelections([]);
  };

  const saveSettings = async (payload: { preferences?: UserPreferences; theme_id?: string }) => {
    const response = await api.updateMeSettings(payload);
    const nextUser = response.user;
    setAuthUser(nextUser);
    const currentSession = loadAuthSession();
    if (currentSession) {
      updateStoredSession(nextUser, currentSession.access_token, currentSession.token_type);
    }
    return nextUser;
  };

  const updateEventSelectionStatus = async (selectionId: number, status: EventSelectionStatus) => {
    const selection = await api.updateEventSelectionStatus(selectionId, status);
    setUserEventSelections((current) =>
      current.map((item) => (item.id === selection.id ? selection : item)),
    );
    return selection;
  };

  const setShowStatus = (showId: string, status: UserShowStatus) => {
    if (isAuthenticated) {
      return;
    }

    setGuestShowStateById((current) => {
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
    if (isAuthenticated) {
      return;
    }

    setGuestShowStateById((current) => {
      const next = { ...current };
      delete next[showId];
      saveShowStates(next);
      return next;
    });
  };

  const setPreferences = (nextPreferences: UserPreferences) => {
    if (isAuthenticated) {
      return;
    }
    setGuestPreferences(nextPreferences);
    savePreferences(nextPreferences);
  };

  const getShowState = (showId: string) => showStateById[showId] ?? null;
  const getShowStatus = (showId: string) => showStateById[showId]?.status ?? null;
  const getEventSelectionByEventId = (eventId: string) =>
    userEventSelections.find((selection) => selection.canonical_event?.id === eventId) ?? null;

  const watchlistShowIds = useMemo(
    () =>
      Object.entries(showStateById)
        .filter(([, value]) => value.status === "watch")
        .map(([showId]) => showId),
    [showStateById],
  );

  const toggleWatchlist = (showId: string) => {
    if (isAuthenticated) {
      return;
    }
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
    authLoading,
    isAuthenticated,
    authUser,
    eventSelectionsLoading,
    userEventSelections,
    showStateById,
    preferences,
    getShowState,
    getShowStatus,
    getEventSelectionByEventId,
    setShowStatus,
    clearShowStatus,
    setPreferences,
    register,
    login,
    logout,
    saveSettings,
    refreshEventSelections,
    updateEventSelectionStatus,
    watchlistShowIds,
    toggleWatchlist,
  } satisfies AppShellContextValue;

  const topbarCopy = getTopbarCopy(location.pathname);
  const hasUnreadChanges = (meta?.stats.recent_change_count ?? 0) > 0;

  return (
    <div className={`app-shell ${isPrimaryTabRoute ? "is-calendar-home is-primary-tab-route" : ""}`}>
      {!isPrimaryTabRoute ? (
        <header className="app-topbar">
          <div className="app-topbar-head">
            <div className="app-topbar-copy">
              <p className="app-topbar-label">Drama-Calender</p>
              <div className="app-topbar-heading">
                <h1 className="app-topbar-title">Buffer / Calendar / Metadata</h1>
                <span className="status-badge status-badge-neutral">{topbarCopy.label}</span>
              </div>
              <p className="app-topbar-subtitle">{topbarCopy.subtitle}</p>
            </div>

            <div className="app-topbar-actions">
              <div className="app-topbar-meta">
                <span className="status-badge status-badge-neutral">{formatSyncStatus(meta?.latest_sync.status)}</span>
                <small>{metaLoading ? "同步信息加载中" : meta?.generated_at_label ?? "等待同步"}</small>
              </div>
              <AvatarEntry
                to="/follow"
                ariaLabel="打开账户页"
                hasUnread={hasUnreadChanges}
                className="app-topbar-avatar"
              />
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

      <main className={`screen ${isPrimaryTabRoute ? "is-calendar-home-screen" : ""}`}>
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
