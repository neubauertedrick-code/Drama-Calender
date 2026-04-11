import { useEffect, useMemo, useState } from "react";
import { ChangeCard } from "../components/ChangeCard";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { buildChangeTimelineGroups } from "../lib/dashboard";
import type { ChangesResponse, SourceOption } from "../types";

function ensureAllSourceOption(sources: SourceOption[] | undefined) {
  const items = sources ?? [];
  if (items.some((item) => item.key === "all")) {
    return items;
  }
  return [{ key: "all", label: "全部来源" }, ...items];
}

export function ChangesPage() {
  const { meta } = useAppShellContext();
  const [sourceKey, setSourceKey] = useState("all");
  const [response, setResponse] = useState<ChangesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const sourceOptions = useMemo(() => ensureAllSourceOption(meta?.sources), [meta?.sources]);

  useEffect(() => {
    let cancelled = false;

    api
      .getChanges(sourceKey, 120)
      .then((data) => {
        if (cancelled) return;
        setResponse(data);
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
  }, [sourceKey]);

  const changeGroups = useMemo(() => buildChangeTimelineGroups(response?.changes ?? [], 120), [response?.changes]);
  const overviewCards = useMemo(
    () =>
      changeGroups.map((group) => ({
        id: group.id,
        title: group.title,
        count: group.changes.length,
        note: group.id === "decision-now" ? "优先先扫这一组" : group.id === "watch-next" ? "继续跟进" : "留作背景",
      })),
    [changeGroups],
  );

  return (
    <section className="page">
      <section className="card section-card">
        <div className="page-heading">
          <div>
            <p className="page-kicker">最近变化</p>
            <h2 className="page-title">集中看真正会影响决策的更新</h2>
            <p className="page-subtitle">开票、补票、降价、加场优先放前面，其余动态留作补充上下文。</p>
          </div>
        </div>

        <div className="segmented segmented-scroll">
          {sourceOptions.map((source) => (
            <button
              key={source.key}
              type="button"
              className={`segment-button ${sourceKey === source.key ? "is-active" : ""}`}
              onClick={() => {
                setLoading(true);
                setSourceKey(source.key);
              }}
            >
              {source.label}
            </button>
          ))}
        </div>

        {overviewCards.length ? (
          <div className="summary-strip">
            {overviewCards.map((card) => (
              <article key={card.id} className="summary-mini-card">
                <span>{card.title}</span>
                <strong>{card.count}</strong>
                <small>{card.note}</small>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      {loading ? <p className="loading-copy">正在整理值得留意的变化…</p> : null}
      {error ? <p className="inline-error">变化列表加载失败：{error}</p> : null}

      {!loading && !changeGroups.length ? (
        <div className="card empty-state">当前还没有需要特别留意的变化，等下一轮同步后再来看。</div>
      ) : null}

      {changeGroups.map((group) => (
        <section key={group.id} className="card section-card">
          <div className="section-title-row">
            <div>
              <p className="page-kicker">{group.id === "decision-now" ? "先看这一组" : "继续查看"}</p>
              <h3 className="section-title">{group.title}</h3>
              <p className="page-subtitle">{group.description}</p>
            </div>
          </div>

          <div className="stack-list">
            {group.changes.map((change) => (
              <ChangeCard key={change.id} change={change} />
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}
