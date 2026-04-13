import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AvatarEntry } from "../components/AvatarEntry";
import { ShowStateActions } from "../components/ShowStateActions";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import { groupSelectionsByStatus, sortPersonalEventViews, toPersonalEventView } from "../lib/personalEvents";
import type { ShowSummary, ShowsResponse, UserShowStateMap, UserShowStatus } from "../types";

type GuestTicketCardModel = {
  id: string;
  title: string;
  venueLabel: string;
  nextLabel: string;
  status: UserShowStatus;
  posterUrl: string;
  summary: string;
  actionHref: string;
  detailHref: string;
};

type GuestTicketSectionModel = {
  key: UserShowStatus;
  title: string;
  description: string;
  cards: GuestTicketCardModel[];
};

function buildGuestSections(shows: ShowSummary[], showStateById: UserShowStateMap) {
  const byStatus: Record<UserShowStatus, GuestTicketCardModel[]> = {
    bought: [],
    watch: [],
    seen: [],
  };

  for (const show of shows) {
    const status = showStateById[show.id]?.status;
    if (!status) {
      continue;
    }

    byStatus[status].push({
      id: show.id,
      title: show.short_title || show.title,
      venueLabel: show.venue_name || show.venue_summary || "场馆待定",
      nextLabel: show.next_event_label || "场次待同步",
      status,
      posterUrl: show.poster_url,
      summary: show.latest_change_summary || "暂无新的票务变化",
      actionHref: show.booking_url || show.detail_url,
      detailHref: `/shows/${encodeURIComponent(show.id)}`,
    });
  }

  return [
    {
      key: "bought",
      title: "已买",
      description: "游客态仍然使用本地 show 级状态，仅作为 fallback。",
      cards: byStatus.bought,
    },
    {
      key: "watch",
      title: "想看",
      description: "登录后这里会切到真正的 event 级票夹。",
      cards: byStatus.watch,
    },
    {
      key: "seen",
      title: "已看",
      description: "旧本地历史继续保留，不影响登录用户的新数据流。",
      cards: byStatus.seen,
    },
  ] satisfies GuestTicketSectionModel[];
}

export function TicketsPage() {
  const {
    meta,
    isAuthenticated,
    userEventSelections,
    showStateById,
    updateEventSelectionStatus,
  } = useAppShellContext();
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isAuthenticated) {
      return;
    }

    let cancelled = false;

    api
      .getShows()
      .then((response) => {
        if (cancelled) {
          return;
        }
        setShowsResponse(response);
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
  }, [isAuthenticated]);

  const guestSections = useMemo(
    () => buildGuestSections(showsResponse?.shows ?? [], showStateById),
    [showStateById, showsResponse?.shows],
  );
  const loading = !isAuthenticated && !showsResponse && !error;

  const authSections = useMemo(() => {
    const grouped = groupSelectionsByStatus(userEventSelections);
    return [
      { key: "watch", title: "想看", description: "默认从 Buffer 导入为 watch。", items: sortPersonalEventViews(grouped.watch.map(toPersonalEventView)) },
      { key: "bought", title: "已买", description: "已升级到 bought 的具体场次。", items: sortPersonalEventViews(grouped.bought.map(toPersonalEventView)) },
      { key: "seen", title: "已看", description: "event 级历史沉淀会先留在票夹，后面再交给 Metadata。", items: sortPersonalEventViews(grouped.seen.map(toPersonalEventView)) },
    ] as const;
  }, [userEventSelections]);

  return (
    <section className="page tickets-page">
      <section className="tickets-shell">
        <section className="tickets-stage-panel tickets-stage-hero">
          <header className="tickets-stage-header">
            <div>
              <p className="page-kicker">Tickets</p>
              <h1 className="page-title tickets-stage-title">event 级票夹</h1>
              <p className="page-subtitle">
                登录后这里按具体场次分组，不再依赖旧的 show 级本地状态。未匹配主库的个人 event 也会留在票夹里。
              </p>
            </div>

            <AvatarEntry
              to="/follow"
              ariaLabel="打开账户页"
              hasUnread={(meta?.stats.recent_change_count ?? 0) > 0}
              className="tickets-header-avatar"
            />
          </header>
        </section>

        {loading ? <p className="loading-copy">正在整理你的票夹...</p> : null}
        {error ? <p className="inline-error">{error}</p> : null}

        {isAuthenticated ? (
          <div className="tickets-sections">
            {authSections.map((section) => (
              <section key={section.key} className="tickets-stage-panel tickets-section">
                <div className="tickets-section-head">
                  <div>
                    <p className="page-kicker">{section.title}</p>
                    <h2 className="tickets-section-title">{section.title}</h2>
                    <p className="page-subtitle">{section.description}</p>
                  </div>
                  <span className="meta-pill">{section.items.length} 场</span>
                </div>

                {section.items.length ? (
                  <div className="tickets-card-list">
                    {section.items.map((item) => (
                      <article key={item.id} className={`tickets-card tickets-card-${item.status}`}>
                        <div className="tickets-card-poster-frame">
                          {item.posterUrl ? (
                            <img className="tickets-card-poster" src={item.posterUrl} alt={`${item.title} 海报`} />
                          ) : (
                            <div className="tickets-card-poster tickets-card-poster-fallback" aria-hidden="true">
                              {item.title.slice(0, 2)}
                            </div>
                          )}
                        </div>

                        <div className="tickets-card-body">
                          <div className="tickets-card-top">
                            <div>
                              <p className="tickets-card-title">{item.title}</p>
                              <p className="tickets-card-meta">
                                {item.date} {item.time || "时间待定"} / {item.venue || "场馆待定"}
                              </p>
                            </div>
                            <ShowStateBadge status={item.status} />
                          </div>

                          <p className="tickets-card-summary">
                            {[item.city, item.district].filter(Boolean).join(" / ") || "城市待补充"} / {item.sourceLabel}
                          </p>
                          <p className="tickets-card-summary">{item.cast || "卡司待补充"}</p>

                          <div className="card-actions card-actions-split">
                            <ShowStateActions
                              compact
                              activeStatus={item.status}
                              onSelect={(status) => {
                                void updateEventSelectionStatus(item.id, status);
                              }}
                            />
                            <div className="link-row">
                              {item.showId ? (
                                <Link className="ghost-link" to={`/shows/${encodeURIComponent(item.showId)}`}>
                                  查看详情
                                </Link>
                              ) : null}
                              {item.bookingUrl ? (
                                <a className="ghost-link" href={item.bookingUrl} target="_blank" rel="noreferrer">
                                  官方购票
                                </a>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">这一组还没有内容。先去 Buffer 导入或在详情页升级状态。</div>
                )}
              </section>
            ))}
          </div>
        ) : (
          <div className="tickets-sections">
            {guestSections.map((section) => (
              <section key={section.key} className="tickets-stage-panel tickets-section">
                <div className="tickets-section-head">
                  <div>
                    <p className="page-kicker">{section.title}</p>
                    <h2 className="tickets-section-title">{section.title}</h2>
                    <p className="page-subtitle">{section.description}</p>
                  </div>
                  <span className="meta-pill">{section.cards.length} 部</span>
                </div>

                {section.cards.length ? (
                  <div className="tickets-card-list">
                    {section.cards.map((card) => (
                      <article key={card.id} className={`tickets-card tickets-card-${card.status}`}>
                        <div className="tickets-card-poster-frame">
                          {card.posterUrl ? (
                            <img className="tickets-card-poster" src={card.posterUrl} alt={`${card.title} 海报`} />
                          ) : (
                            <div className="tickets-card-poster tickets-card-poster-fallback" aria-hidden="true">
                              {card.title.slice(0, 2)}
                            </div>
                          )}
                        </div>

                        <div className="tickets-card-body">
                          <div className="tickets-card-top">
                            <div>
                              <p className="tickets-card-title">{card.title}</p>
                              <p className="tickets-card-meta">{card.venueLabel}</p>
                            </div>
                            <ShowStateBadge status={card.status} />
                          </div>

                          <p className="tickets-card-next">{card.nextLabel}</p>
                          <p className="tickets-card-summary">{card.summary}</p>

                          <div className="tickets-card-actions">
                            <a className="ghost-link" href={card.actionHref} target="_blank" rel="noreferrer">
                              打开链接
                            </a>
                            <Link className="ghost-link" to={card.detailHref}>
                              详情
                            </Link>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">游客态下这一组暂时为空，登录后会切到真正的 event 级票夹。</div>
                )}
              </section>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
