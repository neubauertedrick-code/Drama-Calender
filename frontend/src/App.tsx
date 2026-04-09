import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { CalendarPage } from "./pages/CalendarPage";
import { ChangesPage } from "./pages/ChangesPage";
import { ShowDetailPage } from "./pages/ShowDetailPage";
import { WatchlistPage } from "./pages/WatchlistPage";
import { ThemeProvider } from "./theme/ThemeProvider";

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Navigate to="/calendar" replace />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/watchlist" element={<WatchlistPage />} />
            <Route path="/changes" element={<ChangesPage />} />
            <Route path="/shows/:showId" element={<ShowDetailPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
