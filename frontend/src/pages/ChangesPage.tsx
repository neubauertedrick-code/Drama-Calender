import { useEffect, useState } from "react";
import { ChangeCard } from "../components/ChangeCard";
import { useAppShellContext } from "../components/AppShell";
import { api } from "../lib/api";
import type { ChangesResponse } from "../types";

export function ChangesPage() {
  const { meta } = useAppShellContext();
  const [sourceKey, setSourceKey] = useState("all");
  const [response, setResponse] = useState<ChangesResponse | null>(null);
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
      });
    return () => {
      cancelled = true;
    };
  }, [sourceKey]);

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h2>最近变化</h2>
          <p>优先看排期和票务变化，把真正影响决策的信号放到前面。</p>
        </div>
      </div>

      <div className="segmented">
        {(meta?.sources ?? []).map((source) => (
          <button
            key={source.key}
            className={`segment ${sourceKey === source.key ? "is-active" : ""}`}
            onClick={() => setSourceKey(source.key)}
          >
            {source.label}
          </button>
        ))}
      </div>

      {error ? <p className="inline-error">加载变化失败：{error}</p> : null}
      {!response?.changes.length ? <div className="empty-state">当前还没有可展示的变化记录，等下一轮同步后再看。</div> : null}
      <div className="stack">
        {(response?.changes ?? []).map((change) => (
          <ChangeCard key={change.id} change={change} />
        ))}
      </div>
    </section>
  );
}
