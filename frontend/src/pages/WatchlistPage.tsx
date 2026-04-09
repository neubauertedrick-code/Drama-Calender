import { useEffect, useMemo, useState } from "react";
import { ShowCard } from "../components/ShowCard";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { buildWatchlistBuckets } from "../lib/dashboard";
import type { ChangesResponse, ShowsResponse } from "../types";

export function WatchlistPage() {
  const { watchlistShowIds, toggleWatchlist } = useAppShellContext();
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [changesResponse, setChangesResponse] = useState<ChangesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getShows(), api.getChanges("all", 24)])
      .then(([showsData, changesData]) => {
        if (!cancelled) {
          setShowsResponse(showsData);
          setChangesResponse(changesData);
          setError("");
        }
      })
      .catch((nextError: Error) => {
        if (!cancelled) setError(nextError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const watchedShows = useMemo(() => {
    const lookup = new Set(watchlistShowIds);
    return (showsResponse?.shows ?? [])
      .filter((show) => lookup.has(show.id))
      .sort((left, right) => (right.latest_change_at || right.next_event_at).localeCompare(left.latest_change_at || left.next_event_at));
  }, [showsResponse?.shows, watchlistShowIds]);

  const watchlistBuckets = useMemo(
    () => buildWatchlistBuckets(showsResponse?.shows ?? [], watchlistShowIds, changesResponse?.changes ?? []),
    [changesResponse?.changes, showsResponse?.shows, watchlistShowIds],
  );

  return (
    <section className="page">
      <section className="hero-panel subpage-hero">
        <div className="section-head">
          <div>
            <p className="section-kicker">我的优先级</p>
            <h2>想看列表</h2>
            <p>这里不只是收藏夹，而是你每天决定先看哪几个剧目的工作台。</p>
          </div>
        </div>
        <div className="stats-grid compact-stats">
          <div className="stat-card">
            <span>想看总数</span>
            <strong>{watchlistShowIds.length}</strong>
            <p>把注意力收束在真正关心的剧目上</p>
          </div>
          <div className="stat-card">
            <span>需要今天看</span>
            <strong>{watchlistBuckets.find((bucket) => bucket.id === "today")?.items.length ?? 0}</strong>
            <p>优先处理变化刚发生的剧目</p>
          </div>
        </div>
      </section>

      {loading ? <p className="loading-copy">正在整理你的想看优先级...</p> : null}
      {error ? <p className="inline-error">加载想看列表失败：{error}</p> : null}

      {!loading && !watchlistBuckets.length && !watchedShows.length ? (
        <div className="panel empty-state">你还没有标记想看的剧目。先去总览页挑几个重点项目，之后这里会越来越像你的私人观演控制台。</div>
      ) : null}

      {watchlistBuckets.length ? (
        <section className="panel">
          <div className="section-head">
            <div>
              <p className="section-kicker">行动分层</p>
              <h2>先看什么，后看什么</h2>
              <p>把“想看”按今天、本周和暂缓拆开，减少切换成本。</p>
            </div>
          </div>
          <div className="watchlist-bucket-grid">
            {watchlistBuckets.map((bucket) => (
              <section key={bucket.id} className="bucket-card">
                <div className="bucket-head">
                  <div>
                    <h3>{bucket.title}</h3>
                    <p>{bucket.description}</p>
                  </div>
                  <span className="bucket-count">{bucket.items.length}</span>
                </div>
                <div className="bucket-list">
                  {bucket.items.map((item) => (
                    <article key={item.show.id} className="bucket-row is-static">
                      <div>
                        <strong>{item.show.short_title || item.show.title}</strong>
                        <span>{item.urgency.label}</span>
                      </div>
                      <p>{item.show.next_event_label || item.secondarySummary}</p>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>
      ) : null}

      {watchedShows.length ? (
        <section className="panel">
          <div className="section-head">
            <div>
              <p className="section-kicker">完整清单</p>
              <h2>全部想看剧目</h2>
              <p>需要更完整地比较时，再进入单剧详情页做判断。</p>
            </div>
          </div>
          <div className="stack">
            {watchedShows.map((show) => (
              <ShowCard key={show.id} show={show} watched onToggleWatchlist={toggleWatchlist} />
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
