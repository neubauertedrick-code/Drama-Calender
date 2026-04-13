import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChangeCard } from "../components/ChangeCard";
import { ShowStateActions } from "../components/ShowStateActions";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { formatCastSummary, formatDateTimeLabel, formatPriceSummary, formatStatusSummary } from "../lib/format";
import type { EventItem, PriceSnapshotItem, ShowDetailResponse, SignalItem, TicketingOfferItem } from "../types";

function toDateValue(value?: string | null) {
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? Number.POSITIVE_INFINITY : parsed.getTime();
}

function formatTicketTierSummary(offer: TicketingOfferItem) {
  if (!offer.ticket_tiers.length) {
    return "暂无票档信息";
  }

  return offer.ticket_tiers.map((tier) => tier.price_text || tier.label).join(" / ");
}

function formatCapturedAt(value?: string | null) {
  if (!value) {
    return "刚刚更新";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function sortEvents(events: EventItem[]) {
  return [...events].sort((left, right) => {
    const leftValue = toDateValue(left.starts_at || `${left.date}T${left.time ?? "23:59:00"}`);
    const rightValue = toDateValue(right.starts_at || `${right.date}T${right.time ?? "23:59:00"}`);
    return leftValue - rightValue;
  });
}

function sortOffers(offers: TicketingOfferItem[]) {
  return [...offers].sort((left, right) => toDateValue(right.captured_at) - toDateValue(left.captured_at));
}

function sortSnapshots(snapshots: PriceSnapshotItem[]) {
  return [...snapshots].sort((left, right) => toDateValue(right.captured_at) - toDateValue(left.captured_at));
}

function sortSignals(signals: SignalItem[]) {
  return [...signals].sort((left, right) => {
    const leftValue = toDateValue(left.published_at || left.captured_at);
    const rightValue = toDateValue(right.published_at || right.captured_at);
    return rightValue - leftValue;
  });
}

export function ShowDetailPage() {
  const { showId = "" } = useParams();
  const {
    isAuthenticated,
    getShowStatus,
    getEventSelectionByEventId,
    setShowStatus,
    clearShowStatus,
    updateEventSelectionStatus,
  } = useAppShellContext();
  const [response, setResponse] = useState<ShowDetailResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!showId) {
      return;
    }

    let cancelled = false;

    api
      .getShowDetail(showId)
      .then((data) => {
        if (cancelled) return;
        setResponse(data);
        setError("");
      })
      .catch((nextError: Error) => {
        if (!cancelled) {
          setError(nextError.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [showId]);

  const sortedEvents = useMemo(() => sortEvents(response?.events ?? []), [response?.events]);
  const sortedSnapshots = useMemo(() => sortSnapshots(response?.price_snapshots ?? []), [response?.price_snapshots]);
  const sortedSignals = useMemo(() => sortSignals(response?.signals ?? []), [response?.signals]);

  const offersByEvent = useMemo(() => {
    const grouped = new Map<string, TicketingOfferItem[]>();

    for (const offer of response?.ticketing_offers ?? []) {
      const items = grouped.get(offer.event_id) ?? [];
      items.push(offer);
      grouped.set(offer.event_id, items);
    }

    for (const [eventId, items] of grouped.entries()) {
      grouped.set(eventId, sortOffers(items));
    }

    return grouped;
  }, [response?.ticketing_offers]);

  const ticketingSections = useMemo(
    () =>
      sortedEvents
        .map((event) => ({
          event,
          offers: offersByEvent.get(event.id) ?? [],
        }))
        .filter((item) => item.offers.length > 0),
    [offersByEvent, sortedEvents],
  );

  if (error) {
    return (
      <section className="page">
        <section className="card section-card">
          <p className="inline-error">演出详情加载失败：{error}</p>
        </section>
      </section>
    );
  }

  if (!response) {
    return (
      <section className="page">
        <section className="card section-card">
          <p className="loading-copy">正在整理这场演出的场次、票务与变化...</p>
        </section>
      </section>
    );
  }

  const { show, changes } = response;
  const activeShowStatus = getShowStatus(show.id);

  return (
    <section className="page">
      <section className="card section-card detail-header-card">
        <Link className="ghost-link" to="/calendar">
          返回月历
        </Link>

        <div className="detail-header">
          <div className="detail-poster-wrap">
            {show.poster_url ? <img className="detail-poster" src={show.poster_url} alt={show.short_title || show.title} /> : <div className="detail-poster placeholder" />}
          </div>

          <div className="detail-header-body">
            <div className="meta-pill-row">
              {show.category || show.genre ? <span className="meta-pill">{show.category || show.genre}</span> : null}
              {show.district ? <span className="meta-pill meta-pill-muted">{show.district}</span> : null}
              {show.platform_count ? <span className="meta-pill meta-pill-muted">{show.platform_count} 个平台</span> : null}
              {changes.length ? <span className="meta-pill meta-pill-muted">{changes.length} 条变化</span> : null}
            </div>

            <h2 className="detail-title">{show.short_title || show.title}</h2>
            <p className="detail-subtitle">
              {show.venue_name || show.venue_summary || "场馆待定"}
              {show.district ? ` / ${show.district}` : ""}
            </p>
            <p className="detail-summary">
              {show.next_event_label || "场次待定"} / {formatPriceSummary(show.price_summary)} / {formatStatusSummary(show.status_summary)}
            </p>
            <p className="detail-description">{formatCastSummary(show.cast_text)}</p>

            <div className="detail-info-grid">
              <div className="detail-info-card">
                <span>最近场次</span>
                <strong>{show.next_event_label || "待定"}</strong>
              </div>
              <div className="detail-info-card">
                <span>场次数量</span>
                <strong>{show.event_count} 场</strong>
              </div>
              <div className="detail-info-card">
                <span>票务平台</span>
                <strong>{show.available_platforms.length || 0} 个</strong>
              </div>
            </div>

            <div className="detail-status-row">
              <ShowStateBadge status={activeShowStatus} />
              {isAuthenticated ? (
                <p className="page-subtitle detail-status-note">
                  登录用户现在按 event 级状态管理。下面每一场会显示自己的状态，不再用 show 级按钮一把改完。
                </p>
              ) : (
                <ShowStateActions
                  activeStatus={activeShowStatus}
                  onSelect={(status) => setShowStatus(show.id, status)}
                  onClear={() => clearShowStatus(show.id)}
                />
              )}
            </div>

            <div className="card-actions">
              <a className="ghost-link" href={show.booking_url || show.detail_url} target="_blank" rel="noreferrer">
                官方入口
              </a>
              {show.detail_url && show.booking_url && show.detail_url !== show.booking_url ? (
                <a className="ghost-link" href={show.detail_url} target="_blank" rel="noreferrer">
                  演出详情
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">场次</p>
            <h3 className="section-title">按 event 看状态</h3>
          </div>
        </div>

        {!sortedEvents.length ? (
          <div className="empty-state">当前还没有可展示的场次信息。</div>
        ) : (
          <div className="stack-list">
            {sortedEvents.map((event) => {
              const selection = getEventSelectionByEventId(event.id);
              return (
                <article key={event.id} className="event-card detail-event-card">
                  <div className="event-card-top">
                    <div>
                      <p className="event-title">{formatDateTimeLabel(event.date, event.time)}</p>
                      <p className="event-meta">{event.short_title || event.title}</p>
                    </div>
                    <ShowStateBadge status={selection?.status ?? null} />
                  </div>

                  <p className="event-meta">
                    {event.venue_name || event.venue || "场馆待定"}
                    {event.district ? ` / ${event.district}` : ""}
                  </p>
                  <p className="event-meta">
                    {event.price || "票价待更新"} / {event.status || "票务状态待确认"}
                  </p>

                  {isAuthenticated ? (
                    selection ? (
                      <div className="card-actions card-actions-split">
                        <ShowStateActions
                          compact
                          activeStatus={selection.status}
                          onSelect={(status) => {
                            void updateEventSelectionStatus(selection.id, status);
                          }}
                        />
                        <a className="ghost-link" href={event.booking_url || event.detail_url} target="_blank" rel="noreferrer">
                          打开购票
                        </a>
                      </div>
                    ) : (
                      <div className="empty-inline-note">这场还没有进入你的个人列表。先从 Buffer 导入后，再回来升级状态。</div>
                    )
                  ) : (
                    <div className="card-actions">
                      <a className="ghost-link" href={event.booking_url || event.detail_url} target="_blank" rel="noreferrer">
                        打开购票
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">多平台票务</p>
            <h3 className="section-title">同场次并排比较</h3>
            <p className="page-subtitle">日期和时间仍然作为主数据，平台价格与售罄状态单独保留。</p>
          </div>
        </div>

        {!ticketingSections.length ? (
          <div className="empty-state">当前还没有可展示的平台票务数据。</div>
        ) : (
          <div className="stack-list">
            {ticketingSections.map(({ event, offers }) => (
              <section key={event.id} className="detail-offer-group">
                <div className="detail-group-head">
                  <div>
                    <p className="event-title">{formatDateTimeLabel(event.date, event.time)}</p>
                    <p className="event-meta">
                      {event.venue_name || event.venue || "场馆待定"}
                      {event.district ? ` / ${event.district}` : ""}
                    </p>
                  </div>
                  <span className="status-badge status-badge-neutral">{offers.length} 个平台</span>
                </div>

                <div className="platform-grid">
                  {offers.map((offer) => (
                    <article key={offer.id} className="platform-card">
                      <div className="platform-card-head">
                        <strong>{offer.platform_name}</strong>
                        <span className="status-badge status-badge-neutral">{offer.status || "状态待确认"}</span>
                      </div>

                      <p className="event-meta">{offer.price_summary || "票价待更新"}</p>
                      <p className="event-meta">{formatTicketTierSummary(offer)}</p>
                      <p className="event-meta">抓取时间 / {formatCapturedAt(offer.captured_at)}</p>

                      <div className="link-row">
                        <a className="ghost-link" href={offer.booking_url} target="_blank" rel="noreferrer">
                          去平台
                        </a>
                        {offer.seat_map_url ? (
                          <a className="ghost-link" href={offer.seat_map_url} target="_blank" rel="noreferrer">
                            座位图
                          </a>
                        ) : (
                          <span className="muted-note">暂无座位图</span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">最近变化</p>
            <h3 className="section-title">值得留意的更新</h3>
          </div>
        </div>

        {!changes.length ? (
          <div className="empty-state">这个演出最近还没有新的变化记录。</div>
        ) : (
          <div className="stack-list">
            {changes.map((change) => (
              <ChangeCard key={change.id} change={change} />
            ))}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">票务快照</p>
            <h3 className="section-title">最近价格与状态记录</h3>
          </div>
        </div>

        {!sortedSnapshots.length ? (
          <div className="empty-state">当前还没有票务快照，后续同步后这里会补上。</div>
        ) : (
          <div className="snapshot-grid">
            {sortedSnapshots.slice(0, 8).map((snapshot) => (
              <article key={snapshot.id} className="snapshot-card">
                <strong>{snapshot.platform_name || snapshot.platform}</strong>
                <span>{formatDateTimeLabel(snapshot.date, snapshot.time)}</span>
                <p>{snapshot.price_summary || "票价待更新"}</p>
                <small>{snapshot.status || "状态待确认"}</small>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card section-card">
        <div className="section-title-row">
          <div>
            <p className="page-kicker">来源动态</p>
            <h3 className="section-title">补充上下文</h3>
          </div>
        </div>

        {!sortedSignals.length ? (
          <div className="empty-state">当前还没有额外来源动态。</div>
        ) : (
          <div className="stack-list">
            {sortedSignals.map((signal) => (
              <article key={signal.id} className="signal-card">
                <div className="signal-card-head">
                  <div>
                    <p className="event-title">{signal.title}</p>
                    <p className="event-meta">
                      {signal.source_name}
                      {signal.channel ? ` / ${signal.channel}` : ""}
                    </p>
                  </div>
                  <small>{formatCapturedAt(signal.published_at || signal.captured_at)}</small>
                </div>
                <p className="change-summary">{signal.summary || "暂无摘要"}</p>
                <div className="card-actions">
                  <a className="ghost-link" href={signal.url} target="_blank" rel="noreferrer">
                    查看来源
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
