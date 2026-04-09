import { useEffect, useMemo, useState } from "react";
import { ChangeCard } from "../components/ChangeCard";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { buildChangeTimelineGroups } from "../lib/dashboard";
import type { ChangesResponse } from "../types";

export function ChangesPage() {
  const { meta } = useAppShellContext();
  const [sourceKey, setSourceKey] = useState("all");
  const [response, setResponse] = useState<ChangesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .getChanges(sourceKey, 100)
      .then((data) => {
        if (!cancelled) {
          setResponse(data);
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
  }, [sourceKey]);

  const changeGroups = useMemo(() => buildChangeTimelineGroups(response?.changes ?? [], 100), [response?.changes]);

  return (
    <section className="page">
      <section className="hero-panel subpage-hero">
        <div className="section-head">
          <div>
            <p className="section-kicker">变化中心</p>
            <h2>把真正影响决策的信号放在前面</h2>
            <p>开售、加场、降价、卡司变动这些变化，比静态列表更值得你先点开看。</p>
          </div>
        </div>
        <div className="segmented">
          {(meta?.sources ?? []).map((source) => (
            <button
              key={source.key}
              type="button"
              className={`segment ${sourceKey === source.key ? "is-active" : ""}`}
              onClick={() => {
                setLoading(true);
                setSourceKey(source.key);
              }}
            >
              {source.label}
            </button>
          ))}
        </div>
      </section>

      {loading ? <p className="loading-copy">正在整理最近的变化时间线...</p> : null}
      {error ? <p className="inline-error">加载变化失败：{error}</p> : null}

      {!loading && !changeGroups.length ? (
        <div className="panel empty-state">当前还没有可展示的变化记录，等下一轮同步后再来看，这里会是你最先打开的页面之一。</div>
      ) : null}

      {changeGroups.length ? (
        <section className="panel">
          <div className="timeline-groups">
            {changeGroups.map((group) => (
              <section key={group.id} className="timeline-group">
                <div className="timeline-group-head">
                  <div>
                    <p className="section-kicker">{group.id === "decision-now" ? "优先处理" : "继续跟进"}</p>
                    <h3>{group.title}</h3>
                    <p>{group.description}</p>
                  </div>
                </div>
                <div className="stack">
                  {group.changes.map((change) => (
                    <ChangeCard key={change.id} change={change} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
