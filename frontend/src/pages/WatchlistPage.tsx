import { useEffect, useMemo, useState } from "react";
import { ShowCard } from "../components/ShowCard";
import { useAppShellContext } from "../components/AppShell";
import { api } from "../lib/api";
import type { ShowsResponse } from "../types";

export function WatchlistPage() {
  const { watchlistShowIds, toggleWatchlist } = useAppShellContext();
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .getShows()
      .then((data) => {
        if (!cancelled) {
          setShowsResponse(data);
          setError("");
        }
      })
      .catch((nextError: Error) => {
        if (!cancelled) setError(nextError.message);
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
  }, [showsResponse, watchlistShowIds]);

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h2>我的想看</h2>
          <p>把你的重点剧目集中盯住，减少来回切换和反复纠结。</p>
        </div>
      </div>
      {error ? <p className="inline-error">加载想看列表失败：{error}</p> : null}
      {!watchedShows.length ? <div className="empty-state">你还没有标记想看剧目，先去月历里加几个重点项目。</div> : null}
      <div className="stack">
        {watchedShows.map((show) => (
          <ShowCard key={show.id} show={show} watched onToggleWatchlist={toggleWatchlist} />
        ))}
      </div>
    </section>
  );
}
