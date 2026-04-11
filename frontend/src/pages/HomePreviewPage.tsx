import { useMemo } from "react";
import { homePreviewFixture } from "../lib/homePreviewFixture";
import { HomeScene } from "./HomePage";

export function HomePreviewPage() {
  const client = useMemo(
    () => ({
      getCalendar: async (month: string) => homePreviewFixture.monthCalendars[month] ?? null,
      getChanges: async () => homePreviewFixture.changes,
    }),
    [],
  );

  return (
    <div className="app-shell is-calendar-home is-preview-shell">
      <main className="screen is-calendar-home-screen is-preview-screen">
        <HomeScene
          showStateById={homePreviewFixture.showStateById}
          client={client}
          todayKey={homePreviewFixture.todayKey}
          initialSelectedDate={homePreviewFixture.selectedDate}
          initialMonthCalendars={homePreviewFixture.monthCalendars}
          initialChanges={homePreviewFixture.changes}
          changesLinkTo="/preview/home"
          buildShowLinkTo={() => "/preview/home"}
        />
      </main>
    </div>
  );
}
