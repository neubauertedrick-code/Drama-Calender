import { startTransition, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AvatarEntry } from "../components/AvatarEntry";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api, type BrowseFilters } from "../lib/api";
import type {
  BufferDraft,
  BufferDraftRow,
  CalendarResponse,
  EventItem,
  MetaResponse,
  UserShowStateMap,
} from "../types";

type SearchMetaModel = Pick<MetaResponse, "months" | "cities" | "categories" | "districts" | "venues">;

type SearchSceneProps = {
  meta: SearchMetaModel;
  client: SearchDataClient;
  showStateById?: UserShowStateMap;
  hasUnreadChanges?: boolean;
  avatarTo?: string;
  isAuthenticated?: boolean;
  initialRawText?: string;
  initialDraft?: BufferDraft | null;
  onCreateDraft?: (rawText: string) => Promise<BufferDraft>;
  onUpdateDraft?: (draftId: number, rows: BufferDraftRow[]) => Promise<BufferDraft>;
  onImportDraft?: (draftId: number, rowIds: number[]) => Promise<void>;
};

type SearchDataClient = {
  getCalendar: (filters: BrowseFilters) => Promise<CalendarResponse | null>;
};

type DatabaseFilterState = {
  month: string;
  city: string;
  category: string;
  venueName: string;
  showQuery: string;
  actorQuery: string;
};

type SearchResultGroupModel = {
  showId: string;
  title: string;
  venueLabel: string;
  districtLabel: string;
  castLabel: string;
  posterUrl: string;
  state: string | null;
  detailLink: string;
  events: EventItem[];
};

const EMPTY_FILTERS: DatabaseFilterState = {
  month: "",
  city: "",
  category: "",
  venueName: "",
  showQuery: "",
  actorQuery: "",
};

function buildResultGroups(events: EventItem[], showStateById: UserShowStateMap = {}) {
  const map = new Map<string, SearchResultGroupModel>();

  for (const event of [...events].sort((left, right) => `${left.date}T${left.time ?? "23:59"}`.localeCompare(`${right.date}T${right.time ?? "23:59"}`))) {
    const group = map.get(event.show_id);
    if (group) {
      group.events.push(event);
      continue;
    }

    map.set(event.show_id, {
      showId: event.show_id,
      title: event.short_title || event.title,
      venueLabel: event.venue_name || event.venue || "场馆待定",
      districtLabel: [event.city, event.district].filter(Boolean).join(" / ") || "城市待补充",
      castLabel: event.cast_text || "卡司待补充",
      posterUrl: event.poster_url,
      state: showStateById[event.show_id]?.status ?? null,
      detailLink: `/shows/${encodeURIComponent(event.show_id)}`,
      events: [event],
    });
  }

  return [...map.values()];
}

function uniqueCastMembers(rows: BufferDraftRow[]) {
  return [...new Set(rows.flatMap((row) => row.cast_members))];
}

function getRowStatusLabel(row: BufferDraftRow) {
  switch (row.match_status) {
    case "matched":
      return "已匹配";
    case "unmatched":
      return "未匹配";
    default:
      return "无效";
  }
}

function getRowStatusClass(row: BufferDraftRow) {
  switch (row.match_status) {
    case "matched":
      return "status-badge-bought";
    case "unmatched":
      return "status-badge-watch";
    default:
      return "status-badge-neutral";
  }
}

function sanitizeDraftRows(rows: BufferDraftRow[]) {
  return rows.map((row) => ({
    id: row.id,
    normalized_title: row.normalized_title,
    normalized_date: row.normalized_date,
    normalized_time: row.normalized_time,
    venue_name: row.venue_name,
    cast_text: row.cast_text,
    notes: row.notes,
  }));
}

export function SearchScene({
  meta,
  client,
  showStateById = {},
  hasUnreadChanges = false,
  avatarTo = "/follow",
  isAuthenticated = false,
  initialRawText = "",
  initialDraft = null,
  onCreateDraft,
  onUpdateDraft,
  onImportDraft,
}: SearchSceneProps) {
  const [mode, setMode] = useState<"buffer" | "database">("buffer");
  const [rawText, setRawText] = useState(initialRawText);
  const [draft, setDraft] = useState<BufferDraft | null>(initialDraft);
  const [draftRows, setDraftRows] = useState<BufferDraftRow[]>(initialDraft?.rows ?? []);
  const [selectedRowIds, setSelectedRowIds] = useState<number[]>(
    initialDraft?.rows.filter((row) => row.match_status !== "invalid").map((row) => row.id) ?? [],
  );
  const [bufferError, setBufferError] = useState("");
  const [bufferNotice, setBufferNotice] = useState("");
  const [bufferSubmitting, setBufferSubmitting] = useState(false);
  const [filters, setFilters] = useState<DatabaseFilterState>({
    ...EMPTY_FILTERS,
    month: meta.months[meta.months.length - 1] || "",
  });
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [databaseLoading, setDatabaseLoading] = useState(true);
  const [databaseError, setDatabaseError] = useState("");

  const deferredShowQuery = useDeferredValue(filters.showQuery);
  const deferredActorQuery = useDeferredValue(filters.actorQuery);

  const databaseBrowseFilters = useMemo(
    () =>
      ({
        month: filters.month || undefined,
        city: filters.city || undefined,
        category: filters.category || undefined,
        venueName: filters.venueName || undefined,
        showQuery: deferredShowQuery || undefined,
        actorQuery: deferredActorQuery || undefined,
      }) satisfies BrowseFilters,
    [deferredActorQuery, deferredShowQuery, filters.category, filters.city, filters.month, filters.venueName],
  );

  useEffect(() => {
    let cancelled = false;
    setDatabaseLoading(true);

    client
      .getCalendar(databaseBrowseFilters)
      .then((response) => {
        if (cancelled) {
          return;
        }
        setCalendar(response);
        setDatabaseError("");
      })
      .catch((error: Error) => {
        if (cancelled) {
          return;
        }
        setCalendar(null);
        setDatabaseError(error.message);
      })
      .finally(() => {
        if (!cancelled) {
          setDatabaseLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [client, databaseBrowseFilters]);

  const groupedResults = useMemo(
    () => buildResultGroups(Object.values(calendar?.events_by_date ?? {}).flat(), showStateById),
    [calendar?.events_by_date, showStateById],
  );
  const detectedPeople = useMemo(() => uniqueCastMembers(draftRows), [draftRows]);
  const selectedRows = useMemo(
    () => draftRows.filter((row) => selectedRowIds.includes(row.id) && row.match_status !== "invalid"),
    [draftRows, selectedRowIds],
  );

  const createDraft = async () => {
    if (!isAuthenticated || !onCreateDraft) {
      setBufferError("请先登录，再把 Buffer 导入链路接到你的个人账户。");
      return;
    }
    if (!rawText.trim()) {
      setBufferError("先贴一段半结构化排期文本。");
      return;
    }

    setBufferSubmitting(true);
    setBufferError("");
    setBufferNotice("");
    try {
      const nextDraft = await onCreateDraft(rawText);
      setDraft(nextDraft);
      setDraftRows(nextDraft.rows);
      setSelectedRowIds(nextDraft.rows.filter((row) => row.match_status !== "invalid").map((row) => row.id));
      setBufferNotice("解析完成，先做列表校对，再决定导入哪些场次。");
    } catch (error) {
      setBufferError(error instanceof Error ? error.message : "解析失败");
    } finally {
      setBufferSubmitting(false);
    }
  };

  const saveDraftReview = async () => {
    if (!draft || !onUpdateDraft) {
      return;
    }

    setBufferSubmitting(true);
    setBufferError("");
    try {
      const nextDraft = await onUpdateDraft(draft.id, draftRows);
      setDraft(nextDraft);
      setDraftRows(nextDraft.rows);
      setBufferNotice("校对结果已保存，下面的轻矩阵也已经同步刷新。");
    } catch (error) {
      setBufferError(error instanceof Error ? error.message : "保存失败");
    } finally {
      setBufferSubmitting(false);
    }
  };

  const importRows = async () => {
    if (!draft || !onImportDraft || !selectedRowIds.length) {
      return;
    }

    setBufferSubmitting(true);
    setBufferError("");
    try {
      await onImportDraft(draft.id, selectedRowIds);
      setBufferNotice("已导入到你的 event 级想看列表。现在可以去 Calendar / 票夹继续承接。");
    } catch (error) {
      setBufferError(error instanceof Error ? error.message : "导入失败");
    } finally {
      setBufferSubmitting(false);
    }
  };

  return (
    <section className="page search-buffer-page">
      <section className="search-buffer-hero card section-card">
        <header className="search-buffer-hero-head">
          <div>
            <p className="page-kicker">Buffer MVP</p>
            <h1 className="page-title">把半结构化排期文本先洗成可确认的 event 列表</h1>
            <p className="page-subtitle">
              这轮先做文本粘贴、列表校对、轻矩阵确认和 event 级导入。图片 OCR、重型矩阵和多草稿管理先不动。
            </p>
          </div>

          <AvatarEntry
            to={avatarTo}
            ariaLabel="打开账户页"
            hasUnread={hasUnreadChanges}
            className="search-header-avatar"
          />
        </header>

        <div className="segmented">
          <button
            type="button"
            className={`segment-button ${mode === "buffer" ? "is-active" : ""}`}
            onClick={() => startTransition(() => setMode("buffer"))}
          >
            Buffer 输入
          </button>
          <button
            type="button"
            className={`segment-button ${mode === "database" ? "is-active" : ""}`}
            onClick={() => startTransition(() => setMode("database"))}
          >
            数据库检索
          </button>
        </div>
      </section>

      {mode === "buffer" ? (
        <>
          <section className="card section-card">
            <div className="section-title-row">
              <div>
                <p className="page-kicker">Step 1</p>
                <h3 className="section-title">文本粘贴</h3>
                <p className="page-subtitle">只吃半结构化排期文案，不做 OCR。每行尽量包含 title / date / time / venue / cast。</p>
              </div>
            </div>

            <textarea
              className="buffer-textarea"
              value={rawText}
              onChange={(event) => setRawText(event.target.value)}
              placeholder={"Hamlet 2026-04-12 19:30 @ Capital Theatre cast: Alice / Bob\nCherry Orchard 2026-05-02 20:00 @ Poly Theatre cast: Zhang / Li"}
            />

            {!isAuthenticated ? (
              <div className="empty-state">登录后才能创建 draft 和导入个人场次。公开浏览和数据库检索仍然可以继续使用。</div>
            ) : null}

            <div className="card-actions">
              <button type="button" className="primary-action-button" onClick={createDraft} disabled={bufferSubmitting}>
                {bufferSubmitting ? "解析中..." : "创建 Buffer draft"}
              </button>
            </div>
          </section>

          {bufferError ? <p className="inline-error">{bufferError}</p> : null}
          {bufferNotice ? <p className="save-success-copy">{bufferNotice}</p> : null}

          {draft ? (
            <section className="card section-card">
              <div className="section-title-row">
                <div>
                  <p className="page-kicker">Step 2</p>
                  <h3 className="section-title">列表校对</h3>
                  <p className="page-subtitle">你确认的是具体场次，不是抽象剧目。未匹配行也允许保留并导入。</p>
                </div>
                <span className="meta-pill">{draftRows.length} 行</span>
              </div>

              <div className="buffer-row-stack">
                {draftRows.map((row) => {
                  const checked = selectedRowIds.includes(row.id);
                  return (
                    <article key={row.id} className="buffer-row-card">
                      <div className="buffer-row-head">
                        <label className="buffer-row-check">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={row.match_status === "invalid"}
                            onChange={(event) =>
                              setSelectedRowIds((current) =>
                                event.target.checked ? [...current, row.id] : current.filter((item) => item !== row.id),
                              )
                            }
                          />
                          <span>保留</span>
                        </label>
                        <span className={`status-badge ${getRowStatusClass(row)}`}>{getRowStatusLabel(row)}</span>
                      </div>

                      <div className="buffer-row-grid">
                        <label className="field-block">
                          <span className="field-label">Title</span>
                          <input
                            className="app-input"
                            value={row.normalized_title}
                            onChange={(event) =>
                              setDraftRows((current) =>
                                current.map((item) =>
                                  item.id === row.id ? { ...item, normalized_title: event.target.value } : item,
                                ),
                              )
                            }
                          />
                        </label>

                        <label className="field-block">
                          <span className="field-label">Date</span>
                          <input
                            className="app-input"
                            value={row.normalized_date}
                            onChange={(event) =>
                              setDraftRows((current) =>
                                current.map((item) =>
                                  item.id === row.id ? { ...item, normalized_date: event.target.value } : item,
                                ),
                              )
                            }
                          />
                        </label>

                        <label className="field-block">
                          <span className="field-label">Time</span>
                          <input
                            className="app-input"
                            value={row.normalized_time}
                            onChange={(event) =>
                              setDraftRows((current) =>
                                current.map((item) =>
                                  item.id === row.id ? { ...item, normalized_time: event.target.value } : item,
                                ),
                              )
                            }
                          />
                        </label>

                        <label className="field-block">
                          <span className="field-label">Venue</span>
                          <input
                            className="app-input"
                            value={row.venue_name}
                            onChange={(event) =>
                              setDraftRows((current) =>
                                current.map((item) => (item.id === row.id ? { ...item, venue_name: event.target.value } : item)),
                              )
                            }
                          />
                        </label>

                        <label className="field-block">
                          <span className="field-label">Cast</span>
                          <input
                            className="app-input"
                            value={row.cast_text}
                            onChange={(event) =>
                              setDraftRows((current) =>
                                current.map((item) => (item.id === row.id ? { ...item, cast_text: event.target.value } : item)),
                              )
                            }
                          />
                        </label>

                        <label className="field-block">
                          <span className="field-label">Notes</span>
                          <input
                            className="app-input"
                            value={row.notes}
                            onChange={(event) =>
                              setDraftRows((current) =>
                                current.map((item) => (item.id === row.id ? { ...item, notes: event.target.value } : item)),
                              )
                            }
                          />
                        </label>
                      </div>

                      {row.canonical_event ? (
                        <p className="page-subtitle">
                          已匹配主库：{row.canonical_event.short_title || row.canonical_event.title} / {row.canonical_event.date} /{" "}
                          {row.canonical_event.time || "时间待定"}
                        </p>
                      ) : null}
                    </article>
                  );
                })}
              </div>

              <div className="card-actions">
                <button type="button" className="ghost-button" onClick={saveDraftReview} disabled={bufferSubmitting}>
                  保存校对结果
                </button>
              </div>
            </section>
          ) : null}

          {draft ? (
            <section className="card section-card">
              <div className="section-title-row">
                <div>
                  <p className="page-kicker">Step 3</p>
                  <h3 className="section-title">简化矩阵</h3>
                  <p className="page-subtitle">这里只做“卡司是否出现”的轻矩阵。没有卡司的行不拦你，可以直接保留列表勾选。</p>
                </div>
              </div>

              {detectedPeople.length ? (
                <div className="buffer-matrix-wrap">
                  <table className="buffer-matrix">
                    <thead>
                      <tr>
                        <th>卡司</th>
                        {selectedRows.map((row) => (
                          <th key={row.id}>{row.normalized_title || `Row ${row.sort_order + 1}`}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detectedPeople.map((person) => (
                        <tr key={person}>
                          <td>{person}</td>
                          {selectedRows.map((row) => (
                            <td key={`${person}-${row.id}`}>{row.cast_members.includes(person) ? "✓" : ""}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">这批解析结果里没有稳定卡司字段，当前轮次会退化成列表勾选，不阻塞导入。</div>
              )}
            </section>
          ) : null}

          {draft ? (
            <section className="card section-card">
              <div className="section-title-row">
                <div>
                  <p className="page-kicker">Step 4</p>
                  <h3 className="section-title">导入确认</h3>
                  <p className="page-subtitle">导入默认写成 watch。已匹配行会连到主库 event，未匹配行会作为个人场次保留。</p>
                </div>
                <span className="meta-pill">{selectedRowIds.length} 条待导入</span>
              </div>

              <div className="buffer-import-stack">
                {selectedRows.map((row) => (
                  <article key={row.id} className="buffer-import-card">
                    <strong>{row.normalized_title || "未命名场次"}</strong>
                    <span>
                      {row.normalized_date || "日期待定"} {row.normalized_time || ""}
                    </span>
                    <small>{row.venue_name || "场馆待定"}</small>
                  </article>
                ))}
              </div>

              <div className="card-actions card-actions-split">
                <button type="button" className="primary-action-button" onClick={importRows} disabled={bufferSubmitting || !selectedRowIds.length}>
                  {bufferSubmitting ? "导入中..." : "导入为想看"}
                </button>
                <Link className="ghost-link" to="/calendar">
                  去 Calendar 查看承接
                </Link>
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <section className="card section-card">
          <div className="section-title-row">
            <div>
              <p className="page-kicker">Database</p>
              <h3 className="section-title">公开数据库检索</h3>
              <p className="page-subtitle">旧搜索壳保留为次模式，用来对照主库现有场次，不再承担产品主叙事。</p>
            </div>
          </div>

          <div className="buffer-database-filters">
            <label className="field-block">
              <span className="field-label">月份</span>
              <select className="app-select" value={filters.month} onChange={(event) => setFilters((current) => ({ ...current, month: event.target.value }))}>
                <option value="">全部月份</option>
                {meta.months.map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
            </label>

            <label className="field-block">
              <span className="field-label">城市</span>
              <select className="app-select" value={filters.city} onChange={(event) => setFilters((current) => ({ ...current, city: event.target.value }))}>
                <option value="">全部城市</option>
                {meta.cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </label>

            <label className="field-block">
              <span className="field-label">剧目</span>
              <input
                className="app-input"
                value={filters.showQuery}
                onChange={(event) => setFilters((current) => ({ ...current, showQuery: event.target.value }))}
                placeholder="搜索剧目"
              />
            </label>

            <label className="field-block">
              <span className="field-label">演员 / 卡司</span>
              <input
                className="app-input"
                value={filters.actorQuery}
                onChange={(event) => setFilters((current) => ({ ...current, actorQuery: event.target.value }))}
                placeholder="搜索演员"
              />
            </label>
          </div>

          {databaseLoading ? <p className="loading-copy">正在检索数据库...</p> : null}
          {databaseError ? <p className="inline-error">{databaseError}</p> : null}

          {!databaseLoading && !databaseError && !groupedResults.length ? (
            <div className="empty-state">当前条件下没有找到公开场次。</div>
          ) : null}

          {!databaseLoading && !databaseError && groupedResults.length ? (
            <div className="buffer-database-stack">
              {groupedResults.map((group) => (
                <article key={group.showId} className="buffer-database-card">
                  <div className="buffer-database-card-head">
                    <div>
                      <p className="event-title">{group.title}</p>
                      <p className="event-meta">
                        {group.districtLabel} / {group.venueLabel}
                      </p>
                    </div>
                    <ShowStateBadge status={group.state as "watch" | "bought" | "seen" | null} />
                  </div>

                  <p className="page-subtitle">{group.castLabel}</p>

                  <div className="buffer-event-mini-list">
                    {group.events.map((event) => (
                      <div key={event.id} className="buffer-event-mini-row">
                        <span>
                          {event.date} {event.time || "时间待定"}
                        </span>
                        <small>{event.price || "票价待更新"}</small>
                      </div>
                    ))}
                  </div>

                  <div className="card-actions">
                    <Link className="ghost-link" to={group.detailLink}>
                      查看详情
                    </Link>
                    {group.events[0]?.booking_url ? (
                      <a className="ghost-link" href={group.events[0].booking_url} target="_blank" rel="noreferrer">
                        官方购票
                      </a>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      )}
    </section>
  );
}

export function CalendarPage() {
  const { meta, showStateById, isAuthenticated, refreshEventSelections } = useAppShellContext();

  const client = useMemo<SearchDataClient>(
    () => ({
      getCalendar: (filters) => api.getCalendar(filters),
    }),
    [],
  );

  if (!meta) {
    return <p className="loading-copy">正在准备 Buffer 页面...</p>;
  }

  return (
    <SearchScene
      meta={{
        months: meta.months,
        cities: meta.cities,
        categories: meta.categories,
        districts: meta.districts,
        venues: meta.venues,
      }}
      client={client}
      showStateById={showStateById}
      hasUnreadChanges={(meta.stats.recent_change_count ?? 0) > 0}
      isAuthenticated={isAuthenticated}
      onCreateDraft={(rawText) => api.createBufferDraft(rawText)}
      onUpdateDraft={(draftId, rows) => api.updateBufferDraft(draftId, { rows: sanitizeDraftRows(rows) })}
      onImportDraft={async (draftId, rowIds) => {
        await api.importBufferDraft(draftId, rowIds, "watch");
        await refreshEventSelections();
      }}
    />
  );
}
