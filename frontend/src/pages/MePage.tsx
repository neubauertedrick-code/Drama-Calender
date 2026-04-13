import { useEffect, useMemo, useState } from "react";
import { ThemePicker } from "../components/ThemePicker";
import { useAppShellContext } from "../components/useAppShellContext";
import { useTheme } from "../theme/useTheme";
import type { UserPreferences } from "../types";

function toggleListValue(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function parsePeopleInput(value: string) {
  return value
    .replaceAll("，", ",")
    .replaceAll("、", ",")
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter((item, index, items) => item && items.indexOf(item) === index);
}

const EMPTY_PREFERENCES: UserPreferences = {
  home_district: "",
  preferred_districts: [],
  followed_people: [],
  preferred_categories: [],
};

export function MePage() {
  const {
    meta,
    authLoading,
    isAuthenticated,
    authUser,
    register,
    login,
    logout,
    saveSettings,
  } = useAppShellContext();
  const { currentThemeId } = useTheme();
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [settings, setSettings] = useState<UserPreferences>(EMPTY_PREFERENCES);
  const [followedPeopleInput, setFollowedPeopleInput] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [settingsSavedMessage, setSettingsSavedMessage] = useState("");
  const [settingsSubmitting, setSettingsSubmitting] = useState(false);

  useEffect(() => {
    if (!authUser) {
      setSettings(EMPTY_PREFERENCES);
      return;
    }
    setSettings(authUser.preferences);
  }, [authUser]);

  const hasSettingsChanges = useMemo(() => {
    if (!authUser) {
      return false;
    }
    return (
      JSON.stringify(settings) !== JSON.stringify(authUser.preferences) ||
      currentThemeId !== authUser.theme_id
    );
  }, [authUser, currentThemeId, settings]);

  const submitAuthForm = async () => {
    setAuthError("");
    setAuthSubmitting(true);
    try {
      if (authMode === "register") {
        if (password !== confirmPassword) {
          throw new Error("两次输入的密码不一致");
        }
        await register(email, password);
      } else {
        await login(email, password);
      }
      setEmail("");
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "认证失败");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const saveAccountSettings = async () => {
    setSettingsError("");
    setSettingsSavedMessage("");
    setSettingsSubmitting(true);
    try {
      await saveSettings({
        preferences: settings,
        theme_id: currentThemeId,
      });
      setSettingsSavedMessage("账户设置已保存");
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSettingsSubmitting(false);
    }
  };

  const addFollowedPeople = () => {
    const nextPeople = parsePeopleInput(followedPeopleInput);
    if (!nextPeople.length) {
      return;
    }

    setSettings((current) => ({
      ...current,
      followed_people: [...current.followed_people, ...nextPeople].filter(
        (item, index, items) => item && items.indexOf(item) === index,
      ),
    }));
    setFollowedPeopleInput("");
  };

  if (authLoading) {
    return (
      <section className="page">
        <section className="card section-card">
          <p className="loading-copy">正在检查登录状态...</p>
        </section>
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="page">
        <section className="card section-card">
          <div className="page-heading">
            <div>
              <p className="page-kicker">Account</p>
              <h2 className="page-title">先用轻量登录把个人数据接上后端</h2>
              <p className="page-subtitle">
                Buffer 导入、个人场次和账户设置都需要登录。公开浏览仍然可以继续用，不会被挡住。
              </p>
            </div>
          </div>

          <div className="segmented">
            <button
              type="button"
              className={`segment-button ${authMode === "register" ? "is-active" : ""}`}
              onClick={() => setAuthMode("register")}
            >
              注册
            </button>
            <button
              type="button"
              className={`segment-button ${authMode === "login" ? "is-active" : ""}`}
              onClick={() => setAuthMode("login")}
            >
              登录
            </button>
          </div>

          <div className="settings-form-grid">
            <label className="field-block">
              <span className="field-label">邮箱</span>
              <input
                className="app-input"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <label className="field-block">
              <span className="field-label">密码</span>
              <input
                className="app-input"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="至少 8 位"
              />
            </label>

            {authMode === "register" ? (
              <label className="field-block">
                <span className="field-label">确认密码</span>
                <input
                  className="app-input"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="再输一次密码"
                />
              </label>
            ) : null}
          </div>

          {authError ? <p className="inline-error">{authError}</p> : null}

          <div className="card-actions">
            <button type="button" className="primary-action-button" onClick={submitAuthForm} disabled={authSubmitting}>
              {authSubmitting ? "处理中..." : authMode === "register" ? "注册并进入账户页" : "登录"}
            </button>
          </div>
        </section>
      </section>
    );
  }

  return (
    <section className="page">
      <section className="card section-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">Account</p>
            <h2 className="page-title">账户设置</h2>
            <p className="page-subtitle">
              这里先承接邮箱、主题、关注演员和偏好。草稿管理与 Metadata 首页留到下一阶段。
            </p>
          </div>
        </div>

        <div className="settings-summary-grid">
          <article className="summary-mini-card">
            <span>当前邮箱</span>
            <strong>{authUser?.email}</strong>
            <small>轻量登录已接通</small>
          </article>
          <article className="summary-mini-card">
            <span>已登录</span>
            <strong>个人数据已后端化</strong>
            <small>Buffer / Calendar / Tickets 都会优先读你的 event 选择</small>
          </article>
        </div>
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">Theme</p>
            <h3 className="section-title">主题</h3>
            <p className="page-subtitle">主题仍然即时生效，但现在也会跟着账户设置一起保存。</p>
          </div>
        </div>
        <ThemePicker />
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">Preferences</p>
            <h3 className="section-title">观演偏好</h3>
            <p className="page-subtitle">这批偏好会直接喂给后续的 Buffer 解析和 Metadata 沉淀。</p>
          </div>
        </div>

        <div className="preferences-grid">
          <label className="field-block">
            <span className="field-label">常驻区域</span>
            <select
              className="app-select"
              value={settings.home_district}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  home_district: event.target.value,
                }))
              }
            >
              <option value="">暂不限制</option>
              {(meta?.districts ?? []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <div className="field-block">
            <span className="field-label">偏好区域</span>
            <div className="choice-grid">
              {(meta?.districts ?? []).map((item) => {
                const active = settings.preferred_districts.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    className={`choice-pill ${active ? "is-active" : ""}`}
                    onClick={() =>
                      setSettings((current) => ({
                        ...current,
                        preferred_districts: toggleListValue(current.preferred_districts, item),
                      }))
                    }
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-block">
            <span className="field-label">偏好类型</span>
            <div className="choice-grid">
              {(meta?.categories ?? []).map((item) => {
                const active = settings.preferred_categories.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    className={`choice-pill ${active ? "is-active" : ""}`}
                    onClick={() =>
                      setSettings((current) => ({
                        ...current,
                        preferred_categories: toggleListValue(current.preferred_categories, item),
                      }))
                    }
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">People</p>
            <h3 className="section-title">关注演员 / 卡司</h3>
            <p className="page-subtitle">先做一个稳定名单，后面再和 Buffer 矩阵、Metadata 联动。</p>
          </div>
        </div>

        <div className="follow-input-row">
          <input
            className="app-input"
            value={followedPeopleInput}
            onChange={(event) => setFollowedPeopleInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addFollowedPeople();
              }
            }}
            placeholder="输入演员或卡司名，可用逗号一次加多个"
          />
          <button type="button" className="ghost-button" onClick={addFollowedPeople}>
            添加
          </button>
        </div>

        {!settings.followed_people.length ? (
          <div className="empty-state">还没有关注的人，先把你长期追的演员或卡司记进来。</div>
        ) : (
          <div className="follow-chip-row">
            {settings.followed_people.map((person) => (
              <button
                key={person}
                type="button"
                className="follow-chip"
                onClick={() =>
                  setSettings((current) => ({
                    ...current,
                    followed_people: current.followed_people.filter((item) => item !== person),
                  }))
                }
              >
                <span>{person}</span>
                <strong>删除</strong>
              </button>
            ))}
          </div>
        )}
      </section>

      {settingsError ? <p className="inline-error">{settingsError}</p> : null}
      {settingsSavedMessage ? <p className="save-success-copy">{settingsSavedMessage}</p> : null}

      <section className="card section-card">
        <div className="card-actions card-actions-split">
          <button
            type="button"
            className="primary-action-button"
            onClick={saveAccountSettings}
            disabled={settingsSubmitting || !hasSettingsChanges}
          >
            {settingsSubmitting ? "保存中..." : "保存账户设置"}
          </button>
          <button type="button" className="ghost-button" onClick={logout}>
            退出登录
          </button>
        </div>
      </section>
    </section>
  );
}
