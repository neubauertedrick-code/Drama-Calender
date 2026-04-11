import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AvatarEntry } from "../components/AvatarEntry";
import { ShowStateBadge } from "../components/ShowStateBadge";
import { useAppShellContext } from "../components/useAppShellContext";
import { api } from "../lib/api";
import type { ShowSummary, ShowsResponse, UserShowStateMap, UserShowStatus } from "../types";

type TicketCenterCardModel = {
  id: string;
  title: string;
  venueLabel: string;
  nextLabel: string;
  status: UserShowStatus;
  posterUrl: string;
  summary: string;
  actionLabel: string;
  actionHref: string;
  detailHref: string;
};

type TicketCenterSectionModel = {
  key: UserShowStatus;
  title: string;
  description: string;
  cards: TicketCenterCardModel[];
};

function buildTicketSections(shows: ShowSummary[], showStateById: UserShowStateMap) {
  const byStatus: Record<UserShowStatus, TicketCenterCardModel[]> = {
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
      venueLabel: show.venue_name || show.venue_summary || "剧院待定",
      nextLabel: show.next_event_label || "场次待同步",
      status,
      posterUrl: show.poster_url,
      summary: show.latest_change_summary || "暂无新的票务变化。",
      actionLabel: status === "bought" ? "查看凭证" : status === "watch" ? "查看详情" : "查看记录",
      actionHref: status === "bought" ? show.booking_url || show.detail_url : show.detail_url,
      detailHref: `/shows/${encodeURIComponent(show.id)}`,
    });
  }

  const buildSection = (
    key: UserShowStatus,
    title: string,
    description: string,
  ): TicketCenterSectionModel => ({
    key,
    title,
    description,
    cards: byStatus[key].sort((left, right) => left.nextLabel.localeCompare(right.nextLabel, "zh-CN")),
  });

  return [
    buildSection("bought", "已购票夹", "已经确认下来的剧目与场次，优先承接查看凭证。"),
    buildSection("watch", "想看未买", "还没下单，但已经进入你自己的候选票夹。"),
    buildSection("seen", "历史", "已经看过的内容留在这里，方便回看与整理。"),
  ];
}

export function TicketsPage() {
  const { meta, showStateById } = useAppShellContext();
  const [showsResponse, setShowsResponse] = useState<ShowsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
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

  const sections = useMemo(
    () => buildTicketSections(showsResponse?.shows ?? [], showStateById),
    [showStateById, showsResponse?.shows],
  );

  const counts = useMemo(
    () => ({
      bought: sections.find((section) => section.key === "bought")?.cards.length ?? 0,
      watch: sections.find((section) => section.key === "watch")?.cards.length ?? 0,
      seen: sections.find((section) => section.key === "seen")?.cards.length ?? 0,
    }),
    [sections],
  );

  return (
    <section className="page tickets-page">
      <section className="tickets-shell">
        <section className="tickets-stage-panel tickets-stage-hero">
          <header className="tickets-stage-header">
            <div>
              <p className="page-kicker">票夹</p>
              <h1 className="page-title tickets-stage-title">票夹管理中心</h1>
              <p className="page-subtitle">
                用一个页面收住已购、想看和历史。后面再继续往更完整的票务管理体系扩。
              </p>
            </div>

            <AvatarEntry
              to="/follow"
              ariaLabel="打开个人中心"
              hasUnread={(meta?.stats.recent_change_count ?? 0) > 0}
              className="tickets-header-avatar"
            />
          </header>

          <div className="tickets-summary-strip">
            <article className="tickets-summary-card">
              <span>已购</span>
              <strong>{counts.bought}</strong>
              <small>可直接查看凭证</small>
            </article>
            <article className="tickets-summary-card">
              <span>想看未买</span>
              <strong>{counts.watch}</strong>
              <small>继续比较和跟进</small>
            </article>
            <article className="tickets-summary-card">
              <span>历史</span>
              <strong>{counts.seen}</strong>
              <small>沉淀已看记录</small>
            </article>
          </div>
        </section>

        {loading ? <p className="loading-copy">正在整理你的票夹内容...</p> : null}
        {error ? <p className="inline-error">票夹页加载失败：{error}</p> : null}

        {!loading && !error ? (
          <div className="tickets-sections">
            {sections.map((section) => (
              <section key={section.key} className="tickets-stage-panel tickets-section" data-ticket-section={section.key}>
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
                            <a className="tickets-card-primary" href={card.actionHref} target="_blank" rel="noreferrer">
                              {card.actionLabel}
                            </a>
                            <Link className="ghost-link" to={card.detailHref}>
                              剧目详情
                            </Link>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">当前分组还没有内容，先去找场次页把想看的内容收进来。</div>
                )}
              </section>
            ))}
          </div>
        ) : null}
      </section>
    </section>
  );
}
