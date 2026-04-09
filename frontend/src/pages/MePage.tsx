import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ShowStateActions } from "../components/ShowStateActions";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { buildPersonalShowCards } from "../lib/dashboard";
import type { ShowsResponse, UserShowStatus } from "../types";

const statusTabs: Array<{ value: UserShowStatus; label: string }> = [
  { value: "watch", label: "想看" },
  { value: "bought", label: "已买" },
  { value: "seen", label: "已看" },
];

export function MePage() {
  const { showStateById, setShowStatus, clearShowStatus } = useAppShellContext();
  const [activeTab, setActiveTab] = useState<UserShowStatus>("watch");
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    api
      .getShows()
      .then((data) => {
        if (cancelled) return;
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
            <p className="page-kicker">我的</p>
            <h2 className="page-title">状态都收在这里</h2>
            <p className="page-subtitle">想看、已买、已看三段分开，首页和剧历就会更懂你。</p>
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

      {loading ? <p className="loading-copy">正在整理你的状态清单…</p> : null}
      {error ? <p className="inline-error">“我的”加载失败：{error}</p> : null}

      {!loading && !cards.length ? (
        <div className="card empty-state">当前这个分组还没有内容，先去剧历或详情页标记状态吧。</div>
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
              <p className="event-meta">{item.show.latest_change_summary || "最近没有新的变化。"}</p>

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
    </section>
  );
}
