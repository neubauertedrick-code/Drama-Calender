import { useMemo } from "react";
import { SearchScene } from "./CalendarPage";
import { searchPreviewFixture } from "../lib/searchPreviewFixture";
import type { BrowseFilters } from "../lib/api";

export function SearchPreviewPage() {
  const client = useMemo(
    () => ({
      getCalendar: async (filters: BrowseFilters) => searchPreviewFixture.resolveCalendar(filters),
    }),
    [],
  );

  return (
    <div className="app-shell is-calendar-home is-primary-tab-route is-preview-shell">
      <main className="screen is-calendar-home-screen is-preview-screen">
        <SearchScene
          meta={searchPreviewFixture.meta}
          client={client}
          showStateById={searchPreviewFixture.showStateById}
          hasUnreadChanges
          avatarTo="/preview/search"
          initialMonth={searchPreviewFixture.currentMonth}
          initialCalendar={searchPreviewFixture.monthCalendars[searchPreviewFixture.currentMonth] ?? null}
        />
      </main>

      <nav className="bottom-nav preview-bottom-nav" aria-label="检索稳定预览导航">
        <span className="bottom-link">月历</span>
        <span className="bottom-link is-active">找场次</span>
        <span className="bottom-link">票夹</span>
      </nav>
    </div>
  );
}
