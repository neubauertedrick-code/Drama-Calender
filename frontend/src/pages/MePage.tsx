import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ShowStateActions } from "../components/ShowStateActions";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { ThemePicker } from "../components/ThemePicker";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { buildPersonalShowCards } from "../lib/dashboard";
import type { ShowsResponse, UserPreferences, UserShowStatus } from "../types";

const statusTabs: Array<{ value: UserShowStatus; label: string }> = [
  { value: "watch", label: "想看" },
  { value: "bought", label: "已买" },
  { value: "seen", label: "已看" },
];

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

export function MePage() {
  const { meta, showStateById, setShowStatus, clearShowStatus, preferences, setPreferences } = useAppShellContext();
  const [activeTab, setActiveTab] = useState<UserShowStatus>("watch");
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [followedPeopleInput, setFollowedPeopleInput] = useState("");

  useEffect(() => {
    let cancelled = false;

    api
      .getShows()
      .then((data) => {
        if (cancelled) {
          return;
        }
        setShowsResponse(data);
        setError("");
      })
      .catch((nextError: Error) => {
        if (!cancelled) {
          setError(nextError.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const updatePreferences = (partial: Partial<UserPreferences>) => {
    setPreferences({
      ...preferences,
      ...partial,
    });
  };

  const addFollowedPeople = () => {
    const nextPeople = parsePeopleInput(followedPeopleInput);
    if (!nextPeople.length) {
      return;
    }

    updatePreferences({
      followed_people: [...preferences.followed_people, ...nextPeople].filter(
        (item, index, items) => item && items.indexOf(item) === index,
      ),
    });
    setFollowedPeopleInput("");
  };

  const cards = useMemo(
    () => buildPersonalShowCards(showsResponse?.shows ?? [], showStateById, activeTab),
    [activeTab, showStateById, showsResponse?.shows],
  );

  const counts = useMemo(
    () => ({
      watch: Object.values(showStateById).filter((item) => item.status === "watch").length,
      bought: Object.values(showStateById).filter((item) => item.status === "bought").length,
      seen: Object.values(showStateById).filter((item) => item.status === "seen").length,
    }),
    [showStateById],
  );

  return (
    <section className="page">
      <section className="card section-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">关注</p>
            <h2 className="page-title">我的关注与状态</h2>
            <p className="page-subtitle">这里专门管理想看、已买、已看和你在追的演员卡司，不再重复做浏览入口。</p>
          </div>
        </div>

        <div className="segmented">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={`segment-button ${activeTab === tab.value ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab.value)}
            >
              {tab.label}
              <span>{counts[tab.value]}</span>
            </button>
          ))}
        </div>
      </section>

      {loading ? <p className="loading-copy">正在整理你的关注清单...</p> : null}
      {error ? <p className="inline-error">关注页加载失败：{error}</p> : null}

      {!loading && !cards.length ? (
        <section className="card section-card">
          <div className="empty-state">这个分组里还没有内容，先去搜索页把一些演出标成想看或已买。</div>
          <div className="card-actions">
            <Link className="ghost-link" to="/search">
              去搜索页添加
            </Link>
          </div>
        </section>
      ) : null}

      {cards.length ? (
        <section className="stack-list">
          {cards.map((item) => (
            <article key={`${item.status}-${item.show.id}`} className="card personal-card">
              <div className="event-card-top">
                <div>
                  <p className="event-title">{item.show.short_title || item.show.title}</p>
                  <p className="event-meta">
                    {item.show.venue_name || item.show.venue_summary || "场馆待定"}
                    {item.show.district ? ` · ${item.show.district}` : ""}
                  </p>
                </div>
                <ShowStateBadge status={item.status} />
              </div>

              <p className="personal-primary">{item.primary_label}</p>
              <p className="event-meta">{item.secondary_label}</p>
              <p className="event-meta">{item.show.latest_change_summary || "最近还没有新的变化。"}</p>

              <div className="card-actions card-actions-split">
                <ShowStateActions
                  compact
                  activeStatus={item.status}
                  onSelect={(status) => setShowStatus(item.show.id, status)}
                  onClear={() => clearShowStatus(item.show.id)}
                />
                <Link className="ghost-link" to={`/shows/${encodeURIComponent(item.show.id)}`}>
                  查看详情
                </Link>
              </div>
            </article>
          ))}
        </section>
      ) : null}

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">演员 / 卡司</p>
            <h3 className="section-title">关注的人</h3>
            <p className="page-subtitle">先做本地关注列表，后面再接演员检索或推荐。</p>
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

        {!preferences.followed_people.length ? (
          <div className="empty-state">还没有关注的演员卡司，可以先把常追的人加进来。</div>
        ) : (
          <div className="follow-chip-row">
            {preferences.followed_people.map((person) => (
              <button
                key={person}
                type="button"
                className="follow-chip"
                onClick={() =>
                  updatePreferences({
                    followed_people: preferences.followed_people.filter((item) => item !== person),
                  })
                }
              >
                <span>{person}</span>
                <strong>删除</strong>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">偏好</p>
            <h3 className="section-title">最少必要设置</h3>
            <p className="page-subtitle">把首页之外保留下来的个人偏好都收在这里。</p>
          </div>
        </div>

        <div className="preferences-grid">
          <label className="field-block">
            <span className="field-label">常驻区域</span>
            <select
              className="app-select"
              value={preferences.home_district}
              onChange={(event) => updatePreferences({ home_district: event.target.value })}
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
            <span className="field-label">常看区域</span>
            <div className="choice-grid">
              {(meta?.districts ?? []).map((item) => {
                const active = preferences.preferred_districts.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    className={`choice-pill ${active ? "is-active" : ""}`}
                    onClick={() =>
                      updatePreferences({
                        preferred_districts: toggleListValue(preferences.preferred_districts, item),
                      })
                    }
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-block">
            <span className="field-label">常看类型</span>
            <div className="choice-grid">
              {(meta?.categories ?? []).map((item) => {
                const active = preferences.preferred_categories.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    className={`choice-pill ${active ? "is-active" : ""}`}
                    onClick={() =>
                      updatePreferences({
                        preferred_categories: toggleListValue(preferences.preferred_categories, item),
                      })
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
        <ThemePicker />
      </section>
    </section>
  );
}
