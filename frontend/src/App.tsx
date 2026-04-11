import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { CalendarPage } from "./pages/CalendarPage";
import { ChangesPage } from "./pages/ChangesPage";
import { HomePage } from "./pages/HomePage";
import { HomePreviewPage } from "./pages/HomePreviewPage";
import { MePage } from "./pages/MePage";
import { SearchPreviewPage } from "./pages/SearchPreviewPage";
import { ShowDetailPage } from "./pages/ShowDetailPage";
import { TicketsPage } from "./pages/TicketsPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/preview/home" element={<HomePreviewPage />} />
        <Route path="/preview/search" element={<SearchPreviewPage />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/calendar" replace />} />
          <Route path="/home" element={<Navigate to="/calendar" replace />} />
          <Route path="/calendar" element={<HomePage />} />
          <Route path="/search" element={<CalendarPage />} />
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/follow" element={<MePage />} />
          <Route path="/me" element={<Navigate to="/follow" replace />} />
          <Route path="/watchlist" element={<Navigate to="/follow" replace />} />
          <Route path="/changes" element={<ChangesPage />} />
          <Route path="/shows/:showId" element={<ShowDetailPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
